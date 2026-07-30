from __future__ import annotations

from datetime import timedelta

import pytest
from django.core.management import call_command
from django.utils import timezone

from core.models import ArtistFollow, Notification, Playlist, Ticket
from core.services.notifications import create_notification

pytestmark = pytest.mark.django_db


def test_artist_approval_creates_notification(api_client, support_user, pending_artist):
    artist_user, profile = pending_artist
    api_client.force_authenticate(support_user)
    response = api_client.post(f"/api/v1/artists/{profile.id}/approve/")
    assert response.status_code == 200
    assert artist_user.notifications.filter(title__icontains="approved").exists()


def test_artist_rejection_requires_reason(api_client, support_user, pending_artist):
    _, profile = pending_artist
    api_client.force_authenticate(support_user)
    assert api_client.post(f"/api/v1/artists/{profile.id}/reject/", {"reason": ""}, format="json").status_code == 400


def test_artist_rejection_notification_contains_reason(api_client, support_user, pending_artist):
    artist_user, profile = pending_artist
    api_client.force_authenticate(support_user)
    response = api_client.post(f"/api/v1/artists/{profile.id}/reject/", {"reason": "Incomplete sample"}, format="json")
    assert response.status_code == 200
    assert artist_user.notifications.filter(message__icontains="Incomplete sample").exists()


def test_ticket_creation_notifies_support(api_client, listener, support_user):
    api_client.force_authenticate(listener)
    response = api_client.post("/api/v1/tickets/", {"subject": "Help", "body": "Please help"}, format="json")
    assert response.status_code == 201
    assert support_user.notifications.filter(notification_type="ticket").exists()


def test_support_reply_notifies_owner(api_client, listener, support_user):
    api_client.force_authenticate(listener)
    ticket = api_client.post("/api/v1/tickets/", {"subject": "Help", "body": "Issue"}, format="json").data
    api_client.force_authenticate(support_user)
    response = api_client.post(f"/api/v1/tickets/{ticket['id']}/message/", {"body": "Resolved"}, format="json")
    assert response.status_code == 200
    assert response.data["status"] == "answered"
    assert listener.notifications.filter(title="Support replied").exists()


def test_private_ticket_cannot_be_read_by_another_user(api_client, listener, other_listener):
    api_client.force_authenticate(listener)
    ticket_id = api_client.post("/api/v1/tickets/", {"subject": "Private", "body": "Secret"}, format="json").data["id"]
    api_client.force_authenticate(other_listener)
    assert api_client.get(f"/api/v1/tickets/{ticket_id}/").status_code == 404


def test_closed_ticket_rejects_new_message(api_client, listener, support_user):
    api_client.force_authenticate(listener)
    ticket_id = api_client.post("/api/v1/tickets/", {"subject": "Close", "body": "Issue"}, format="json").data["id"]
    api_client.force_authenticate(support_user)
    api_client.post(f"/api/v1/tickets/{ticket_id}/close/")
    api_client.force_authenticate(listener)
    assert api_client.post(f"/api/v1/tickets/{ticket_id}/message/", {"body": "Again"}, format="json").status_code == 400


def test_notification_daily_limit_is_deterministic(listener):
    listener.preferences.notification_limit = 1
    listener.preferences.save()
    first = create_notification(listener, title="One", message="One")
    second = create_notification(listener, title="Two", message="Two")
    assert first is not None
    assert second is None
    assert listener.notifications.count() == 1


def test_notification_zero_limit_disables_creation(listener):
    listener.preferences.notification_limit = 0
    listener.preferences.save()
    assert create_notification(listener, title="No", message="No") is None


def test_mark_notification_read_and_read_all(api_client, listener):
    one = Notification.objects.create(recipient=listener, title="A", message="A")
    Notification.objects.create(recipient=listener, title="B", message="B")
    api_client.force_authenticate(listener)
    response = api_client.post(f"/api/v1/notifications/{one.id}/mark_read/")
    assert response.status_code == 200 and response.data["isRead"] is True
    assert api_client.post("/api/v1/notifications/mark_all_read/").status_code == 200
    assert not listener.notifications.filter(is_read=False).exists()


