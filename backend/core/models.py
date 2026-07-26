from __future__ import annotations

import uuid
from pathlib import Path

from django.contrib.auth.models import AbstractUser, UserManager
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone

from .validators import (
    album_cover_upload_to,
    artist_sample_upload_to,
    playlist_cover_upload_to,
    track_audio_upload_to,
    track_cover_upload_to,
    user_avatar_upload_to,
    validate_artist_sample,
    validate_audio,
    validate_image,
)


class EmailUserManager(UserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError("Email is required.")
        email = self.normalize_email(email).lower()
        username = extra_fields.pop("username", None) or f"user_{uuid.uuid4().hex[:12]}"
        user = self.model(email=email, username=username, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        UserPreference.objects.get_or_create(user=user)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", User.Role.ADMIN)
        return self._create_user(email, password, **extra_fields)


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class User(AbstractUser, TimeStampedModel):
    class Role(models.TextChoices):
        LISTENER = "listener", "Listener"
        ARTIST = "artist", "Artist"
        SUPPORT = "support", "Support"
        ADMIN = "admin", "Admin"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    display_name = models.CharField(max_length=120)
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.LISTENER)
    birth_date = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=32, blank=True)
    avatar = models.ImageField(
        upload_to=user_avatar_upload_to,
        validators=[validate_image],
        blank=True,
        null=True,
    )
    privacy_accepted = models.BooleanField(default=False)
    is_deleted = models.BooleanField(default=False)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["display_name"]
    objects = EmailUserManager()

    class Meta:
        ordering = ["display_name", "email"]
        indexes = [
            models.Index(fields=["role"], name="core_user_role_99b443_idx"),
            models.Index(fields=["email"], name="core_user_email_736e3a_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["role"],
                condition=Q(role="admin", is_deleted=False),
                name="single_effective_admin",
            )
        ]

    def clean(self):
        super().clean()
        if self.role == self.Role.ADMIN:
            query = User.objects.filter(role=self.Role.ADMIN, is_deleted=False)
            if self.pk:
                query = query.exclude(pk=self.pk)
            if query.exists():
                raise ValidationError({"role": "Only one effective system administrator is allowed."})

    def save(self, *args, **kwargs):
        self.email = self.email.lower().strip()
        self.full_clean(exclude=["password"])
        return super().save(*args, **kwargs)

    def soft_delete(self) -> None:
        avatar_storage = self.avatar.storage if self.avatar else None
        avatar_name = self.avatar.name if self.avatar else ""
        self.is_deleted = True
        self.is_active = False
        self.email = f"deleted-{self.id}@invalid.local"
        self.avatar = None
        self.save(update_fields=["is_deleted", "is_active", "email", "avatar", "updated_at"])
        if avatar_storage and avatar_name:
            transaction.on_commit(lambda: avatar_storage.delete(avatar_name))


class UserPreference(TimeStampedModel):
    class Sound(models.TextChoices):
        SOFT = "soft", "Soft"
        CLASSIC = "classic", "Classic"
        OFF = "off", "Off"

    class Language(models.TextChoices):
        FA = "fa", "Persian"
        EN = "en", "English"

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="preferences")
    notification_limit = models.PositiveSmallIntegerField(default=20, validators=[MinValueValidator(0)])
    system_sound = models.CharField(max_length=16, choices=Sound.choices, default=Sound.SOFT)
    language = models.CharField(max_length=4, choices=Language.choices, default=Language.EN)


class ArtistProfile(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="artist_profile")
    stage_name = models.CharField(max_length=150, unique=True)
    biography = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    rejection_reason = models.TextField(blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_artist_profiles",
    )

    class Meta:
        ordering = ["stage_name"]
        indexes = [models.Index(fields=["status"], name="core_artist_status_2352f0_idx")]

    @property
    def verified(self) -> bool:
        return self.status == self.Status.APPROVED


