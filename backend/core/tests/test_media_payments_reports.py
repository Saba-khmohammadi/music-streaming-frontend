from __future__ import annotations

from datetime import timedelta

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone

from core.models import MonthlyPayout, PaymentTransaction, StreamEvent, Subscription, Track
from core.payments.gateways import FakePaymentGateway
from core.payments.services import initiate_checkout, verify_callback
from core.services.reports import calculate_reward, generate_monthly_payouts
from core.services.subscriptions import activate_paid_subscription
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


def test_audio_range_request_supports_seeking(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    response = api_client.get(f"/api/v1/tracks/{public_track.id}/stream/", HTTP_RANGE="bytes=0-5")
    assert response.status_code == 206
    assert response["Accept-Ranges"] == "bytes"
    assert response["Content-Range"].startswith("bytes 0-5/")


def test_invalid_range_returns_416(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    response = api_client.get(f"/api/v1/tracks/{public_track.id}/stream/", HTTP_RANGE="bytes=999999-")
    assert response.status_code == 416


def test_direct_audio_media_path_is_not_public(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    response = api_client.get(f"/media/{public_track.audio_file.name}")
    assert response.status_code == 404


def test_playback_endpoint_creates_single_stream_event(api_client, listener, public_track):
    api_client.force_authenticate(listener)
    response = api_client.post(f"/api/v1/tracks/{public_track.id}/play/")
    assert response.status_code == 201
    assert StreamEvent.objects.filter(user=listener, track=public_track).count() == 1
    assert response.data["streamUrl"].endswith(f"/api/v1/tracks/{public_track.id}/stream/")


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


def test_support_can_list_pending_artist_details_and_download_sample(
    api_client,
    support_user,
    pending_artist,
):
    from core.models import ArtistSampleWork
    from core.tests.conftest import audio_file

    _, profile = pending_artist
    sample = ArtistSampleWork.objects.create(
        artist=profile,
        file=audio_file("verification-sample.mp3"),
        display_name="verification-sample.mp3",
    )
    api_client.force_authenticate(support_user)

    pending = api_client.get("/api/v1/artists/pending/")
    assert pending.status_code == 200
    row = next(item for item in pending.data["results"] if item["id"] == str(profile.id))
    assert row["email"] == profile.user.email
    assert row["bio"] == profile.biography
    assert row["sampleCount"] == 1
    assert row["sampleWorkFiles"][0]["downloadUrl"].endswith(
        f"/api/v1/artists/{profile.id}/samples/{sample.id}/download/"
    )

    download = api_client.get(f"/api/v1/artists/{profile.id}/samples/{sample.id}/download/")
    assert download.status_code == 200
    assert "attachment" in download.headers["Content-Disposition"]
    assert "verification-sample.mp3" in download.headers["Content-Disposition"]


def test_listener_cannot_download_artist_verification_sample(
    api_client,
    listener,
    pending_artist,
):
    from core.models import ArtistSampleWork
    from core.tests.conftest import audio_file

    _, profile = pending_artist
    sample = ArtistSampleWork.objects.create(
        artist=profile,
        file=audio_file("private-sample.mp3"),
        display_name="private-sample.mp3",
    )
    api_client.force_authenticate(listener)

    response = api_client.get(f"/api/v1/artists/{profile.id}/samples/{sample.id}/download/")
    assert response.status_code == 403


def test_support_can_see_current_prices_and_subscription_revenue_but_cannot_update_prices(api_client, support_user, listener, plans):
    PaymentTransaction.objects.create(
        user=listener,
        plan=plans["gold"],
        duration_months=1,
        amount_irr=plans["gold"].monthly_price_irr,
        gateway="fake",
        gateway_authority="support-visible-success",
        status=PaymentTransaction.Status.SUCCESSFUL,
        verified_at=timezone.now(),
    )
    api_client.force_authenticate(support_user)
    report = api_client.get("/api/v1/reports/support/")
    assert report.status_code == 200
    assert report.data["planPrices"]["gold"] == plans["gold"].monthly_price_irr
    assert report.data["subscriptionRevenue"] >= plans["gold"].monthly_price_irr

    denied = api_client.patch("/api/v1/plans/pricing/", {"gold": 999999}, format="json")
    assert denied.status_code == 403


def test_successful_payment_cancels_other_stale_pending_attempts(api_client, listener, plans):
    stale = PaymentTransaction.objects.create(
        user=listener,
        plan=plans["silver"],
        duration_months=1,
        amount_irr=plans["silver"].monthly_price_irr,
        gateway="fake",
        gateway_authority="stale-pending",
        status=PaymentTransaction.Status.PENDING,
    )
    api_client.force_authenticate(listener)
    checkout = api_client.post("/api/v1/payments/checkout/", {"plan": "gold", "durationMonths": 1}, format="json")
    assert checkout.status_code == 201
    stale.refresh_from_db()
    assert stale.status == PaymentTransaction.Status.CANCELLED

    authority = checkout.data["transaction"]["authority"]
    callback = api_client.get(f"/api/v1/payments/callback/?authority={authority}&status=OK")
    assert callback.status_code == 302
    current = PaymentTransaction.objects.get(gateway_authority=authority)
    assert current.status == PaymentTransaction.Status.SUCCESSFUL
    assert not PaymentTransaction.objects.filter(user=listener, status=PaymentTransaction.Status.PENDING).exists()
