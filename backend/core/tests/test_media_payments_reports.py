from __future__ import annotations

from datetime import timedelta
from urllib.parse import urlsplit

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone

from core.models import MonthlyPayout, PaymentTransaction, StreamEvent, Subscription, Track
from core.services.reports import admin_aggregate, calculate_reward, generate_monthly_payouts
from core.services.subscriptions import activate_paid_subscription, process_subscription_lifecycle
from core.tests.conftest import activate_plan, audio_file, image_file

pytestmark = pytest.mark.django_db


def test_verified_artist_can_upload_valid_audio(api_client, approved_artist):
    user, _ = approved_artist
    api_client.force_authenticate(user)
    response = api_client.post(
        "/api/v1/tracks/",
        {
            "title": "Uploaded",
            "audio": audio_file(),
            "cover": image_file(),
            "duration": 123,
            "releaseDate": (timezone.now() - timedelta(minutes=1)).isoformat(),
            "publicationState": "published",
            "genre": "Rock",
        },
        format="multipart",
    )
    assert response.status_code == 201
    track = Track.objects.get(title="Uploaded")
    assert track.audio_file.name.startswith("tracks/audio/")
    assert track.cover.name.startswith("tracks/covers/")


def test_invalid_audio_extension_is_rejected(api_client, approved_artist):
    user, _ = approved_artist
    api_client.force_authenticate(user)
    invalid = SimpleUploadedFile("malware.exe", b"bad", content_type="application/octet-stream")
    response = api_client.post(
        "/api/v1/tracks/",
        {"title": "Bad", "audio": invalid, "duration": 10, "releaseDate": timezone.now().isoformat()},
        format="multipart",
    )
    assert response.status_code == 400


def test_invalid_audio_mime_is_rejected(api_client, approved_artist):
    user, _ = approved_artist
    api_client.force_authenticate(user)
    invalid = SimpleUploadedFile("fake.mp3", b"not audio", content_type="text/plain")
    response = api_client.post(
        "/api/v1/tracks/",
        {"title": "Bad MIME", "audio": invalid, "duration": 10, "releaseDate": timezone.now().isoformat()},
        format="multipart",
    )
    assert response.status_code == 400


def test_corrupt_audio_content_is_rejected(api_client, approved_artist):
    user, _ = approved_artist
    api_client.force_authenticate(user)
    invalid = SimpleUploadedFile("fake.mp3", b"plain text pretending to be audio", content_type="audio/mpeg")
    response = api_client.post(
        "/api/v1/tracks/",
        {"title": "Corrupt", "audio": invalid, "duration": 10, "releaseDate": timezone.now().isoformat()},
        format="multipart",
    )
    assert response.status_code == 400


def _authorized_stream_path(api_client, track):
    authorization = api_client.post(f"/api/v1/tracks/{track.id}/play/")
    assert authorization.status_code == 201
    split = urlsplit(authorization.data["streamUrl"])
    return f"{split.path}?{split.query}"


