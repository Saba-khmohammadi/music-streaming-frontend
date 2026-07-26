from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from core.models import ArtistFollow, Notification, Track
from core.services.notifications import create_notification


@transaction.atomic
def notify_release(track: Track, *, now=None) -> int:
    """Notify followers once, and only after a published track is publicly available."""
    now = now or timezone.now()
    locked_track = Track.objects.select_for_update().select_related("artist").get(pk=track.pk)
    if (
        locked_track.publication_state != Track.PublicationState.PUBLISHED
        or locked_track.release_at > now
        or locked_track.release_notified_at is not None
    ):
        return 0

    count = 0
    relations = ArtistFollow.objects.filter(artist=locked_track.artist).select_related(
        "follower",
        "follower__preferences",
    )
    for relation in relations:
        if create_notification(
            relation.follower,
            title="New release",
            message=f'"{locked_track.title}" by {locked_track.artist.stage_name} is now available.',
            notification_type=Notification.Type.RELEASE,
            link=f"/tracks/{locked_track.id}",
        ):
            count += 1

    locked_track.release_notified_at = now
    locked_track.save(update_fields=["release_notified_at", "updated_at"])
    track.release_notified_at = now
    return count
