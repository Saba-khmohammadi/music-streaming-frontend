from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from core.models import ArtistProfile, Notification, User
from core.services.notifications import (
    create_notification,
    resolve_artist_verification_notifications,
)


@transaction.atomic
def review_artist(*, artist: ArtistProfile, reviewer: User, approved: bool, reason: str = "") -> ArtistProfile:
    locked = ArtistProfile.objects.select_for_update().select_related("user").get(pk=artist.pk)
    if locked.status != ArtistProfile.Status.PENDING:
        raise ValueError("This artist verification request has already been reviewed.")
    if not approved and not reason.strip():
        raise ValueError("A rejection reason is required.")

    locked.status = ArtistProfile.Status.APPROVED if approved else ArtistProfile.Status.REJECTED
    locked.rejection_reason = "" if approved else reason.strip()
    locked.verified_at = timezone.now() if approved else None
    locked.reviewed_by = reviewer
    locked.save(update_fields=["status", "rejection_reason", "verified_at", "reviewed_by", "updated_at"])

    resolve_artist_verification_notifications(
        artist=locked,
        reviewer=reviewer,
        approved=approved,
    )
    create_notification(
        locked.user,
        title="Artist verification approved" if approved else "Artist verification rejected",
        message=(
            "Your artist account has been approved. Work Management and music uploads are now available."
            if approved
            else f"Your artist account was rejected. Reason: {locked.rejection_reason}"
        ),
        notification_type=Notification.Type.VERIFICATION,
        link="/artist/manage" if approved else "/profile",
        bypass_limit=True,
    )
    return locked
