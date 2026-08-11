import os
import pickle

from django.conf import settings
from sklearn.feature_extraction.text import TfidfVectorizer

from core.models import Track


def build_track_text(track):
    parts = [
        track.title or "",
        track.genre or "",
    ]

    if track.artist:
        parts.append(track.artist.stage_name or "")

    if track.album:
        parts.append(track.album.title or "")

    return " ".join(str(part) for part in parts if part)


def train_recommender():
    tracks = list(
        Track.objects.filter(
            publication_state=Track.PublicationState.PUBLISHED
        ).select_related("artist", "album")
    )

    if not tracks:
        raise ValueError("No published tracks found.")

    documents = [build_track_text(track) for track in tracks]

    vectorizer = TfidfVectorizer(
        lowercase=True,
        ngram_range=(1, 2),
    )

    track_matrix = vectorizer.fit_transform(documents)

    artifacts_dir = os.path.join(
        settings.BASE_DIR,
        "core",
        "recommender",
        "artifacts",
    )

    os.makedirs(artifacts_dir, exist_ok=True)

    with open(
        os.path.join(artifacts_dir, "tfidf_vectorizer.pkl"),
        "wb",
    ) as f:
        pickle.dump(vectorizer, f)

    with open(
        os.path.join(artifacts_dir, "track_matrix.pkl"),
        "wb",
    ) as f:
        pickle.dump(track_matrix, f)

    with open(
        os.path.join(artifacts_dir, "track_ids.pkl"),
        "wb",
    ) as f:
        pickle.dump([track.id for track in tracks], f)

    print(f"Trained on {len(tracks)} tracks.")

