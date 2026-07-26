from django.core.management.base import BaseCommand

from core.services.subscriptions import expire_stale_subscriptions


class Command(BaseCommand):
    help = "Idempotently mark expired paid subscriptions as expired."

    def handle(self, *args, **options):
        updated = expire_stale_subscriptions()
        self.stdout.write(self.style.SUCCESS(f"Expired {updated} subscription(s)."))
