from django.db.models import Count

from core.models import StreamEvent, Track


def get_recommended_tracks(user, limit=12):
    listened_ids = set(
        StreamEvent.objects.filter(user=user).values_list("track_id", flat=True)
    )

    favorite_genres = (
        StreamEvent.objects.filter(user=user)
        .values("track__genre")
        .annotate(count=Count("id"))
        .order_by("-count")
    )

    genres = [
        item["track__genre"]
        for item in favorite_genres
        if item["track__genre"]
    ][:5]

    if not genres:
        return (
            Track.objects.filter(
                publication_state=Track.PublicationState.PUBLISHED
            )
            .annotate(popularity=Count("stream_events"))
            .order_by("-popularity", "-release_at")[:limit]
        )

    return (
        Track.objects.filter(
            publication_state=Track.PublicationState.PUBLISHED,
            genre__in=genres,
        )
        .exclude(id__in=listened_ids)
        .annotate(popularity=Count("stream_events"))
        .order_by("-popularity", "-release_at")[:limit]
    )