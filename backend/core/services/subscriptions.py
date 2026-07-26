from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from dateutil.relativedelta import relativedelta
from django.db import transaction
from django.utils import timezone

from core.models import PaymentTransaction, Subscription, SubscriptionPlan, User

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
