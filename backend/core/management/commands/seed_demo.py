from __future__ import annotations

import io
import math
import struct
import wave
from datetime import timedelta

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw

from core.models import (
    Album,
    ArtistProfile,
    MonthlyPayout,
    Notification,
    Playlist,
    PlaylistTrack,
    Subscription,
    SubscriptionPlan,
    Ticket,
    TicketMessage,
    Track,
    User,
    UserPreference,
)
from core.services.reports import calculate_reward

DEMO_PASSWORD = "Password123!"


def make_cover(label: str) -> ContentFile:
    image = Image.new("RGB", (512, 512), (35, 37, 50))
    draw = ImageDraw.Draw(image)
    draw.rectangle((32, 32, 480, 480), outline=(235, 81, 132), width=8)
    draw.text((64, 230), label[:28], fill=(255, 255, 255))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return ContentFile(buffer.getvalue(), name=f"{label.lower().replace(' ', '-')}.png")


def make_wave(name: str, seconds: int = 2) -> ContentFile:
    sample_rate = 8_000
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(sample_rate)
        frames = bytearray()
        for index in range(sample_rate * seconds):
            value = int(3_000 * math.sin(2 * math.pi * 440 * index / sample_rate))
            frames.extend(struct.pack("<h", value))
        output.writeframes(bytes(frames))
    return ContentFile(buffer.getvalue(), name=f"{name}.wav")


