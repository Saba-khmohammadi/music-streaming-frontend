from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from dateutil.relativedelta import relativedelta
from django.db import transaction
from django.utils import timezone

from core.models import Notification, PaymentTransaction, Subscription, SubscriptionPlan, User
from core.services.notifications import create_notification

VALID_DURATIONS = {1, 3, 6, 12}


@dataclass(frozen=True)
class EffectiveSubscription:
    plan: SubscriptionPlan
    subscription: Subscription | None


def get_base_plan() -> SubscriptionPlan:
    plan, _ = SubscriptionPlan.objects.get_or_create(
        code=SubscriptionPlan.Code.BASE,
        defaults={
            "name": "Base",
            "monthly_price_irr": 0,
            "daily_stream_limit": 60,
            "playlist_limit": 6,
            "can_upload_avatar": False,
            "can_download": False,
            "can_early_access": False,
            "can_analytics": False,
        },
    )
    return plan


def expire_stale_subscriptions(user: User | None = None, *, now: datetime | None = None) -> int:
    now = now or timezone.now()
    queryset = Subscription.objects.filter(status=Subscription.Status.ACTIVE, end_at__isnull=False, end_at__lte=now)
    if user:
        queryset = queryset.filter(user=user)
    return queryset.update(status=Subscription.Status.EXPIRED)


def get_effective_subscription(user: User, *, now: datetime | None = None) -> EffectiveSubscription:
    now = now or timezone.now()
    expire_stale_subscriptions(user, now=now)
    subscription = (
        Subscription.objects.select_related("plan")
        .filter(user=user, status=Subscription.Status.ACTIVE)
        .filter(models_q_end_after(now))
        .order_by("-end_at", "-created_at")
        .first()
    )
    if subscription:
        return EffectiveSubscription(subscription.plan, subscription)
    return EffectiveSubscription(get_base_plan(), None)


def models_q_end_after(now: datetime):
    from django.db.models import Q

    return Q(end_at__isnull=True) | Q(end_at__gt=now)


def calculate_amount(plan: SubscriptionPlan, duration_months: int) -> int:
    if duration_months not in VALID_DURATIONS:
        raise ValueError("Duration must be one of 1, 3, 6 or 12 months.")
    return int(plan.monthly_price_irr) * duration_months


@transaction.atomic
def activate_paid_subscription(transaction_record: PaymentTransaction, *, now: datetime | None = None) -> Subscription:
    now = now or timezone.now()
    locked = PaymentTransaction.objects.select_for_update().select_related("user", "plan").get(pk=transaction_record.pk)
    if locked.status != PaymentTransaction.Status.SUCCESSFUL:
        raise ValueError("Only verified successful transactions may activate a subscription.")
    if locked.activation_applied_at:
        return Subscription.objects.get(transaction=locked)

    active_subscriptions = Subscription.objects.select_for_update().filter(
        user=locked.user,
        status=Subscription.Status.ACTIVE,
    )
    current = (
        active_subscriptions.filter(plan=locked.plan)
        .filter(models_q_end_after(now))
        .order_by("-end_at")
        .first()
    )
    start_from = max(now, current.end_at) if current and current.end_at else now
    end_at = start_from + relativedelta(months=locked.duration_months)
    active_subscriptions.update(status=Subscription.Status.EXPIRED)

    subscription = Subscription.objects.create(
        user=locked.user,
        plan=locked.plan,
        start_at=now,
        end_at=end_at,
        status=Subscription.Status.ACTIVE,
        duration_months=locked.duration_months,
        transaction=locked,
    )
    locked.activation_applied_at = now
    locked.save(update_fields=["activation_applied_at", "updated_at"])
    return subscription


@transaction.atomic
def return_to_base(user: User) -> None:
    Subscription.objects.select_for_update().filter(user=user, status=Subscription.Status.ACTIVE).update(
        status=Subscription.Status.CANCELLED
    )


@transaction.atomic
def process_subscription_lifecycle(*, now: datetime | None = None, warning_days: int = 3) -> dict[str, int]:
    """Create idempotent warning/expiry notifications and mark stale subscriptions expired."""
    now = now or timezone.now()
    warning_deadline = now + timedelta(days=warning_days)
    warning_count = 0
    expiry_count = 0
    expired_updates = 0

    subscriptions = (
        Subscription.objects.select_for_update()
        .select_related("user", "plan")
        .filter(end_at__isnull=False, status__in=[Subscription.Status.ACTIVE, Subscription.Status.EXPIRED])
        .order_by("end_at", "id")
    )
    for subscription in subscriptions:
        warning_link = f"/settings?subscription={subscription.id}&event=expiring"
        expiry_link = f"/settings?subscription={subscription.id}&event=expired"
        if subscription.end_at <= now:
            if subscription.status == Subscription.Status.ACTIVE:
                subscription.status = Subscription.Status.EXPIRED
                subscription.save(update_fields=["status", "updated_at"])
                expired_updates += 1
            exists = Notification.objects.filter(
                recipient=subscription.user,
                notification_type=Notification.Type.SUBSCRIPTION,
                link=expiry_link,
            ).exists()
            if not exists and create_notification(
                subscription.user,
                title="Subscription expired",
                message=f"Your {subscription.plan.name} subscription has expired.",
                notification_type=Notification.Type.SUBSCRIPTION,
                link=expiry_link,
                now=now,
            ):
                expiry_count += 1
        elif subscription.status == Subscription.Status.ACTIVE and subscription.end_at <= warning_deadline:
            exists = Notification.objects.filter(
                recipient=subscription.user,
                notification_type=Notification.Type.SUBSCRIPTION,
                link=warning_link,
            ).exists()
            if not exists and create_notification(
                subscription.user,
                title="Subscription expiring soon",
                message=(
                    f"Your {subscription.plan.name} subscription expires on "
                    f"{subscription.end_at:%Y-%m-%d %H:%M UTC}."
                ),
                notification_type=Notification.Type.SUBSCRIPTION,
                link=warning_link,
                now=now,
            ):
                warning_count += 1

    return {
        "expired_updates": expired_updates,
        "warnings_created": warning_count,
        "expiry_notifications_created": expiry_count,
    }
