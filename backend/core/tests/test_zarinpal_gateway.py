from __future__ import annotations

from unittest.mock import Mock

from core.payments.gateways import ZarinpalSandboxGateway


def test_zarinpal_sandbox_request_payload_and_redirect(settings, monkeypatch):
    settings.PAYMENT_MERCHANT_ID = "11111111-2222-4333-8444-555555555555"
    settings.ZARINPAL_REQUEST_URL = "https://sandbox.zarinpal.com/pg/v4/payment/request.json"
    settings.ZARINPAL_STARTPAY_URL = "https://sandbox.zarinpal.com/pg/StartPay/{authority}"

    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = {
        "data": {"code": 100, "message": "Success", "authority": "S000000000000000000000000000000000001"},
        "errors": [],
    }
    post = Mock(return_value=response)
    monkeypatch.setattr("core.payments.gateways.requests.post", post)

    result = ZarinpalSandboxGateway().create_payment(
        amount_irr=150_000,
        description="test",
        callback_url="http://localhost:8000/api/v1/payments/callback/",
        email="listener@example.com",
    )

    assert result.authority.startswith("S")
    assert result.redirect_url == f"https://sandbox.zarinpal.com/pg/StartPay/{result.authority}"
    _, kwargs = post.call_args
    assert kwargs["json"] == {
        "merchant_id": settings.PAYMENT_MERCHANT_ID,
        "amount": 150_000,
        "currency": "IRR",
        "callback_url": "http://localhost:8000/api/v1/payments/callback/",
        "description": "test",
        "metadata": {"email": "listener@example.com"},
    }
    assert kwargs["headers"]["Accept"] == "application/json"


def test_zarinpal_verify_accepts_code_100_and_101(settings, monkeypatch):
    settings.PAYMENT_MERCHANT_ID = "11111111-2222-4333-8444-555555555555"
    settings.ZARINPAL_VERIFY_URL = "https://sandbox.zarinpal.com/pg/v4/payment/verify.json"

    response = Mock()
    response.raise_for_status.return_value = None
    response.json.return_value = {"data": {"code": 101, "ref_id": 987654321}, "errors": []}
    post = Mock(return_value=response)
    monkeypatch.setattr("core.payments.gateways.requests.post", post)

    result = ZarinpalSandboxGateway().verify_payment(
        amount_irr=150_000,
        authority="S000000000000000000000000000000000001",
        callback_payload={"Authority": "S000000000000000000000000000000000001", "Status": "OK"},
    )

    assert result.successful is True
    assert result.reference_id == "987654321"
    _, kwargs = post.call_args
    assert kwargs["json"]["amount"] == 150_000
    assert kwargs["json"]["authority"].startswith("S")
