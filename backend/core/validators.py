from __future__ import annotations

import mimetypes
from pathlib import Path
from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
AUDIO_EXTENSIONS = {".mp3", ".wav", ".flac"}
AUDIO_MIME_TYPES = {
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/flac",
    "audio/x-flac",
    "application/octet-stream",
}


def generated_upload_path(prefix: str, filename: str) -> str:
    extension = Path(filename).suffix.lower()
    return f"{prefix}/{uuid4().hex}{extension}"


def user_avatar_upload_to(instance, filename: str) -> str:
    return generated_upload_path("users", filename)


def artist_sample_upload_to(instance, filename: str) -> str:
    return generated_upload_path("artists/samples", filename)


def album_cover_upload_to(instance, filename: str) -> str:
    return generated_upload_path("albums/covers", filename)


def playlist_cover_upload_to(instance, filename: str) -> str:
    return generated_upload_path("playlists/covers", filename)


def track_cover_upload_to(instance, filename: str) -> str:
    return generated_upload_path("tracks/covers", filename)


def track_audio_upload_to(instance, filename: str) -> str:
    return generated_upload_path("tracks/audio", filename)


def _validate_file(file, *, extensions: set[str], mime_types: set[str], max_size: int, label: str) -> None:
    if not file or getattr(file, "size", 0) <= 0:
        raise ValidationError(f"{label} file is empty.")
    extension = Path(file.name).suffix.lower()
    if extension not in extensions:
        raise ValidationError(f"Unsupported {label} extension: {extension or 'none'}.")
    content_type = getattr(file, "content_type", None) or mimetypes.guess_type(file.name)[0]
    if content_type and content_type.lower() not in mime_types:
        raise ValidationError(f"Unsupported {label} MIME type: {content_type}.")
    if file.size > max_size:
        raise ValidationError(f"{label.capitalize()} exceeds the maximum allowed size.")


def validate_image(file) -> None:
    _validate_file(
        file,
        extensions=IMAGE_EXTENSIONS,
        mime_types=IMAGE_MIME_TYPES,
        max_size=settings.MAX_IMAGE_SIZE,
        label="image",
    )


def _validate_audio_signature(file, *, label: str) -> None:
    extension = Path(file.name).suffix.lower()
    try:
        position = file.tell()
        header = file.read(12)
        file.seek(position)
    except (AttributeError, OSError):
        return
    signatures = {
        ".flac": header.startswith(b"fLaC"),
        ".wav": header.startswith(b"RIFF") and header[8:12] == b"WAVE",
        ".mp3": header.startswith(b"ID3") or (len(header) >= 2 and header[0] == 0xFF and header[1] & 0xE0 == 0xE0),
    }
    if not signatures.get(extension, False):
        raise ValidationError(f"The {label} content does not match its file extension.")


def validate_audio(file) -> None:
    _validate_file(
        file,
        extensions=AUDIO_EXTENSIONS,
        mime_types=AUDIO_MIME_TYPES,
        max_size=settings.MAX_AUDIO_SIZE,
        label="audio",
    )
    _validate_audio_signature(file, label="audio")


def validate_artist_sample(file) -> None:
    _validate_file(
        file,
        extensions=AUDIO_EXTENSIONS,
        mime_types=AUDIO_MIME_TYPES,
        max_size=settings.MAX_SAMPLE_SIZE,
        label="sample audio",
    )
    _validate_audio_signature(file, label="sample audio")
