from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from core.models import ArtistProfile, Notification, User
from core.services.notifications import create_notification


@transaction.atomic
def review_artist(*, artist: ArtistProfile, reviewer: User, approved: bool, reason: str = "") -> ArtistProfile:
    locked = ArtistProfile.objects.select_for_update().select_related("user").get(pk=artist.pk)
    if not approved and not reason.strip():
        raise ValueError("A rejection reason is required.")
    locked.status = ArtistProfile.Status.APPROVED if approved else ArtistProfile.Status.REJECTED
    locked.rejection_reason = "" if approved else reason.strip()
    locked.verified_at = timezone.now() if approved else None
    locked.reviewed_by = reviewer
    locked.save(update_fields=["status", "rejection_reason", "verified_at", "reviewed_by", "updated_at"])
    create_notification(
        locked.user,
        title="Artist verification approved" if approved else "Artist verification rejected",
        message=(
            "Your artist account is approved. You can now publish music."
            if approved
            else f"Your artist account was rejected. Reason: {locked.rejection_reason}"
        ),
        notification_type=Notification.Type.VERIFICATION,
        link="/artist/manage",
    )
    return locked
