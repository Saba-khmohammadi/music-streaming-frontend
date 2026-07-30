from __future__ import annotations

import base64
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
    ArtistSampleWork,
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
from core.services.notifications import ensure_artist_verification_notifications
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


DEMO_MP3_BASE64 = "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"


def make_mp3_sample(name: str) -> ContentFile:
    return ContentFile(base64.b64decode(DEMO_MP3_BASE64), name=f"{name}.mp3")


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
            ("arash.artist@example.com", "Arash Band", User.Role.ARTIST),
            ("nila.artist@example.com", "Nila Wave", User.Role.ARTIST),
            ("sepehr.artist@example.com", "Sepehr Off", User.Role.ARTIST),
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
        for email, stage_name, biography in [
            ("arash.artist@example.com", "Arash Band", "Demo electronic artist account."),
            ("nila.artist@example.com", "Nila Wave", "Demo alternative-pop artist account."),
            ("sepehr.artist@example.com", "Sepehr Off", "Demo indie artist account."),
        ]:
            ArtistProfile.objects.update_or_create(
                user=users[email],
                defaults={
                    "stage_name": stage_name,
                    "biography": biography,
                    "status": ArtistProfile.Status.APPROVED,
                    "verified_at": now,
                    "reviewed_by": users["admin@example.com"],
                    "rejection_reason": "",
                },
            )
        pending_artist, _ = ArtistProfile.objects.update_or_create(
            user=users["pending.artist@example.com"],
            defaults={
                "stage_name": "Pending Echo",
                "biography": "Artist verification request awaiting review.",
                "status": ArtistProfile.Status.PENDING,
                "verified_at": None,
                "reviewed_by": None,
                "rejection_reason": "",
            },
        )
        if not pending_artist.sample_works.exists():
            sample = ArtistSampleWork(artist=pending_artist, display_name="pending-echo-sample.mp3")
            sample.file.save("pending-echo-sample.mp3", make_mp3_sample("pending-echo-sample"), save=False)
            sample.save()
        ensure_artist_verification_notifications(pending_artist)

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