class ArtistSampleWork(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    artist = models.ForeignKey(ArtistProfile, on_delete=models.CASCADE, related_name="sample_works")
    file = models.FileField(upload_to=artist_sample_upload_to, validators=[validate_artist_sample])
    display_name = models.CharField(max_length=255, blank=True)

    def save(self, *args, **kwargs):
        if not self.display_name and self.file:
            self.display_name = Path(self.file.name).name
        super().save(*args, **kwargs)


class SubscriptionPlan(TimeStampedModel):
    class Code(models.TextChoices):
        BASE = "base", "Base"
        SILVER = "silver", "Silver"
        GOLD = "gold", "Gold"

    code = models.CharField(max_length=16, choices=Code.choices, primary_key=True)
    name = models.CharField(max_length=64)
    monthly_price_irr = models.PositiveBigIntegerField(default=0)
    daily_stream_limit = models.PositiveIntegerField(null=True, blank=True)
    playlist_limit = models.PositiveIntegerField(null=True, blank=True)
    can_upload_avatar = models.BooleanField(default=False)
    can_download = models.BooleanField(default=False)
    can_early_access = models.BooleanField(default=False)
    can_analytics = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["monthly_price_irr"]


class PaymentTransaction(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SUCCESSFUL = "successful", "Successful"
        FAILED = "failed", "Failed"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.PROTECT, related_name="payment_transactions")
    plan = models.ForeignKey(SubscriptionPlan, on_delete=models.PROTECT, related_name="transactions")
    duration_months = models.PositiveSmallIntegerField()
    amount_irr = models.PositiveBigIntegerField()
    gateway = models.CharField(max_length=32)
    gateway_authority = models.CharField(max_length=128, blank=True, db_index=True)
    reference_id = models.CharField(max_length=128, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    request_metadata = models.JSONField(default=dict, blank=True)
    verification_metadata = models.JSONField(default=dict, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    activation_applied_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(duration_months__in=[1, 3, 6, 12]),
                name="payment_valid_duration",
            ),
            models.UniqueConstraint(
                fields=["gateway", "gateway_authority"],
                condition=~Q(gateway_authority=""),
                name="unique_gateway_authority",
            ),
        ]


class Subscription(TimeStampedModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        EXPIRED = "expired", "Expired"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="subscriptions")
    plan = models.ForeignKey(SubscriptionPlan, on_delete=models.PROTECT, related_name="subscriptions")
    start_at = models.DateTimeField()
    end_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    duration_months = models.PositiveSmallIntegerField(default=1)
    transaction = models.OneToOneField(
        PaymentTransaction,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="subscription",
    )

    class Meta:
        ordering = ["-end_at", "-created_at"]
        indexes = [models.Index(fields=["user", "status", "end_at"], name="core_subscr_user_id_7ecffe_idx")]
        constraints = [
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(status="active"),
                name="one_active_subscription_per_user",
            )
        ]

    @property
    def is_effective(self) -> bool:
        return self.status == self.Status.ACTIVE and (self.end_at is None or self.end_at > timezone.now())


class Album(TimeStampedModel):
    class ReleaseType(models.TextChoices):
        ALBUM = "album", "Album"
        SINGLE = "single", "Single"

    class PublicationState(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    artist = models.ForeignKey(ArtistProfile, on_delete=models.CASCADE, related_name="albums")
    title = models.CharField(max_length=200)
    cover = models.ImageField(upload_to=album_cover_upload_to, validators=[validate_image], blank=True, null=True)
    genre = models.CharField(max_length=80, blank=True)
    release_type = models.CharField(max_length=16, choices=ReleaseType.choices, default=ReleaseType.ALBUM)
    release_at = models.DateTimeField()
    publication_state = models.CharField(
        max_length=16,
        choices=PublicationState.choices,
        default=PublicationState.DRAFT,
    )

    class Meta:
        ordering = ["-release_at"]
        constraints = [models.UniqueConstraint(fields=["artist", "title", "release_at"], name="unique_album_release")]
        indexes = [models.Index(fields=["publication_state", "release_at"], name="core_album_publica_f40ddd_idx")]


class Track(TimeStampedModel):
    class PublicationState(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    artist = models.ForeignKey(ArtistProfile, on_delete=models.CASCADE, related_name="tracks")
    album = models.ForeignKey(Album, on_delete=models.SET_NULL, related_name="tracks", null=True, blank=True)
    title = models.CharField(max_length=200)
    audio_file = models.FileField(upload_to=track_audio_upload_to, validators=[validate_audio])
    cover = models.ImageField(upload_to=track_cover_upload_to, validators=[validate_image], blank=True, null=True)
    duration_seconds = models.PositiveIntegerField(default=0)
    lyrics = models.TextField(blank=True)
    genre = models.CharField(max_length=80, blank=True)
    release_at = models.DateTimeField()
    publication_state = models.CharField(
        max_length=16,
        choices=PublicationState.choices,
        default=PublicationState.DRAFT,
    )
    early_access_at = models.DateTimeField(null=True, blank=True)
    release_notified_at = models.DateTimeField(null=True, blank=True, editable=False)
    collaborators = models.ManyToManyField(ArtistProfile, through="TrackCollaborator", related_name="collaborations")

    class Meta:
        ordering = ["-release_at"]
        constraints = [models.UniqueConstraint(fields=["artist", "title", "release_at"], name="unique_track_release")]
        indexes = [models.Index(fields=["publication_state", "release_at", "early_access_at"], name="core_track_publica_83123c_idx")]


class TrackCollaborator(models.Model):
    track = models.ForeignKey(Track, on_delete=models.CASCADE)
    artist = models.ForeignKey(ArtistProfile, on_delete=models.CASCADE)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [models.UniqueConstraint(fields=["track", "artist"], name="unique_track_collaborator")]


class Playlist(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="playlists")
    title = models.CharField(max_length=160)
    cover = models.ImageField(upload_to=playlist_cover_upload_to, validators=[validate_image], blank=True, null=True)
    tracks = models.ManyToManyField(Track, through="PlaylistTrack", related_name="playlists")

    class Meta:
        ordering = ["-updated_at"]
        constraints = [models.UniqueConstraint(fields=["owner", "title"], name="unique_playlist_title_per_owner")]


class PlaylistTrack(models.Model):
    playlist = models.ForeignKey(Playlist, on_delete=models.CASCADE, related_name="playlist_tracks")
    track = models.ForeignKey(Track, on_delete=models.CASCADE, related_name="playlist_entries")
    position = models.PositiveIntegerField(default=0)
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["position", "added_at"]
        constraints = [
            models.UniqueConstraint(fields=["playlist", "track"], name="unique_track_in_playlist"),
            models.UniqueConstraint(fields=["playlist", "position"], name="unique_playlist_position"),
        ]


class UserFollow(TimeStampedModel):
    follower = models.ForeignKey(User, on_delete=models.CASCADE, related_name="following_user_links")
    followed = models.ForeignKey(User, on_delete=models.CASCADE, related_name="follower_user_links")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["follower", "followed"], name="unique_user_follow"),
            models.CheckConstraint(condition=~Q(follower=models.F("followed")), name="prevent_self_user_follow"),
        ]


