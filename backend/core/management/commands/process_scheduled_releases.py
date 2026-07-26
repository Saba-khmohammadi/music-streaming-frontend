from __future__ import annotations

from django.core.management.base import BaseCommand
from django.utils import timezone

from core.models import Track
from core.services.releases import notify_release


class Command(BaseCommand):
    help = "Create idempotent follower notifications for tracks whose public release time has arrived."

    def handle(self, *args, **options):
        now = timezone.now()
        candidates = Track.objects.filter(
            publication_state=Track.PublicationState.PUBLISHED,
            release_at__lte=now,
            release_notified_at__isnull=True,
        ).only("id")
        processed = 0
        notifications = 0
        for track in candidates.iterator():
            notifications += notify_release(track, now=now)
            processed += 1
        self.stdout.write(
            self.style.SUCCESS(
                f"Processed {processed} public releases and created {notifications} follower notifications."
            )
        )