def test_user_cannot_delete_another_users_notification(api_client, listener, other_listener):
    notification = Notification.objects.create(recipient=other_listener, title="Private", message="Private")
    api_client.force_authenticate(listener)
    assert api_client.delete(f"/api/v1/notifications/{notification.id}/").status_code == 404


def test_preferences_persist_after_new_session(api_client, listener):
    api_client.force_authenticate(listener)
    response = api_client.patch(
        "/api/v1/users/me/preferences/",
        {"notificationLimit": 7, "systemSound": "classic", "language": "fa"},
        format="json",
    )
    assert response.status_code == 200
    api_client.force_authenticate(None)
    api_client.force_authenticate(listener)
    second = api_client.get("/api/v1/users/me/preferences/")
    assert second.data == {"notificationLimit": 7, "systemSound": "classic", "language": "fa"}


def test_follow_self_is_rejected(api_client, listener):
    api_client.force_authenticate(listener)
    assert api_client.post(f"/api/v1/users/{listener.id}/follow/").status_code == 400


def test_duplicate_follow_is_idempotent(api_client, listener, other_listener):
    api_client.force_authenticate(listener)
    first = api_client.post(f"/api/v1/users/{other_listener.id}/follow/")
    second = api_client.post(f"/api/v1/users/{other_listener.id}/follow/")
    assert first.status_code == second.status_code == 200
    assert listener.following_user_links.count() == 1


def test_unsupported_methods_return_405(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    assert api_client.put(f"/api/v1/notifications/{listener.id}/", {}, format="json").status_code in {404, 405}
    assert api_client.patch(f"/api/v1/tracks/{public_track.id}/play/", {}, format="json").status_code == 405


def test_invalid_payload_returns_consistent_error_envelope(api_client, listener):
    api_client.force_authenticate(listener)
    response = api_client.post("/api/v1/playlists/", {"title": ""}, format="json")
    assert response.status_code == 400
    assert response.data["error"]["status"] == 400
    assert "details" in response.data["error"]


def test_list_endpoints_are_paginated(api_client, listener):
    Playlist.objects.bulk_create([Playlist(owner=listener, title=f"List {index}") for index in range(3)])
    api_client.force_authenticate(listener)
    response = api_client.get("/api/v1/playlists/")
    assert response.status_code == 200
    assert set(["count", "next", "previous", "results"]).issubset(response.data)


def test_track_search_and_ordering(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    response = api_client.get("/api/v1/tracks/?search=Public&ordering=-release_at")
    assert response.status_code == 200
    assert response.data["results"][0]["id"] == str(public_track.id)


def test_scheduled_release_notifications_are_public_and_idempotent(listener, approved_artist, early_track):
    _, artist = approved_artist
    ArtistFollow.objects.create(follower=listener, artist=artist)

    call_command("process_scheduled_releases")
    assert not listener.notifications.filter(notification_type=Notification.Type.RELEASE).exists()

    early_track.release_at = timezone.now() - timedelta(seconds=1)
    early_track.save(update_fields=["release_at", "updated_at"])
    call_command("process_scheduled_releases")
    call_command("process_scheduled_releases")

    early_track.refresh_from_db()
    assert early_track.release_notified_at is not None
    assert listener.notifications.filter(notification_type=Notification.Type.RELEASE).count() == 1


def test_verification_decision_notification_bypasses_artist_notification_limit(
    api_client,
    support_user,
    pending_artist,
):
    artist_user, profile = pending_artist
    artist_user.preferences.notification_limit = 0
    artist_user.preferences.save(update_fields=["notification_limit", "updated_at"])

    api_client.force_authenticate(support_user)
    response = api_client.post(f"/api/v1/artists/{profile.id}/approve/")

    assert response.status_code == 200
    assert artist_user.notifications.filter(
        notification_type=Notification.Type.VERIFICATION,
        title__icontains="approved",
    ).exists()
