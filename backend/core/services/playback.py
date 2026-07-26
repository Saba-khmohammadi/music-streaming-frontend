from __future__ import annotations

from dataclasses import dataclass

from django.conf import settings
from django.core import signing
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, Throttled

from core.models import StreamEvent, Track, User
from core.services.subscriptions import get_effective_subscription



PLAYBACK_TOKEN_SALT = "music-streaming.playback"


def issue_playback_token(*, user: User, track: Track, event: StreamEvent) -> str:
    """Create a short-lived signed authorization for audio byte delivery."""
    return signing.dumps(
        {"user_id": str(user.id), "track_id": str(track.id), "event_id": str(event.id)},
        salt=PLAYBACK_TOKEN_SALT,
        compress=True,
    )


def validate_playback_token(*, token: str, user: User, track: Track) -> StreamEvent:
    """Validate that a stream URL came from a successful playback registration."""
    if not token:
        raise PermissionDenied("A playback authorization token is required.")
    try:
        payload = signing.loads(
            token,
            salt=PLAYBACK_TOKEN_SALT,
            max_age=settings.PLAYBACK_TOKEN_MAX_AGE_SECONDS,
        )
    except signing.SignatureExpired as exc:
        raise PermissionDenied("Playback authorization has expired.") from exc
    except signing.BadSignature as exc:
        raise PermissionDenied("Playback authorization is invalid.") from exc

    if payload.get("user_id") != str(user.id) or payload.get("track_id") != str(track.id):
        raise PermissionDenied("Playback authorization does not match this user or track.")
    try:
        return StreamEvent.objects.get(
            id=payload.get("event_id"),
            user=user,
            track=track,
        )
    except (StreamEvent.DoesNotExist, ValueError, TypeError) as exc:
        raise PermissionDenied("Playback authorization is no longer valid.") from exc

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
