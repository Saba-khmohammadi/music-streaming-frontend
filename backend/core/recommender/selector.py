from core.models import StreamEvent
from .recommender import get_recommended_tracks
from .hybrid import get_hybrid_recommendations


def get_best_recommendations(user, limit=12):
    """
    Select the best recommendation strategy based on user's
    listening history.

    0 streams:
        Popularity fallback

    1-4 streams:
        Content-based recommender

    5+ streams:
        Hybrid recommender
    """

    stream_count = StreamEvent.objects.filter(user=user).count()

    if stream_count == 0:
        return get_recommended_tracks(user, limit=limit)

    if stream_count < 5:
        return get_recommended_tracks(user, limit=limit)

    return get_hybrid_recommendations(user, limit=limit)