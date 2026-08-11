from __future__ import annotations

from datetime import date

from django.db import transaction
from django.db.models import Count, Q, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from core.models import ArtistProfile, MonthlyPayout, Notification, PaymentTransaction, StreamEvent, SubscriptionPlan, Ticket, User
from core.services.notifications import create_notification

UNIQUE_LISTENER_RATE_IRR = 30
STREAM_RATE_IRR = 10


def normalize_month(value: date | None = None) -> date:
    value = value or timezone.localdate()
    return value.replace(day=1)


def calculate_reward(*, unique_listeners: int, streams: int) -> int:
    return unique_listeners * UNIQUE_LISTENER_RATE_IRR + streams * STREAM_RATE_IRR


def artist_aggregate(artist: ArtistProfile, month: date | None = None) -> dict:
    month = normalize_month(month)
    events = StreamEvent.objects.filter(track__artist=artist, stream_month=month)
    totals = events.aggregate(streams=Count("id"), unique_listeners=Count("user_id", distinct=True))
    per_track = list(
        events.values("track_id", "track__title")
        .annotate(streams=Count("id"), unique_listeners=Count("user_id", distinct=True))
        .order_by("track__title")
    )
    unique_listeners = totals["unique_listeners"] or 0
    streams = totals["streams"] or 0
    payout = MonthlyPayout.objects.filter(artist=artist, month=month).first()
    return {
        "month": month,
        "uniqueListeners": unique_listeners,
        "streams": streams,
        "reward": calculate_reward(unique_listeners=unique_listeners, streams=streams),
        "paymentStatus": payout.status if payout else MonthlyPayout.Status.PENDING,
        "perTrack": [
            {
                "trackId": str(row["track_id"]),
                "trackTitle": row["track__title"],
                "streams": row["streams"],
                "uniqueListeners": row["unique_listeners"],
            }
            for row in per_track
        ],
    }


def support_aggregate() -> dict:
    statuses = {row["status"]: row["count"] for row in Ticket.objects.values("status").annotate(count=Count("id"))}
    month = normalize_month()
    now = timezone.now()
    effective_end = Q(subscriptions__end_at__isnull=True) | Q(subscriptions__end_at__gt=now)
    subscription_distribution = {
        code: User.objects.filter(
            Q(is_deleted=False, subscriptions__plan_id=code, subscriptions__status="active") & effective_end
        ).distinct().count()
        for code in [SubscriptionPlan.Code.SILVER, SubscriptionPlan.Code.GOLD]
    }
    paid_user_ids = User.objects.filter(
        Q(
            subscriptions__status="active",
            subscriptions__plan_id__in=[SubscriptionPlan.Code.SILVER, SubscriptionPlan.Code.GOLD],
        ) & effective_end
    ).values("id")
    subscription_distribution[SubscriptionPlan.Code.BASE] = (
        User.objects.filter(is_deleted=False).exclude(id__in=paid_user_ids).count()
    )
    revenue = PaymentTransaction.objects.filter(
        status=PaymentTransaction.Status.SUCCESSFUL,
        verified_at__year=month.year,
        verified_at__month=month.month,
    ).aggregate(total=Coalesce(Sum("amount_irr"), 0))["total"]
    return {
        "pendingArtistCount": ArtistProfile.objects.filter(status=ArtistProfile.Status.PENDING).count(),
        "tickets": {
            "open": statuses.get(Ticket.Status.OPEN, 0),
            "answered": statuses.get(Ticket.Status.ANSWERED, 0),
            "closed": statuses.get(Ticket.Status.CLOSED, 0),
        },
        # Support may observe the current subscription business state, but price mutation
        # remains protected by IsAdminRole on /plans/pricing/.
        "subscriptionDistribution": subscription_distribution,
        "subscriptionRevenue": revenue,
        "planPrices": {
            plan.code: plan.monthly_price_irr
            for plan in SubscriptionPlan.objects.filter(
                code__in=[SubscriptionPlan.Code.SILVER, SubscriptionPlan.Code.GOLD]
            )
        },
    }


def admin_aggregate(month: date | None = None) -> dict:
    month = normalize_month(month)
    now = timezone.now()
    effective_end = Q(subscriptions__end_at__isnull=True) | Q(subscriptions__end_at__gt=now)
    role_distribution = {
        code: User.objects.filter(
            Q(is_deleted=False, subscriptions__plan_id=code, subscriptions__status="active") & effective_end
        ).distinct().count()
        for code in [SubscriptionPlan.Code.SILVER, SubscriptionPlan.Code.GOLD]
    }
    paid_user_ids = User.objects.filter(
        Q(
            subscriptions__status="active",
            subscriptions__plan_id__in=[SubscriptionPlan.Code.SILVER, SubscriptionPlan.Code.GOLD],
        ) & effective_end
    ).values("id")
    role_distribution[SubscriptionPlan.Code.BASE] = User.objects.filter(is_deleted=False).exclude(id__in=paid_user_ids).count()
    transaction_counts = {
        row["status"]: row["count"]
        for row in PaymentTransaction.objects.filter(created_at__year=month.year, created_at__month=month.month)
        .values("status")
        .annotate(count=Count("id"))
    }
    revenue = PaymentTransaction.objects.filter(
        status=PaymentTransaction.Status.SUCCESSFUL,
        verified_at__year=month.year,
        verified_at__month=month.month,
    ).aggregate(total=Coalesce(Sum("amount_irr"), 0))["total"]
    payout_totals = {
        row["status"]: row["total"]
        for row in MonthlyPayout.objects.filter(month=month).values("status").annotate(total=Coalesce(Sum("reward_irr"), 0))
    }
    return {
        "month": month,
        "subscriptionDistribution": role_distribution,
        "subscriptionRevenue": revenue,
        "paymentCounts": {
            status: transaction_counts.get(status, 0)
            for status in PaymentTransaction.Status.values
        },
        "payoutTotals": {
            "pending": payout_totals.get(MonthlyPayout.Status.PENDING, 0),
            "paid": payout_totals.get(MonthlyPayout.Status.PAID, 0),
        },
        "planPrices": {
            plan.code: plan.monthly_price_irr
            for plan in SubscriptionPlan.objects.filter(code__in=[SubscriptionPlan.Code.SILVER, SubscriptionPlan.Code.GOLD])
        },
    }


@transaction.atomic
def generate_monthly_payouts(month: date | None = None) -> tuple[int, int]:
    month = normalize_month(month)
    created_count = 0
    updated_count = 0
    for artist in ArtistProfile.objects.filter(status=ArtistProfile.Status.APPROVED).select_related("user", "user__preferences"):
        report = artist_aggregate(artist, month)
        payout, created = MonthlyPayout.objects.get_or_create(
            artist=artist,
            month=month,
            defaults={
                "unique_listeners": report["uniqueListeners"],
                "streams": report["streams"],
                "reward_irr": report["reward"],
            },
        )
        if not created and payout.status == MonthlyPayout.Status.PENDING:
            payout.unique_listeners = report["uniqueListeners"]
            payout.streams = report["streams"]
            payout.reward_irr = report["reward"]
            payout.save(update_fields=["unique_listeners", "streams", "reward_irr", "updated_at"])
            updated_count += 1
        created_count += int(created)
        if created:
            create_notification(
                artist.user,
                title="Monthly artist calculation",
                message=f"Your {month:%Y-%m} reward was calculated: {payout.reward_irr} IRR.",
                notification_type=Notification.Type.PAYOUT,
                link="/artist/manage",
            )
    return created_count, updated_count
