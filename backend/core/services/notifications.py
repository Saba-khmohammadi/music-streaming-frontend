from __future__ import annotations

from datetime import date

from django.db import transaction
from django.utils import timezone

from core.models import ArtistProfile, Notification, User


@transaction.atomic
def create_notification(
    recipient: User,
    *,
    title: str,
    message: str,
    notification_type: str = Notification.Type.GENERAL,
    link: str = "",
    now=None,
    bypass_limit: bool = False,
) -> Notification | None:
    """Create a notification while enforcing the user's deterministic daily limit.

    Critical workflow notifications (for example artist verification decisions) may
    set ``bypass_limit=True`` so a user's cosmetic notification preference cannot
    suppress an account-status decision.
    """
    now = now or timezone.now()
    recipient = User.objects.select_for_update().get(pk=recipient.pk)
    if not bypass_limit:
        preferences = getattr(recipient, "preferences", None)
        limit = preferences.notification_limit if preferences else 20
        if limit == 0:
            return None
        today: date = timezone.localdate(now)
        created_today = Notification.objects.select_for_update().filter(
            recipient=recipient,
            created_at__date=today,
        ).count()
        if created_today >= limit:
            return None
    return Notification.objects.create(
        recipient=recipient,
        title=title,
        message=message,
        notification_type=notification_type,
        link=link,
    )


def notify_roles(*, roles: list[str], title: str, message: str, notification_type: str, link: str = "") -> int:
    count = 0
    for user in User.objects.filter(role__in=roles, is_active=True, is_deleted=False).select_related("preferences"):
        if create_notification(
            user,
            title=title,
            message=message,
            notification_type=notification_type,
            link=link,
        ):
            count += 1
    return count


@transaction.atomic
def ensure_artist_verification_notifications(artist: ArtistProfile) -> int:
    """Ensure every active support/admin account has one request notification.

    This is called after registration and whenever a pending artist logs in. It is
    intentionally idempotent: repeated logins do not spam staff, but deleting the
    notice allows it to be recreated on the next login while the request is pending.
    """
    artist = (
        ArtistProfile.objects.select_for_update()
        .select_related("user")
        .prefetch_related("sample_works")
        .get(pk=artist.pk)
    )
    if artist.status != ArtistProfile.Status.PENDING:
        return 0

    sample_count = artist.sample_works.count()
    link = f"/dashboard?section=verification&artist={artist.id}"
    title = "New artist verification request"
    message = (
        f"{artist.stage_name} ({artist.user.email}) submitted a verification request "
        f"with {sample_count} sample audio file{'s' if sample_count != 1 else ''}."
    )
    created = 0
    recipients = User.objects.select_for_update().filter(
        role__in=[User.Role.SUPPORT, User.Role.ADMIN],
        is_active=True,
        is_deleted=False,
    ).order_by("id")
    for recipient in recipients:
        exists = Notification.objects.filter(
            recipient=recipient,
            notification_type=Notification.Type.VERIFICATION,
            link=link,
        ).exists()
        if not exists:
            Notification.objects.create(
                recipient=recipient,
                title=title,
                message=message,
                notification_type=Notification.Type.VERIFICATION,
                link=link,
            )
            created += 1
    return created


def resolve_artist_verification_notifications(*, artist: ArtistProfile, reviewer: User, approved: bool) -> int:
    """Mark staff request notices as resolved after a decision is recorded."""
    link = f"/dashboard?section=verification&artist={artist.id}"
    decision = "approved" if approved else "rejected"
    return Notification.objects.filter(
        notification_type=Notification.Type.VERIFICATION,
        link=link,
    ).update(
        is_read=True,
        title=f"Artist verification request {decision}",
        message=f"{artist.stage_name} was {decision} by {reviewer.display_name}.",
    )