def test_audio_range_request_supports_seeking(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    stream_path = _authorized_stream_path(api_client, public_track)
    response = api_client.get(stream_path, HTTP_RANGE="bytes=0-5")
    assert response.status_code == 206
    assert response["Accept-Ranges"] == "bytes"
    assert response["Content-Range"].startswith("bytes 0-5/")


def test_invalid_range_returns_416(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    stream_path = _authorized_stream_path(api_client, public_track)
    response = api_client.get(stream_path, HTTP_RANGE="bytes=999999-")
    assert response.status_code == 416


def test_direct_stream_without_playback_authorization_is_denied(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    response = api_client.get(f"/api/v1/tracks/{public_track.id}/stream/")
    assert response.status_code == 403


def test_playback_authorization_is_bound_to_the_user(api_client, listener, other_listener, public_track):
    api_client.force_authenticate(listener)
    stream_path = _authorized_stream_path(api_client, public_track)
    api_client.force_authenticate(other_listener)
    assert api_client.get(stream_path).status_code == 403


def test_direct_audio_media_path_is_not_public(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    response = api_client.get(f"/media/{public_track.audio_file.name}")
    assert response.status_code == 404


def test_playback_endpoint_creates_single_stream_event(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    response = api_client.post(f"/api/v1/tracks/{public_track.id}/play/")
    assert response.status_code == 201
    assert StreamEvent.objects.filter(user=listener, track=public_track).count() == 1
    assert f"/api/v1/tracks/{public_track.id}/stream/?token=" in response.data["streamUrl"]


def test_checkout_ignores_client_amount_and_uses_plan_price(api_client, listener, plans):
    api_client.force_authenticate(listener)
    response = api_client.post(
        "/api/v1/payments/checkout/",
        {"plan": "gold", "durationMonths": 3, "amount": 1},
        format="json",
    )
    assert response.status_code == 201
    transaction = PaymentTransaction.objects.get(pk=response.data["transaction"]["id"])
    assert transaction.amount_irr == plans["gold"].monthly_price_irr * 3
    assert transaction.status == "pending"

@pytest.mark.parametrize("duration", [1, 3, 6, 12])
def test_base_user_can_buy_silver_or_gold_for_supported_durations(api_client, listener, plans, duration):
    api_client.force_authenticate(listener)
    for plan_code in ("silver", "gold"):
        response = api_client.post(
            "/api/v1/payments/checkout/",
            {"plan": plan_code, "durationMonths": duration},
            format="json",
        )
        assert response.status_code == 201
        assert response.data["transaction"]["durationMonths"] == duration
        assert response.data["transaction"]["plan"] == plan_code


def test_silver_user_can_upgrade_only_to_gold(api_client, listener, plans):
    activate_plan(listener, plans["silver"])
    api_client.force_authenticate(listener)

    same_plan = api_client.post(
        "/api/v1/payments/checkout/",
        {"plan": "silver", "durationMonths": 3},
        format="json",
    )
    upgrade = api_client.post(
        "/api/v1/payments/checkout/",
        {"plan": "gold", "durationMonths": 6},
        format="json",
    )

    assert same_plan.status_code == 400
    assert "Only an upgrade" in str(same_plan.data)
    assert upgrade.status_code == 201
    assert upgrade.data["transaction"]["plan"] == "gold"
    assert upgrade.data["transaction"]["durationMonths"] == 6


def test_gold_user_cannot_start_another_subscription_checkout(api_client, listener, plans):
    activate_plan(listener, plans["gold"])
    api_client.force_authenticate(listener)

    for plan_code in ("silver", "gold"):
        response = api_client.post(
            "/api/v1/payments/checkout/",
            {"plan": plan_code, "durationMonths": 12},
            format="json",
        )
        assert response.status_code == 400
        assert "highest available" in str(response.data)


def test_checkout_rejects_unsupported_duration(api_client, listener):
    api_client.force_authenticate(listener)
    response = api_client.post(
        "/api/v1/payments/checkout/",
        {"plan": "silver", "durationMonths": 2},
        format="json",
    )
    assert response.status_code == 400


def test_successful_payment_activates_subscription(api_client, listener, plans):
    api_client.force_authenticate(listener)
    checkout = api_client.post("/api/v1/payments/checkout/", {"plan": "silver", "durationMonths": 1}, format="json")
    authority = checkout.data["transaction"]["authority"]
    callback = api_client.get(f"/api/v1/payments/callback/?authority={authority}&status=OK")
    assert callback.status_code == 302
    transaction = PaymentTransaction.objects.get(gateway_authority=authority)
    assert transaction.status == "successful"
    assert Subscription.objects.filter(user=listener, plan=plans["silver"], status="active").exists()


def test_failed_payment_does_not_activate_subscription(api_client, listener, plans):
    api_client.force_authenticate(listener)
    checkout = api_client.post("/api/v1/payments/checkout/", {"plan": "gold", "durationMonths": 1}, format="json")
    authority = checkout.data["transaction"]["authority"]
    api_client.get(f"/api/v1/payments/callback/?authority={authority}&status=FAILED")
    transaction = PaymentTransaction.objects.get(gateway_authority=authority)
    assert transaction.status == "failed"
    assert not Subscription.objects.filter(user=listener, plan=plans["gold"], status="active").exists()


def test_payment_callback_is_idempotent(api_client, listener, plans):
    api_client.force_authenticate(listener)
    checkout = api_client.post("/api/v1/payments/checkout/", {"plan": "gold", "durationMonths": 1}, format="json")
    authority = checkout.data["transaction"]["authority"]
    api_client.get(f"/api/v1/payments/callback/?authority={authority}&status=OK")
    first_end = Subscription.objects.get(user=listener, plan=plans["gold"], status="active").end_at
    api_client.get(f"/api/v1/payments/callback/?authority={authority}&status=OK")
    assert Subscription.objects.filter(user=listener, plan=plans["gold"]).count() == 1
    assert Subscription.objects.get(user=listener, plan=plans["gold"], status="active").end_at == first_end


def test_subscription_extension_starts_from_current_end(listener, plans):
    current = activate_plan(listener, plans["gold"])
    transaction = PaymentTransaction.objects.create(
        user=listener,
        plan=plans["gold"],
        duration_months=1,
        amount_irr=plans["gold"].monthly_price_irr,
        gateway="fake",
        gateway_authority="extension",
        status=PaymentTransaction.Status.SUCCESSFUL,
        verified_at=timezone.now(),
    )
    new_subscription = activate_paid_subscription(transaction)
    assert new_subscription.end_at > current.end_at + timedelta(days=25)


def test_reward_formula_is_centralized():
    assert calculate_reward(unique_listeners=100, streams=1000) == 13_000


def test_artist_report_aggregates_unique_listeners_and_streams(api_client, approved_artist, listener, other_listener, public_track):
    artist_user, _ = approved_artist
    month = timezone.localdate().replace(day=1)
    StreamEvent.objects.create(user=listener, track=public_track, stream_date=timezone.localdate(), stream_month=month)
    StreamEvent.objects.create(user=listener, track=public_track, stream_date=timezone.localdate(), stream_month=month)
    StreamEvent.objects.create(user=other_listener, track=public_track, stream_date=timezone.localdate(), stream_month=month)
    api_client.force_authenticate(artist_user)
    response = api_client.get("/api/v1/reports/artist/")
    assert response.status_code == 200
    assert response.data["streams"] == 3
    assert response.data["uniqueListeners"] == 2
    assert response.data["reward"] == 90


def test_admin_report_aggregates_distribution_revenue_and_payments(api_client, admin_user, listener, plans):
    activate_plan(listener, plans["silver"])
    PaymentTransaction.objects.create(
        user=listener,
        plan=plans["silver"],
        duration_months=1,
        amount_irr=200_000,
        gateway="fake",
        gateway_authority="paid",
        status="successful",
        verified_at=timezone.now(),
    )
    api_client.force_authenticate(admin_user)
    response = api_client.get("/api/v1/reports/admin/")
    assert response.status_code == 200
    assert response.data["subscriptionDistribution"]["silver"] == 1
    assert response.data["subscriptionRevenue"] == 200_000
    assert response.data["paymentCounts"]["successful"] == 1


def test_payout_generation_is_idempotent(approved_artist, listener, public_track):
    month = timezone.localdate().replace(day=1)
    StreamEvent.objects.create(user=listener, track=public_track, stream_date=timezone.localdate(), stream_month=month)
    first = generate_monthly_payouts(month)
    second = generate_monthly_payouts(month)
    assert first == (1, 0)
    assert second == (0, 1)
    assert MonthlyPayout.objects.count() == 1


def test_only_admin_can_mark_payout_paid(api_client, admin_user, support_user, approved_artist):
    _, profile = approved_artist
    payout = MonthlyPayout.objects.create(artist=profile, month=timezone.localdate().replace(day=1), reward_irr=100)
    api_client.force_authenticate(support_user)
    assert api_client.post(f"/api/v1/payouts/{payout.id}/mark_paid/").status_code == 403
    api_client.force_authenticate(admin_user)
    response = api_client.post(f"/api/v1/payouts/{payout.id}/mark_paid/")
    assert response.status_code == 200
    payout.refresh_from_db()
    assert payout.status == "paid"
    assert payout.paid_by == admin_user


def test_paid_payout_is_not_recalculated(approved_artist, listener, public_track, admin_user):
    _, profile = approved_artist
    month = timezone.localdate().replace(day=1)
    payout = MonthlyPayout.objects.create(
        artist=profile,
        month=month,
        unique_listeners=1,
        streams=1,
        reward_irr=40,
        status=MonthlyPayout.Status.PAID,
        paid_at=timezone.now(),
        paid_by=admin_user,
    )
    StreamEvent.objects.create(
        user=listener,
        track=public_track,
        stream_date=timezone.localdate(),
        stream_month=month,
    )

    assert generate_monthly_payouts(month) == (0, 0)
    payout.refresh_from_db()
    assert (payout.unique_listeners, payout.streams, payout.reward_irr, payout.status) == (1, 1, 40, "paid")


def test_fake_checkout_opens_visible_simulator_and_stays_pending(api_client, listener, plans):
    api_client.force_authenticate(listener)
    checkout = api_client.post(
        "/api/v1/payments/checkout/",
        {"plan": "silver", "durationMonths": 1},
        format="json",
    )
    assert checkout.status_code == 201
    redirect_url = checkout.data["redirectUrl"]
    assert "/api/v1/payments/fake/checkout/" in redirect_url
    authority = checkout.data["transaction"]["authority"]
    page = api_client.get(f"/api/v1/payments/fake/checkout/?authority={authority}")
    assert page.status_code == 200
    assert "Local Test Payment Gateway" in page.content.decode("utf-8")
    assert PaymentTransaction.objects.get(gateway_authority=authority).status == "pending"


def test_user_can_list_only_own_payment_history(api_client, listener, other_listener, plans):
    PaymentTransaction.objects.create(
        user=listener, plan=plans["silver"], duration_months=1, amount_irr=100, gateway="fake", gateway_authority="mine"
    )
    PaymentTransaction.objects.create(
        user=other_listener, plan=plans["gold"], duration_months=1, amount_irr=200, gateway="fake", gateway_authority="other"
    )
    api_client.force_authenticate(listener)
    response = api_client.get("/api/v1/payments/")
    assert response.status_code == 200
    assert len(response.data["results"]) == 1
    assert response.data["results"][0]["authority"] == "mine"


def test_support_and_admin_cannot_purchase_listener_subscriptions(api_client, support_user, admin_user, plans):
    for user in (support_user, admin_user):
        api_client.force_authenticate(user)
        response = api_client.post(
            "/api/v1/payments/checkout/",
            {"plan": "gold", "durationMonths": 1},
            format="json",
        )
        assert response.status_code == 400
        assert "listener accounts" in str(response.data)


def test_subscription_lifecycle_notifications_are_idempotent(listener, plans):
    now = timezone.now()
    subscription = Subscription.objects.create(
        user=listener,
        plan=plans["silver"],
        start_at=now - timedelta(days=20),
        end_at=now + timedelta(days=2),
        status=Subscription.Status.ACTIVE,
        duration_months=1,
    )
    process_subscription_lifecycle(now=now)
    process_subscription_lifecycle(now=now)
    warning_link = f"/settings?subscription={subscription.id}&event=expiring"
    assert listener.notifications.filter(link=warning_link).count() == 1

    expiry_now = now + timedelta(days=3)
    process_subscription_lifecycle(now=expiry_now)
    process_subscription_lifecycle(now=expiry_now)
    subscription.refresh_from_db()
    expiry_link = f"/settings?subscription={subscription.id}&event=expired"
    assert subscription.status == Subscription.Status.EXPIRED
    assert listener.notifications.filter(link=expiry_link).count() == 1


def test_admin_subscription_distribution_excludes_staff_and_artist_accounts(
    listener, support_user, admin_user, approved_artist, plans
):
    activate_plan(listener, plans["silver"])
    artist_user, _ = approved_artist
    report = admin_aggregate()
    assert report["subscriptionDistribution"] == {"base": 0, "silver": 1, "gold": 0}
    assert support_user.id != listener.id
    assert admin_user.id != listener.id
    assert artist_user.id != listener.id


def test_audio_file_size_limit_is_enforced(api_client, approved_artist, settings):
    user, _ = approved_artist
    settings.MAX_AUDIO_SIZE = 4
    api_client.force_authenticate(user)
    response = api_client.post(
        "/api/v1/tracks/",
        {
            "title": "Too Large",
            "audio": audio_file(),
            "duration": 10,
            "releaseDate": timezone.now().isoformat(),
        },
        format="multipart",
    )
    assert response.status_code == 400
