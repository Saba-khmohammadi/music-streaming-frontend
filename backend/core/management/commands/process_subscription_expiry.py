from django.core.management.base import BaseCommand

from core.services.subscriptions import process_subscription_lifecycle


class Command(BaseCommand):
    help = "Idempotently warn about near expiry, mark expired subscriptions, and notify users."

    def handle(self, *args, **options):
        result = process_subscription_lifecycle()
        self.stdout.write(
            self.style.SUCCESS(
                "Expired {expired_updates}; warnings {warnings_created}; "
                "expiry notifications {expiry_notifications_created}.".format(**result)
            )
        )
