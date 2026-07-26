from __future__ import annotations

from dataclasses import dataclass

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from core.models import Notification, PaymentTransaction, SubscriptionPlan, User
from core.payments.gateways import PaymentGateway, get_payment_gateway
from core.services.notifications import create_notification
from core.services.subscriptions import activate_paid_subscription, calculate_amount, get_effective_subscription


@dataclass(frozen=True)
class CheckoutResult:
    transaction: PaymentTransaction
    redirect_url: str


@transaction.atomic
def initiate_checkout(
    *,
    user: User,
    plan_code: str,
    duration_months: int,
    gateway: PaymentGateway | None = None,
) -> CheckoutResult:
    if user.role != User.Role.LISTENER:
        raise ValueError("Only ordinary listener accounts can purchase Silver or Gold subscriptions.")
    if plan_code == SubscriptionPlan.Code.BASE:
        raise ValueError("The Base plan is free and does not require checkout.")
    try:
        plan = SubscriptionPlan.objects.select_for_update().get(code=plan_code, is_active=True)
    except SubscriptionPlan.DoesNotExist as exc:
        raise ValueError("The selected subscription plan is unavailable.") from exc

    current_plan = get_effective_subscription(user).plan
    plan_rank = {
        SubscriptionPlan.Code.BASE: 0,
        SubscriptionPlan.Code.SILVER: 1,
        SubscriptionPlan.Code.GOLD: 2,
    }
    if plan_rank[plan.code] <= plan_rank[current_plan.code]:
        if current_plan.code == SubscriptionPlan.Code.GOLD:
            raise ValueError("Gold is already the highest available subscription plan.")
        raise ValueError(f"Only an upgrade above the current {current_plan.name} plan is allowed.")

    amount = calculate_amount(plan, duration_months)
    selected_gateway = gateway or get_payment_gateway()
    transaction_record = PaymentTransaction.objects.create(
        user=user,
        plan=plan,
        duration_months=duration_months,
        amount_irr=amount,
        gateway=selected_gateway.name,
        status=PaymentTransaction.Status.PENDING,
    )
    result = selected_gateway.create_payment(
        amount_irr=amount,
        description=f"{plan.name} subscription for {duration_months} month(s)",
        callback_url=settings.PAYMENT_CALLBACK_URL,
        email=user.email,
    )
    transaction_record.gateway_authority = result.authority
    transaction_record.request_metadata = result.raw
    transaction_record.save(update_fields=["gateway_authority", "request_metadata", "updated_at"])
    return CheckoutResult(transaction_record, result.redirect_url)


@transaction.atomic
def verify_callback(
    *,
    authority: str,
    payload: dict,
    gateway: PaymentGateway | None = None,
) -> PaymentTransaction:
    # Lock only rows reached through non-nullable joins. PostgreSQL rejects
    # FOR UPDATE when a nullable reverse one-to-one join (user__preferences)
    # is present because that table is on the nullable side of an OUTER JOIN.
    transaction_record = (
        PaymentTransaction.objects.select_for_update()
        .select_related("user", "plan")
        .get(gateway_authority=authority)
    )
    if transaction_record.status == PaymentTransaction.Status.SUCCESSFUL:
        if not transaction_record.activation_applied_at:
            activate_paid_subscription(transaction_record)
        return transaction_record
    selected_gateway = gateway or get_payment_gateway(transaction_record.gateway)
    result = selected_gateway.verify_payment(
        amount_irr=transaction_record.amount_irr,
        authority=authority,
        callback_payload=payload,
    )
    transaction_record.verification_metadata = result.raw
    transaction_record.reference_id = result.reference_id
    transaction_record.verified_at = timezone.now()
    if result.successful:
        transaction_record.status = PaymentTransaction.Status.SUCCESSFUL
    elif result.cancelled:
        transaction_record.status = PaymentTransaction.Status.CANCELLED
    else:
        transaction_record.status = PaymentTransaction.Status.FAILED
    transaction_record.save(
        update_fields=[
            "verification_metadata",
            "reference_id",
            "verified_at",
            "status",
            "updated_at",
        ]
    )
    if result.successful:
        activate_paid_subscription(transaction_record)
        create_notification(
            transaction_record.user,
            title="Subscription payment successful",
            message=f"Your {transaction_record.plan.name} subscription is active.",
            notification_type=Notification.Type.PAYMENT,
            link="/settings",
        )
    else:
        create_notification(
            transaction_record.user,
            title="Subscription payment was not completed",
            message=f"Transaction status: {transaction_record.status}.",
            notification_type=Notification.Type.PAYMENT,
            link="/settings",
        )
    return transaction_record
