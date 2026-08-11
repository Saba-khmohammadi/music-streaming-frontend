from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any
from uuid import uuid4

import requests
from django.conf import settings


@dataclass(frozen=True)
class PaymentRequestResult:
    authority: str
    redirect_url: str
    raw: dict[str, Any]


@dataclass(frozen=True)
class PaymentVerificationResult:
    successful: bool
    reference_id: str
    cancelled: bool
    raw: dict[str, Any]


class PaymentGateway(ABC):
    name: str

    @abstractmethod
    def create_payment(self, *, amount_irr: int, description: str, callback_url: str, email: str) -> PaymentRequestResult:
        raise NotImplementedError

    @abstractmethod
    def normalize_callback(self, payload: dict[str, Any]) -> dict[str, str]:
        raise NotImplementedError

    @abstractmethod
    def verify_payment(self, *, amount_irr: int, authority: str, callback_payload: dict[str, Any]) -> PaymentVerificationResult:
        raise NotImplementedError


class ZarinpalSandboxGateway(PaymentGateway):
    name = "zarinpal"

    def __init__(self) -> None:
        self.merchant_id = settings.PAYMENT_MERCHANT_ID
        if not self.merchant_id:
            raise RuntimeError("PAYMENT_MERCHANT_ID is required for the Zarinpal gateway.")

    def create_payment(self, *, amount_irr: int, description: str, callback_url: str, email: str) -> PaymentRequestResult:
        payload = {
            "merchant_id": self.merchant_id,
            "amount": amount_irr,
            "currency": "IRR",
            "callback_url": callback_url,
            "description": description,
            "metadata": {"email": email},
        }
        response = requests.post(
            settings.ZARINPAL_REQUEST_URL,
            json=payload,
            headers={"Accept": "application/json", "Content-Type": "application/json"},
            timeout=15,
        )
        response.raise_for_status()
        raw = response.json()
        data = raw.get("data") or {}
        authority = data.get("authority")
        if not authority or int(data.get("code", 0)) not in {100, 101}:
            raise RuntimeError(f"Zarinpal payment request failed: {raw}")
        return PaymentRequestResult(
            authority=authority,
            redirect_url=settings.ZARINPAL_STARTPAY_URL.format(authority=authority),
            raw=raw,
        )

    def normalize_callback(self, payload: dict[str, Any]) -> dict[str, str]:
        return {
            "authority": str(payload.get("Authority") or payload.get("authority") or ""),
            "status": str(payload.get("Status") or payload.get("status") or ""),
        }

    def verify_payment(self, *, amount_irr: int, authority: str, callback_payload: dict[str, Any]) -> PaymentVerificationResult:
        normalized = self.normalize_callback(callback_payload)
        if normalized["status"].upper() != "OK":
            return PaymentVerificationResult(False, "", True, {"callback": normalized})
        payload = {
            "merchant_id": self.merchant_id,
            "amount": amount_irr,
            "authority": authority,
        }
        response = requests.post(
            settings.ZARINPAL_VERIFY_URL,
            json=payload,
            headers={"Accept": "application/json", "Content-Type": "application/json"},
            timeout=15,
        )
        response.raise_for_status()
        raw = response.json()
        data = raw.get("data") or {}
        code = int(data.get("code", 0))
        return PaymentVerificationResult(
            successful=code in {100, 101},
            reference_id=str(data.get("ref_id") or ""),
            cancelled=False,
            raw=raw,
        )


class FakePaymentGateway(PaymentGateway):
    """Deterministic gateway for tests and explicitly configured local development only."""

    name = "fake"

    def create_payment(self, *, amount_irr: int, description: str, callback_url: str, email: str) -> PaymentRequestResult:
        authority = f"fake-{uuid4().hex}"
        return PaymentRequestResult(
            authority=authority,
            redirect_url=f"{settings.PAYMENT_FAKE_CHECKOUT_URL}?authority={authority}",
            raw={"fake": True, "amount": amount_irr},
        )

    def normalize_callback(self, payload: dict[str, Any]) -> dict[str, str]:
        return {
            "authority": str(payload.get("authority") or payload.get("Authority") or ""),
            "status": str(payload.get("status") or payload.get("Status") or ""),
        }

    def verify_payment(self, *, amount_irr: int, authority: str, callback_payload: dict[str, Any]) -> PaymentVerificationResult:
        normalized = self.normalize_callback(callback_payload)
        successful = normalized["status"].upper() == "OK" and normalized["authority"] == authority
        return PaymentVerificationResult(
            successful=successful,
            reference_id=f"FAKE-{authority[-12:]}" if successful else "",
            cancelled=normalized["status"].upper() in {"NOK", "CANCELLED", "CANCELED"},
            raw={"fake": True, "callback": normalized, "amount": amount_irr},
        )


def get_payment_gateway(name: str | None = None) -> PaymentGateway:
    selected = (name or settings.PAYMENT_GATEWAY).lower()
    if selected == "fake":
        if not settings.DEBUG and not getattr(settings, "TESTING", False):
            raise RuntimeError("Fake payment gateway is prohibited outside tests/development.")
        return FakePaymentGateway()
    if selected == "zarinpal":
        return ZarinpalSandboxGateway()
    raise RuntimeError(f"Unsupported payment gateway: {selected}")
