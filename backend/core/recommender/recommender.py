import os
import pickle
import numpy as np
from django.conf import settings
from django.db.models import Count
from sklearn.metrics.pairwise import cosine_similarity

from core.models import StreamEvent, Track


ARTIFACTS_DIR = os.path.join(
    settings.BASE_DIR,
    "core",
    "recommender",
    "artifacts",
)


def load_artifacts():
    with open(
        os.path.join(ARTIFACTS_DIR, "tfidf_vectorizer.pkl"),
        "rb",
    ) as f:
        vectorizer = pickle.load(f)

    with open(
        os.path.join(ARTIFACTS_DIR, "track_matrix.pkl"),
        "rb",
    ) as f:
        track_matrix = pickle.load(f)

    with open(
        os.path.join(ARTIFACTS_DIR, "track_ids.pkl"),
        "rb",
    ) as f:
        track_ids = pickle.load(f)

    return vectorizer, track_matrix, track_ids


def get_recommended_tracks(user, limit=12):
    vectorizer, track_matrix, track_ids = load_artifacts()

    listened = list(
        StreamEvent.objects
        .filter(user=user)
        .values("track_id")
        .annotate(count=Count("id"))
        .order_by("-count")
    )

    if not listened:
        return (
            Track.objects
            .filter(
                publication_state=Track.PublicationState.PUBLISHED
            )
            .annotate(popularity=Count("stream_events"))
            .order_by("-popularity", "-release_at")[:limit]
        )

    track_index = {
        track_id: index
        for index, track_id in enumerate(track_ids)
    }

    profile_indices = []
    weights = []

    for item in listened:
        track_id = item["track_id"]

        if track_id in track_index:
            profile_indices.append(track_index[track_id])
            weights.append(item["count"])

    if not profile_indices:
        return (
            Track.objects
            .filter(
                publication_state=Track.PublicationState.PUBLISHED
            )
            .annotate(popularity=Count("stream_events"))
            .order_by("-popularity", "-release_at")[:limit]
        )

    # محاسبه پروفایل کاربر (ترکیب وزنی آهنگ‌های گوش‌شده)
    user_profile = track_matrix[profile_indices].multiply(weights).sum(axis=0)
    # تبدیل به آرایه numpy با شکل (1, n_features) برای cosine_similarity
    user_profile = np.asarray(user_profile).reshape(1, -1)

    # محاسبه شباهت کسینوسی با همه آهنگ‌ها (track_matrix به صورت اسپارس باقی می‌ماند)
    similarities = cosine_similarity(
        user_profile,
        track_matrix,
    ).flatten()

    listened_ids = {
        item["track_id"]
        for item in listened
    }

    ranked = sorted(
        zip(track_ids, similarities),
        key=lambda x: x[1],
        reverse=True,
    )

    recommended_ids = [
        track_id
        for track_id, score in ranked
        if track_id not in listened_ids
    ][:limit]

    tracks = Track.objects.filter(
        id__in=recommended_ids,
        publication_state=Track.PublicationState.PUBLISHED,
    )

    track_map = {
        track.id: track
        for track in tracks
    }

    return [
        track_map[track_id]
        for track_id in recommended_ids
        if track_id in track_map
    ]