class Command(BaseCommand):
    help = "Idempotently seed local development plans, accounts and safe placeholder media."

    @transaction.atomic
    def handle(self, *args, **options):
        plans = {
            SubscriptionPlan.Code.BASE: {
                "name": "Base",
                "monthly_price_irr": 0,
                "daily_stream_limit": 60,
                "playlist_limit": 6,
                "can_upload_avatar": False,
                "can_download": False,
                "can_early_access": False,
                "can_analytics": False,
            },
            SubscriptionPlan.Code.SILVER: {
                "name": "Silver",
                "monthly_price_irr": 1_500_000,
                "daily_stream_limit": None,
                "playlist_limit": 100,
                "can_upload_avatar": True,
                "can_download": True,
                "can_early_access": False,
                "can_analytics": False,
            },
            SubscriptionPlan.Code.GOLD: {
                "name": "Gold",
                "monthly_price_irr": 2_500_000,
                "daily_stream_limit": None,
                "playlist_limit": None,
                "can_upload_avatar": True,
                "can_download": True,
                "can_early_access": True,
                "can_analytics": True,
            },
        }
        for code, defaults in plans.items():
            SubscriptionPlan.objects.update_or_create(code=code, defaults=defaults)

        users = {}
        account_specs = [
            ("listener@example.com", "Demo Listener", User.Role.LISTENER),
            ("silver@example.com", "Silver Listener", User.Role.LISTENER),
            ("gold@example.com", "Gold Listener", User.Role.LISTENER),
            ("artist@example.com", "Aurora Lane", User.Role.ARTIST),
            ("pending.artist@example.com", "Pending Echo", User.Role.ARTIST),
            ("support@example.com", "Support Agent", User.Role.SUPPORT),
            ("admin@example.com", "System Admin", User.Role.ADMIN),
        ]
        for email, display_name, role in account_specs:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    "display_name": display_name,
                    "role": role,
                    "privacy_accepted": True,
                    "username": email.split("@", 1)[0].replace(".", "_"),
                    "is_staff": role == User.Role.ADMIN,
                    "is_superuser": role == User.Role.ADMIN,
                },
            )
            if created or not user.check_password(DEMO_PASSWORD):
                user.set_password(DEMO_PASSWORD)
                user.save(update_fields=["password", "updated_at"])
            UserPreference.objects.get_or_create(user=user)
            users[email] = user

        now = timezone.now()
        for email, code in [("silver@example.com", SubscriptionPlan.Code.SILVER), ("gold@example.com", SubscriptionPlan.Code.GOLD)]:
            user = users[email]
            Subscription.objects.filter(
                user=user,
                status=Subscription.Status.ACTIVE,
                end_at__lte=now,
            ).update(status=Subscription.Status.EXPIRED)
            if not Subscription.objects.filter(user=user, status=Subscription.Status.ACTIVE, end_at__gt=now).exists():
                Subscription.objects.create(
                    user=user,
                    plan_id=code,
                    start_at=now,
                    end_at=now + timedelta(days=365),
                    status=Subscription.Status.ACTIVE,
                    duration_months=12,
                )

        approved_artist, _ = ArtistProfile.objects.update_or_create(
            user=users["artist@example.com"],
            defaults={
                "stage_name": "Aurora Lane",
                "biography": "Dream-pop artist and demo account.",
                "status": ArtistProfile.Status.APPROVED,
                "verified_at": now,
                "reviewed_by": users["admin@example.com"],
            },
        )
        ArtistProfile.objects.update_or_create(
            user=users["pending.artist@example.com"],
            defaults={
                "stage_name": "Pending Echo",
                "biography": "Artist verification request awaiting review.",
                "status": ArtistProfile.Status.PENDING,
            },
        )

        album, album_created = Album.objects.get_or_create(
            artist=approved_artist,
            title="Midnight Signals",
            defaults={
                "genre": "Dream Pop",
                "release_type": Album.ReleaseType.ALBUM,
                "release_at": now - timedelta(days=30),
                "publication_state": Album.PublicationState.PUBLISHED,
            },
        )
        if album_created or not album.cover:
            album.cover.save("midnight-signals.png", make_cover("Midnight Signals"), save=True)

        tracks = []
        for title, days, early in [
            ("Neon River", -30, False),
            ("Afterglow", -20, False),
            ("Future Memory", 5, True),
        ]:
            track, created = Track.objects.get_or_create(
                artist=approved_artist,
                title=title,
                defaults={
                    "album": album if title != "Future Memory" else None,
                    "duration_seconds": 2,
                    "lyrics": "Demo instrumental placeholder.",
                    "genre": "Dream Pop",
                    "release_at": now + timedelta(days=days),
                    "early_access_at": now - timedelta(days=1) if early else None,
                    "publication_state": Track.PublicationState.PUBLISHED,
                },
            )
            if created or not track.audio_file:
                track.audio_file.save(f"{title}.wav", make_wave(title.lower().replace(" ", "-")), save=False)
                track.cover.save(f"{title}.png", make_cover(title), save=False)
                track.save()
            tracks.append(track)

        playlist, _ = Playlist.objects.get_or_create(owner=users["listener@example.com"], title="My Demo Mix")
        for index, track in enumerate(tracks[:2]):
            PlaylistTrack.objects.get_or_create(playlist=playlist, track=track, defaults={"position": index})

        ticket, created = Ticket.objects.get_or_create(owner=users["listener@example.com"], subject="Demo support ticket")
        if created:
            TicketMessage.objects.create(ticket=ticket, sender=users["listener@example.com"], body="Can you help with my account?")
            TicketMessage.objects.create(ticket=ticket, sender=users["support@example.com"], body="Of course. This is a seeded reply.")
            ticket.status = Ticket.Status.ANSWERED
            ticket.save(update_fields=["status", "updated_at"])

        Notification.objects.get_or_create(
            recipient=users["listener@example.com"],
            title="Welcome to the demo",
            defaults={"message": "The API-backed demo data is ready.", "link": "/home"},
        )

        unique_listeners, streams = 8, 34
        MonthlyPayout.objects.get_or_create(
            artist=approved_artist,
            month=now.date().replace(day=1),
            defaults={
                "unique_listeners": unique_listeners,
                "streams": streams,
                "reward_irr": calculate_reward(unique_listeners=unique_listeners, streams=streams),
            },
        )

        self.stdout.write(self.style.SUCCESS("Demo data is ready. Password for all demo accounts: Password123!"))
