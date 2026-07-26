from datetime import date

from django.core.management.base import BaseCommand, CommandError

from core.services.reports import generate_monthly_payouts


class Command(BaseCommand):
    help = "Idempotently generate or refresh artist payout rows for a month."

    def add_arguments(self, parser):
        parser.add_argument("--month", help="Month in YYYY-MM format; defaults to the current month.")

    def handle(self, *args, **options):
        month = None
        if options["month"]:
            try:
                month = date.fromisoformat(f"{options['month']}-01")
            except ValueError as exc:
                raise CommandError("--month must use YYYY-MM.") from exc
        created, updated = generate_monthly_payouts(month)
        self.stdout.write(self.style.SUCCESS(f"Created {created}; updated {updated} payout row(s)."))
