from collections import defaultdict
import numpy as np
from django.db.models import Count
from sklearn.metrics.pairwise import cosine_similarity
from core.models import StreamEvent, Track
from .recommender import load_artifacts


def get_hybrid_recommendations(user, limit=12):
    try:
        vectorizer, track_matrix, track_ids = load_artifacts()
    except (FileNotFoundError, EOFError, ValueError):
        return _fallback_popular_tracks(user, limit)

    listened = list(
        StreamEvent.objects
        .filter(user=user)
        .values("track_id", "track__genre", "track__artist_id")
        .annotate(play_count=Count("id"))
        .order_by("-play_count")
    )

    if not listened:
        return _fallback_popular_tracks(user, limit)

    genre_weights = defaultdict(float)
    artist_weights = defaultdict(float)
    listened_ids = set()

    for item in listened:
        track_id = item["track_id"]
        play_count = item["play_count"]
        listened_ids.add(track_id)
        genre = item["track__genre"]
        artist_id = item["track__artist_id"]
        if genre:
            genre_weights[genre] += play_count
        if artist_id:
            artist_weights[artist_id] += play_count

    max_genre_weight = max(genre_weights.values(), default=1)
    normalized_genre_weights = {
        genre: weight / max_genre_weight
        for genre, weight in genre_weights.items()
    }

    max_artist_weight = max(artist_weights.values(), default=1)
    normalized_artist_weights = {
        artist_id: weight / max_artist_weight
        for artist_id, weight in artist_weights.items()
    }

    track_index = {track_id: index for index, track_id in enumerate(track_ids)}
    profile_indices = []
    profile_weights = []

    for item in listened:
        track_id = item["track_id"]
        if track_id in track_index:
            profile_indices.append(track_index[track_id])
            profile_weights.append(item["play_count"])

    if not profile_indices:
        return _fallback_popular_tracks(user, limit)
    user_profile = (
    track_matrix[profile_indices]
    .multiply(np.asarray(profile_weights).reshape(-1, 1))
    .sum(axis=0)
    )
    user_profile = np.asarray(user_profile).reshape(1, -1)

    similarities = cosine_similarity(user_profile, track_matrix).flatten()

    candidates = list(
        Track.objects
        .filter(publication_state=Track.PublicationState.PUBLISHED)
        .annotate(popularity_count=Count("stream_events"))
        .select_related("artist", "album")
    )

    if not candidates:
        return []

    max_popularity = max((track.popularity_count for track in candidates), default=1)
    if max_popularity <= 0:
        max_popularity = 1

    scored_tracks = []

    for track in candidates:
        if track.id in listened_ids:
            continue

        content_score = 0.0
        if track.id in track_index:
            idx = track_index[track.id]
            content_score = float(similarities[idx])

        genre_score = normalized_genre_weights.get(track.genre, 0.0)
        artist_id = getattr(track, "artist_id", None)
        artist_score = normalized_artist_weights.get(artist_id, 0.0)
        popularity_score = track.popularity_count / max_popularity

        final_score = (
            0.50 * content_score
            + 0.25 * genre_score
            + 0.15 * artist_score
            + 0.10 * popularity_score
        )
        scored_tracks.append((track, final_score))

    scored_tracks.sort(key=lambda x: x[1], reverse=True)
    return [track for track, _ in scored_tracks[:limit]]


def _fallback_popular_tracks(user, limit=12):
    listened_ids = set(
        StreamEvent.objects
        .filter(user=user)
        .values_list("track_id", flat=True)
    )
    return list(
        Track.objects
        .filter(publication_state=Track.PublicationState.PUBLISHED)
        .exclude(id__in=list(listened_ids))
        .annotate(popularity=Count("stream_events"))
        .order_by("-popularity", "-release_at")[:limit]
    )