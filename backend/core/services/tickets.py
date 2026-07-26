from __future__ import annotations

from django.db import transaction

from core.models import Notification, Ticket, TicketMessage, User
from core.services.notifications import create_notification, notify_roles


@transaction.atomic
def create_ticket(*, owner: User, subject: str, body: str) -> Ticket:
    ticket = Ticket.objects.create(owner=owner, subject=subject.strip())
    TicketMessage.objects.create(ticket=ticket, sender=owner, body=body.strip())
    notify_roles(
        roles=[User.Role.SUPPORT, User.Role.ADMIN],
        title="New support ticket",
        message=f"{owner.display_name} created ticket: {ticket.subject}",
        notification_type=Notification.Type.TICKET,
        link=f"/dashboard?ticket={ticket.id}",
    )
    return ticket


@transaction.atomic
def add_ticket_message(*, ticket: Ticket, sender: User, body: str) -> TicketMessage:
    locked = Ticket.objects.select_for_update().select_related("owner").get(pk=ticket.pk)
    if locked.status == Ticket.Status.CLOSED:
        raise ValueError("Closed tickets cannot receive messages.")
    message = TicketMessage.objects.create(ticket=locked, sender=sender, body=body.strip())
    if sender.role in {User.Role.SUPPORT, User.Role.ADMIN}:
        locked.status = Ticket.Status.ANSWERED
        create_notification(
            locked.owner,
            title="Support replied",
            message=f"A support reply was added to: {locked.subject}",
            notification_type=Notification.Type.TICKET,
            link=f"/support?ticket={locked.id}",
        )
    else:
        locked.status = Ticket.Status.OPEN
        notify_roles(
            roles=[User.Role.SUPPORT, User.Role.ADMIN],
            title="Ticket updated",
            message=f"{locked.owner.display_name} added a message to: {locked.subject}",
            notification_type=Notification.Type.TICKET,
            link=f"/dashboard?ticket={locked.id}",
        )
    locked.save(update_fields=["status", "updated_at"])
    return message
