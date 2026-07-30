from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from core.models import Playlist, StreamEvent, Subscription, Track
from core.services.subscriptions import activate_paid_subscription, calculate_amount, get_effective_subscription
from core.tests.conftest import activate_plan, audio_file, image_file

pytestmark = pytest.mark.django_db


def test_listener_cannot_access_admin_report(api_client, listener):
    api_client.force_authenticate(listener)
    assert api_client.get("/api/v1/reports/admin/").status_code == 403


def test_support_cannot_update_prices(api_client, support_user):
    api_client.force_authenticate(support_user)
    assert api_client.patch("/api/v1/plans/pricing/", {"silver": 1}, format="json").status_code == 403


def test_admin_can_update_dynamic_prices(api_client, admin_user, plans):
    api_client.force_authenticate(admin_user)
    response = api_client.patch("/api/v1/plans/pricing/", {"silver": 333_000, "gold": 777_000}, format="json")
    assert response.status_code == 200
    plans["silver"].refresh_from_db()
    assert plans["silver"].monthly_price_irr == 333_000


def test_unverified_artist_cannot_publish(api_client, pending_artist):
    user, _ = pending_artist
    api_client.force_authenticate(user)
    response = api_client.post(
        "/api/v1/tracks/",
        {"title": "Blocked", "audio": audio_file(), "duration": 10, "releaseDate": timezone.now().isoformat()},
        format="multipart",
    )
    assert response.status_code == 403


def test_unverified_artist_cannot_open_owned_track_data(api_client, pending_artist):
    user, _ = pending_artist
    api_client.force_authenticate(user)
    assert api_client.get("/api/v1/tracks/?owned=true").status_code == 403


def test_unverified_artist_cannot_open_owned_album_data(api_client, pending_artist):
    user, _ = pending_artist
    api_client.force_authenticate(user)
    assert api_client.get("/api/v1/albums/?owned=true").status_code == 403


def test_unverified_artist_cannot_open_artist_report(api_client, pending_artist):
    user, _ = pending_artist
    api_client.force_authenticate(user)
    assert api_client.get("/api/v1/reports/artist/").status_code == 403


def test_artist_cannot_edit_another_artists_track(api_client, approved_artist, other_artist, public_track):
    other_user, _ = other_artist
    api_client.force_authenticate(other_user)
    response = api_client.patch(f"/api/v1/tracks/{public_track.id}/", {"title": "Stolen"}, format="json")
    assert response.status_code == 404


def test_user_cannot_edit_another_users_playlist(api_client, listener, other_listener):
    playlist = Playlist.objects.create(owner=other_listener, title="Private")
    api_client.force_authenticate(listener)
    assert api_client.patch(f"/api/v1/playlists/{playlist.id}/", {"title": "Hacked"}, format="json").status_code == 404


def test_base_avatar_upload_is_denied(api_client, listener):
    api_client.force_authenticate(listener)
    response = api_client.patch("/api/v1/users/me/", {"avatar": image_file()}, format="multipart")
    assert response.status_code == 400


def test_silver_avatar_upload_is_allowed(api_client, listener, plans):
    activate_plan(listener, plans["silver"])
    api_client.force_authenticate(listener)
    response = api_client.patch("/api/v1/users/me/", {"avatar": image_file()}, format="multipart")
    assert response.status_code == 200
    assert response.data["avatarUrl"]


def test_base_download_is_denied(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    assert api_client.get(f"/api/v1/tracks/{public_track.id}/download/").status_code == 403


def test_silver_download_is_allowed(api_client, listener, plans, public_track):
    activate_plan(listener, plans["silver"])
    api_client.force_authenticate(listener)
    response = api_client.get(f"/api/v1/tracks/{public_track.id}/download/")
    assert response.status_code == 200
    assert "attachment" in response["Content-Disposition"]


def test_gold_can_see_early_access(api_client, listener, plans, early_track):
    activate_plan(listener, plans["gold"])
    api_client.force_authenticate(listener)
    ids = [row["id"] for row in api_client.get("/api/v1/tracks/").data["results"]]
    assert str(early_track.id) in ids


def test_base_and_silver_cannot_see_early_access(api_client, listener, plans, early_track):
    api_client.force_authenticate(listener)
    assert api_client.get(f"/api/v1/tracks/{early_track.id}/").status_code == 404
    activate_plan(listener, plans["silver"])
    assert api_client.get(f"/api/v1/tracks/{early_track.id}/").status_code == 404


def test_base_daily_stream_limit(api_client, listener, public_track):
    today = timezone.localdate()
    StreamEvent.objects.bulk_create([
        StreamEvent(user=listener, track=public_track, stream_date=today, stream_month=today.replace(day=1))
        for _ in range(60)
    ])
    api_client.force_authenticate(listener)
    assert api_client.post(f"/api/v1/tracks/{public_track.id}/play/").status_code == 429


def test_silver_has_unlimited_streams(api_client, listener, plans, public_track):
    activate_plan(listener, plans["silver"])
    today = timezone.localdate()
    StreamEvent.objects.bulk_create([
        StreamEvent(user=listener, track=public_track, stream_date=today, stream_month=today.replace(day=1))
        for _ in range(65)
    ])
    api_client.force_authenticate(listener)
    assert api_client.post(f"/api/v1/tracks/{public_track.id}/play/").status_code == 201


def test_base_playlist_limit_is_six(api_client, listener):
    Playlist.objects.bulk_create([Playlist(owner=listener, title=f"P{i}") for i in range(6)])
    api_client.force_authenticate(listener)
    assert api_client.post("/api/v1/playlists/", {"title": "Seventh"}, format="json").status_code == 403


def test_silver_playlist_limit_is_one_hundred(api_client, listener, plans):
    activate_plan(listener, plans["silver"])
    Playlist.objects.bulk_create([Playlist(owner=listener, title=f"P{i}") for i in range(100)])
    api_client.force_authenticate(listener)
    assert api_client.post("/api/v1/playlists/", {"title": "101"}, format="json").status_code == 403


def test_gold_playlists_are_unlimited(api_client, listener, plans):
    activate_plan(listener, plans["gold"])
    Playlist.objects.bulk_create([Playlist(owner=listener, title=f"P{i}") for i in range(105)])
    api_client.force_authenticate(listener)
    assert api_client.post("/api/v1/playlists/", {"title": "106"}, format="json").status_code == 201


def test_expired_subscription_falls_back_to_base(listener, plans):
    Subscription.objects.create(
        user=listener, plan=plans["gold"], start_at=timezone.now() - timedelta(days=40),
        end_at=timezone.now() - timedelta(days=1), status="active", duration_months=1
    )
    assert get_effective_subscription(listener).plan.code == "base"


def test_amount_is_calculated_from_database_price(plans):
    assert calculate_amount(plans["gold"], 6) == plans["gold"].monthly_price_irr * 6
    with pytest.raises(ValueError):
        calculate_amount(plans["gold"], 2)
