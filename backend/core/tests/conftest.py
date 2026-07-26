from __future__ import annotations

from datetime import timedelta
from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from core.models import ArtistProfile, Subscription, SubscriptionPlan, Track, User, UserPreference


@pytest.fixture(autouse=True)
def configured_test_environment(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path / "media"
    settings.PAYMENT_GATEWAY = "fake"
    settings.TESTING = True
    settings.DEBUG = True
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.DEFAULT_FROM_EMAIL = "noreply@test.local"
    settings.RECOVERY_PASSWORD_DIGITS = 8
    settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]["password_recovery"] = "1000/hour"
    settings.PAYMENT_CALLBACK_URL = "http://testserver/api/v1/payments/callback/"
    settings.PAYMENT_FRONTEND_RETURN_URL = "http://frontend.test/settings"


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def plans(db):
    return {
        "base": SubscriptionPlan.objects.create(
            code="base", name="Base", monthly_price_irr=0, daily_stream_limit=60, playlist_limit=6
        ),
        "silver": SubscriptionPlan.objects.create(
            code="silver",
            name="Silver",
            monthly_price_irr=200_000,
            daily_stream_limit=None,
            playlist_limit=100,
            can_upload_avatar=True,
            can_download=True,
        ),
        "gold": SubscriptionPlan.objects.create(
            code="gold",
            name="Gold",
            monthly_price_irr=400_000,
            daily_stream_limit=None,
            playlist_limit=None,
            can_upload_avatar=True,
            can_download=True,
            can_early_access=True,
            can_analytics=True,
        ),
    }


def make_user(*, email: str, role: str = "listener", password: str = "StrongPass123!", display_name: str | None = None):
    user = User.objects.create_user(
        email=email,
        password=password,
        display_name=display_name or email.split("@")[0],
        role=role,
        privacy_accepted=True,
    )
    UserPreference.objects.get_or_create(user=user)
    return user


@pytest.fixture
def listener(db, plans):
    return make_user(email="listener@example.com")


@pytest.fixture
def other_listener(db, plans):
    return make_user(email="other@example.com")


@pytest.fixture
def support_user(db, plans):
    return make_user(email="support@example.com", role=User.Role.SUPPORT)


@pytest.fixture
def admin_user(db, plans):
    return make_user(email="admin@example.com", role=User.Role.ADMIN)


@pytest.fixture
def approved_artist(db, plans):
    user = make_user(email="artist@example.com", role=User.Role.ARTIST, display_name="Approved Artist")
    profile = ArtistProfile.objects.create(
        user=user,
        stage_name="Approved Artist",
        biography="Biography",
        status=ArtistProfile.Status.APPROVED,
        verified_at=timezone.now(),
    )
    return user, profile


@pytest.fixture
def other_artist(db, plans):
    user = make_user(email="artist2@example.com", role=User.Role.ARTIST, display_name="Other Artist")
    profile = ArtistProfile.objects.create(
        user=user,
        stage_name="Other Artist",
        status=ArtistProfile.Status.APPROVED,
        verified_at=timezone.now(),
    )
    return user, profile


@pytest.fixture
def pending_artist(db, plans):
    user = make_user(email="pending@example.com", role=User.Role.ARTIST, display_name="Pending Artist")
    profile = ArtistProfile.objects.create(user=user, stage_name="Pending Artist")
    return user, profile


def audio_file(name: str = "track.mp3", content_type: str = "audio/mpeg"):
    return SimpleUploadedFile(name, b"ID3" + b"audio-bytes" * 20, content_type=content_type)


def image_file(name: str = "cover.png"):
    output = BytesIO()
    Image.new("RGB", (2, 2), (100, 100, 100)).save(output, format="PNG")
    return SimpleUploadedFile(name, output.getvalue(), content_type="image/png")


@pytest.fixture
def public_track(db, approved_artist):
    _, artist = approved_artist
    return Track.objects.create(
        artist=artist,
        title="Public Track",
        audio_file=audio_file(),
        duration_seconds=180,
        genre="Pop",
        release_at=timezone.now() - timedelta(days=1),
        publication_state=Track.PublicationState.PUBLISHED,
    )


@pytest.fixture
def early_track(db, approved_artist):
    _, artist = approved_artist
    return Track.objects.create(
        artist=artist,
        title="Early Track",
        audio_file=audio_file("early.mp3"),
        duration_seconds=200,
        release_at=timezone.now() + timedelta(days=5),
        early_access_at=timezone.now() - timedelta(hours=1),
        publication_state=Track.PublicationState.PUBLISHED,
    )


def activate_plan(user, plan, months=1):
    now = timezone.now()
    return Subscription.objects.create(
        user=user,
        plan=plan,
        start_at=now,
        end_at=now + timedelta(days=30 * months),
        duration_months=months,
        status=Subscription.Status.ACTIVE,
    )
