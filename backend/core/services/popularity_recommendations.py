from django.db.models import Count

from core.models import Track


def get_popular_tracks(user=None, limit=12):
    queryset = (
        Track.objects
        .filter(publication_state=Track.PublicationState.PUBLISHED)
        .annotate(stream_count=Count("stream_events"))
        .order_by("-stream_count", "-release_at")
    )

    if user:
        listened_ids = user.stream_events.values_list("track_id", flat=True)
        queryset = queryset.exclude(id__in=listened_ids)

    return queryset[:limit]