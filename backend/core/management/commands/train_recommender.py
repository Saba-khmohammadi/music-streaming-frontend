from django.core.management.base import BaseCommand

from core.recommender.train import train_recommender


class Command(BaseCommand):
    help = "Train music recommender model"

    def handle(self, *args, **options):
        self.stdout.write("Starting recommender training...")

        train_recommender()

        self.stdout.write(
            self.style.SUCCESS(
                "Recommender training completed successfully!"
            )
        )
