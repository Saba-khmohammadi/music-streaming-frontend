from __future__ import annotations

from datetime import date

from django.db import transaction
from django.utils import timezone

from core.models import Notification, User


@transaction.atomic
def create_notification(
    recipient: User,
    *,
    title: str,
    message: str,
    notification_type: str = Notification.Type.GENERAL,
    link: str = "",
    now=None,
) -> Notification | None:
    """Create a notification while enforcing the user's deterministic daily limit."""
    now = now or timezone.now()
    # Do not join the optional reverse OneToOne preferences row while using
    # SELECT ... FOR UPDATE; PostgreSQL cannot lock the nullable side of the
    # generated OUTER JOIN. Accessing preferences below performs a safe
    # separate lookup when the row exists.
    recipient = User.objects.select_for_update().get(pk=recipient.pk)
    preferences = getattr(recipient, "preferences", None)
    limit = preferences.notification_limit if preferences else 20
    if limit == 0:
        return None
    today: date = timezone.localdate(now)
    created_today = Notification.objects.select_for_update().filter(
        recipient=recipient,
        created_at__date=today,
    ).count()
    if created_today >= limit:
        return None
    return Notification.objects.create(
        recipient=recipient,
        title=title,
        message=message,
        notification_type=notification_type,
        link=link,
    )


def notify_roles(*, roles: list[str], title: str, message: str, notification_type: str, link: str = "") -> int:
    count = 0
    for user in User.objects.filter(role__in=roles, is_active=True, is_deleted=False).select_related("preferences"):
        if create_notification(
            user,
            title=title,
            message=message,
            notification_type=notification_type,
            link=link,
        ):
            count += 1
    return count