class ArtistFollow(TimeStampedModel):
    follower = models.ForeignKey(User, on_delete=models.CASCADE, related_name="following_artist_links")
    artist = models.ForeignKey(ArtistProfile, on_delete=models.CASCADE, related_name="follower_links")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["follower", "artist"], name="unique_artist_follow")]


class StreamEvent(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.PROTECT, related_name="stream_events")
    track = models.ForeignKey(Track, on_delete=models.PROTECT, related_name="stream_events")
    streamed_at = models.DateTimeField(auto_now_add=True, db_index=True)
    stream_date = models.DateField(default=timezone.localdate, db_index=True)
    stream_month = models.DateField(db_index=True)

    class Meta:
        ordering = ["-streamed_at"]
        indexes = [
            models.Index(fields=["user", "stream_date"], name="core_stream_user_id_2fcd96_idx"),
            models.Index(fields=["track", "stream_month"], name="core_stream_track_i_c27588_idx"),
        ]

    def save(self, *args, **kwargs):
        if not self.stream_month:
            day = self.stream_date or timezone.localdate()
            self.stream_month = day.replace(day=1)
        super().save(*args, **kwargs)


class Notification(TimeStampedModel):
    class Type(models.TextChoices):
        GENERAL = "general", "General"
        SUBSCRIPTION = "subscription", "Subscription"
        RELEASE = "release", "Release"
        VERIFICATION = "verification", "Verification"
        PAYOUT = "payout", "Payout"
        TICKET = "ticket", "Ticket"
        PAYMENT = "payment", "Payment"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=200)
    message = models.TextField()
    link = models.CharField(max_length=500, blank=True)
    notification_type = models.CharField(max_length=24, choices=Type.choices, default=Type.GENERAL)
    is_read = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["recipient", "is_read", "created_at"], name="core_notifi_recipie_d239b6_idx")]


class Ticket(TimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        ANSWERED = "answered", "Answered"
        CLOSED = "closed", "Closed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="tickets")
    subject = models.CharField(max_length=200)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["status", "updated_at"], name="core_ticket_status_a1db1d_idx")]


class TicketMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(User, on_delete=models.PROTECT, related_name="ticket_messages")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class MonthlyPayout(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    artist = models.ForeignKey(ArtistProfile, on_delete=models.PROTECT, related_name="monthly_payouts")
    month = models.DateField()
    unique_listeners = models.PositiveIntegerField(default=0)
    streams = models.PositiveIntegerField(default=0)
    reward_irr = models.PositiveBigIntegerField(default=0)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    paid_at = models.DateTimeField(null=True, blank=True)
    paid_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settled_payouts",
    )

    class Meta:
        ordering = ["-month", "artist__stage_name"]
        constraints = [models.UniqueConstraint(fields=["artist", "month"], name="unique_artist_monthly_payout")]
        indexes = [models.Index(fields=["month", "status"], name="core_monthl_month_90c6b6_idx")]
