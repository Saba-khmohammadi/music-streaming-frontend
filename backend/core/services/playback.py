from __future__ import annotations

from dataclasses import dataclass

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, Throttled

from core.models import StreamEvent, Track, User
from core.services.subscriptions import get_effective_subscription


@dataclass(frozen=True)
class PlaybackAuthorization:
    event: StreamEvent
    stream_url: str


def track_is_available(track: Track, user: User, *, now=None) -> bool:
    now = now or timezone.now()
    if track.publication_state != Track.PublicationState.PUBLISHED:
        return user.role == User.Role.ARTIST and getattr(user, "artist_profile", None) == track.artist
    if track.release_at <= now:
        return True
    if track.early_access_at and track.early_access_at <= now:
        effective = get_effective_subscription(user, now=now)
        return effective.plan.can_early_access or (
            user.role == User.Role.ARTIST and getattr(user, "artist_profile", None) == track.artist
        )
    return user.role == User.Role.ARTIST and getattr(user, "artist_profile", None) == track.artist


@transaction.atomic
def register_playback(*, user: User, track: Track, now=None) -> StreamEvent:
    now = now or timezone.now()
    locked_user = User.objects.select_for_update().get(pk=user.pk)
    if not track_is_available(track, locked_user, now=now):
        raise PermissionDenied("This track is not available for your role or subscription.")
    effective = get_effective_subscription(locked_user, now=now)
    today = timezone.localdate(now)
    if effective.plan.daily_stream_limit is not None:
        count = StreamEvent.objects.filter(user=locked_user, stream_date=today).count()
        if count >= effective.plan.daily_stream_limit:
            exc = Throttled(detail="Daily stream limit reached.")
            exc.wait = None
            raise exc
    return StreamEvent.objects.create(
        user=locked_user,
        track=track,
        stream_date=today,
        stream_month=today.replace(day=1),
    )
