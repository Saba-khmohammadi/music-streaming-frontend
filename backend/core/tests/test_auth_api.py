from __future__ import annotations

import re

import pytest
from django.core import mail
from django.contrib.auth.hashers import check_password

from core.models import ArtistProfile, ArtistSampleWork, User
from core.tests.conftest import audio_file

pytestmark = pytest.mark.django_db


def test_listener_registration_hashes_password_and_returns_no_password(api_client, plans):
    response = api_client.post(
        "/api/v1/auth/register/listener/",
        {
            "displayName": "New Listener",
            "email": "new@example.com",
            "password": "StrongPass123!",
            "passwordConfirm": "StrongPass123!",
            "birthDate": "2000-01-02",
            "gender": "other",
            "privacyAccepted": True,
        },
        format="json",
    )
    assert response.status_code == 201
    assert "password" not in response.data
    user = User.objects.get(email="new@example.com")
    assert user.password != "StrongPass123!"
    assert check_password("StrongPass123!", user.password)


def test_duplicate_email_returns_400(api_client, listener):
    response = api_client.post(
        "/api/v1/auth/register/listener/",
        {
            "displayName": "Duplicate",
            "email": listener.email,
            "password": "StrongPass123!",
            "passwordConfirm": "StrongPass123!",
            "birthDate": "2000-01-02",
            "gender": "other",
            "privacyAccepted": True,
        },
        format="json",
    )
    assert response.status_code == 400


def test_privacy_acceptance_is_required(api_client, plans):
    response = api_client.post(
        "/api/v1/auth/register/listener/",
        {
            "displayName": "No Privacy",
            "email": "privacy@example.com",
            "password": "StrongPass123!",
            "passwordConfirm": "StrongPass123!",
            "birthDate": "2000-01-02",
            "gender": "other",
            "privacyAccepted": False,
        },
        format="json",
    )
    assert response.status_code == 400


def test_artist_multipart_registration_creates_pending_profile_and_sample(api_client, support_user, plans):
    response = api_client.post(
        "/api/v1/auth/register/artist/",
        {
            "artistName": "Fresh Artist",
            "biography": "Bio",
            "email": "fresh-artist@example.com",
            "password": "StrongPass123!",
            "passwordConfirm": "StrongPass123!",
            "sampleWorks": [audio_file("sample.mp3")],
        },
        format="multipart",
    )
    assert response.status_code == 201
    profile = ArtistProfile.objects.get(stage_name="Fresh Artist")
    assert profile.status == ArtistProfile.Status.PENDING
    assert ArtistSampleWork.objects.filter(artist=profile).count() == 1
    assert support_user.notifications.filter(notification_type="verification").exists()


def test_artist_registration_requires_sample(api_client, plans):
    response = api_client.post(
        "/api/v1/auth/register/artist/",
        {
            "artistName": "No Sample",
            "email": "nosample@example.com",
            "password": "StrongPass123!",
            "passwordConfirm": "StrongPass123!",
        },
        format="multipart",
    )
    assert response.status_code == 400


def test_login_sets_http_only_auth_cookies(api_client, listener):
    response = api_client.post("/api/v1/auth/login/", {"email": listener.email, "password": "StrongPass123!"})
    assert response.status_code == 200
    assert response.cookies["music_access"]["httponly"]
    assert response.cookies["music_refresh"]["httponly"]


def test_invalid_login_is_rejected(api_client, listener):
    response = api_client.post("/api/v1/auth/login/", {"email": listener.email, "password": "wrong"})
    assert response.status_code == 400


def test_unauthorized_current_user_is_401(api_client):
    response = api_client.get("/api/v1/auth/me/")
    assert response.status_code == 401


def test_password_recovery_emails_numeric_password_and_replaces_old_password(api_client, listener):
    response = api_client.post("/api/v1/auth/password-reset/", {"email": listener.email}, format="json")

    assert response.status_code == 200
    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == [listener.email]
    match = re.search(r"new password is: (\d{8})", mail.outbox[0].body)
    assert match is not None

    new_password = match.group(1)
    listener.refresh_from_db()
    assert listener.check_password(new_password)
    assert not listener.check_password("StrongPass123!")


def test_password_recovery_does_not_reveal_unknown_accounts(api_client, listener):
    known = api_client.post("/api/v1/auth/password-reset/", {"email": listener.email}, format="json")
    mail.outbox.clear()
    unknown = api_client.post("/api/v1/auth/password-reset/", {"email": "missing@example.com"}, format="json")
    assert known.status_code == unknown.status_code == 200
    assert known.data["detail"] == unknown.data["detail"]
    assert mail.outbox == []


def test_password_recovery_rejects_invalid_email(api_client):
    response = api_client.post("/api/v1/auth/password-reset/", {"email": "not-an-email"}, format="json")
    assert response.status_code == 400


def test_password_recovery_refuses_console_backend_and_keeps_password(api_client, listener, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
    response = api_client.post("/api/v1/auth/password-reset/", {"email": listener.email}, format="json")
    assert response.status_code == 503
    listener.refresh_from_db()
    assert listener.check_password("StrongPass123!")
