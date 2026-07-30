from __future__ import annotations

import mimetypes

from django.contrib.auth import authenticate, password_validation
from django.db import transaction
from django.db.models import Count
from django.utils import timezone
from rest_framework import serializers

from core.models import (
    Album,
    ArtistFollow,
    ArtistProfile,
    ArtistSampleWork,
    MonthlyPayout,
    Notification,
    PaymentTransaction,
    Playlist,
    PlaylistTrack,
    StreamEvent,
    Subscription,
    SubscriptionPlan,
    Ticket,
    TicketMessage,
    Track,
    TrackCollaborator,
    User,
    UserFollow,
    UserPreference,
)
from core.services.notifications import ensure_artist_verification_notifications
from core.services.releases import notify_release
from core.services.subscriptions import get_effective_subscription
from core.validators import validate_artist_sample, validate_audio, validate_image


def file_url(request, field) -> str:
    if not field:
        return ""
    try:
        url = field.url
    except ValueError:
        return ""
    return request.build_absolute_uri(url) if request else url


class UserPreferenceSerializer(serializers.ModelSerializer):
    notificationLimit = serializers.IntegerField(source="notification_limit", min_value=0, max_value=1000)
    systemSound = serializers.ChoiceField(source="system_sound", choices=UserPreference.Sound.choices)

    class Meta:
        model = UserPreference
        fields = ["notificationLimit", "systemSound", "language"]


class UserSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name")
    birthDate = serializers.DateField(source="birth_date", allow_null=True, required=False)
    avatarUrl = serializers.SerializerMethodField()
    followers = serializers.SerializerMethodField()
    following = serializers.SerializerMethodField()
    followedArtistIds = serializers.SerializerMethodField()
    followedUserIds = serializers.SerializerMethodField()
    dailyStreams = serializers.SerializerMethodField()
    verifiedArtist = serializers.SerializerMethodField()
    artistStatus = serializers.SerializerMethodField()
    artistId = serializers.SerializerMethodField()
    subscription = serializers.SerializerMethodField()
    preferences = UserPreferenceSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "displayName",
            "email",
            "role",
            "subscription",
            "birthDate",
            "gender",
            "avatarUrl",
            "followers",
            "following",
            "followedArtistIds",
            "followedUserIds",
            "dailyStreams",
            "verifiedArtist",
            "artistStatus",
            "artistId",
            "preferences",
        ]
        read_only_fields = [
            "id",
            "username",
            "email",
            "role",
            "subscription",
            "followers",
            "following",
            "followedArtistIds",
            "followedUserIds",
            "dailyStreams",
            "verifiedArtist",
            "artistStatus",
            "artistId",
        ]

    def get_avatarUrl(self, obj):
        return file_url(self.context.get("request"), obj.avatar)

    def get_followers(self, obj):
        return obj.follower_user_links.count()

    def get_following(self, obj):
        return obj.following_user_links.count() + obj.following_artist_links.count()

    def get_followedArtistIds(self, obj):
        request = self.context.get("request")
        if request and request.user == obj:
            return [str(relation.artist_id) for relation in obj.following_artist_links.all()]
        return []

    def get_followedUserIds(self, obj):
        request = self.context.get("request")
        if request and request.user == obj:
            return [str(relation.followed_id) for relation in obj.following_user_links.all()]
        return []

    def get_dailyStreams(self, obj):
        request = self.context.get("request")
        if request and request.user == obj:
            return obj.stream_events.filter(stream_date=timezone.localdate()).count()
        return 0

    def get_verifiedArtist(self, obj):
        return bool(hasattr(obj, "artist_profile") and obj.artist_profile.verified)

    def get_artistStatus(self, obj):
        return obj.artist_profile.status if hasattr(obj, "artist_profile") else None

    def get_artistId(self, obj):
        return str(obj.artist_profile.id) if hasattr(obj, "artist_profile") else None

    def get_subscription(self, obj):
        prefetched = getattr(obj, "effective_subscriptions", None)
        if prefetched is not None:
            return prefetched[0].plan.code if prefetched else SubscriptionPlan.Code.BASE
        return get_effective_subscription(obj).plan.code


class PublicUserSerializer(UserSerializer):
    class Meta(UserSerializer.Meta):
        fields = [
            "id",
            "username",
            "displayName",
            "role",
            "subscription",
            "avatarUrl",
            "followers",
            "following",
            "verifiedArtist",
            "artistId",
        ]


class OwnUserUpdateSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name", required=False)
    birthDate = serializers.DateField(source="birth_date", required=False, allow_null=True)
    avatar = serializers.ImageField(required=False, allow_null=True, validators=[validate_image])

    class Meta:
        model = User
        fields = ["displayName", "birthDate", "gender", "avatar"]

    def validate_avatar(self, value):
        if value is None:
            return value
        effective = get_effective_subscription(self.instance)
        if not effective.plan.can_upload_avatar:
            raise serializers.ValidationError("Your subscription does not allow a custom avatar.")
        return value

    def update(self, instance, validated_data):
        old_avatar = instance.avatar.name if instance.avatar else ""
        storage = instance.avatar.storage if instance.avatar else None
        instance = super().update(instance, validated_data)
        new_avatar = instance.avatar.name if instance.avatar else ""
        if old_avatar and storage and "avatar" in validated_data and old_avatar != new_avatar:
            transaction.on_commit(lambda: storage.delete(old_avatar))
        return instance


class ListenerRegistrationSerializer(serializers.Serializer):
    displayName = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    passwordConfirm = serializers.CharField(write_only=True)
    birthDate = serializers.DateField()
    gender = serializers.CharField(max_length=32)
    privacyAccepted = serializers.BooleanField()

    def validate_email(self, value):
        value = value.lower().strip()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("passwordConfirm"):
            raise serializers.ValidationError({"passwordConfirm": "Passwords do not match."})
        if not attrs["privacyAccepted"]:
            raise serializers.ValidationError({"privacyAccepted": "Privacy policy acceptance is required."})
        password_validation.validate_password(attrs["password"])
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        user = User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            display_name=validated_data["displayName"],
            birth_date=validated_data["birthDate"],
            gender=validated_data["gender"],
            privacy_accepted=validated_data["privacyAccepted"],
            role=User.Role.LISTENER,
        )
        UserPreference.objects.get_or_create(user=user)
        return user


class ArtistRegistrationSerializer(serializers.Serializer):
    artistName = serializers.CharField(max_length=150)
    biography = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    passwordConfirm = serializers.CharField(write_only=True)
    sampleWorks = serializers.ListField(
        child=serializers.FileField(validators=[validate_artist_sample]),
        min_length=1,
        write_only=True,
    )

    def validate_email(self, value):
        value = value.lower().strip()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_artistName(self, value):
        if ArtistProfile.objects.filter(stage_name__iexact=value.strip()).exists():
            raise serializers.ValidationError("This stage name is already in use.")
        return value.strip()

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("passwordConfirm"):
            raise serializers.ValidationError({"passwordConfirm": "Passwords do not match."})
        password_validation.validate_password(attrs["password"])
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        samples = validated_data.pop("sampleWorks")
        user = User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            display_name=validated_data["artistName"],
            privacy_accepted=True,
            role=User.Role.ARTIST,
        )
        UserPreference.objects.get_or_create(user=user)
        profile = ArtistProfile.objects.create(
            user=user,
            stage_name=validated_data["artistName"],
            biography=validated_data.get("biography", ""),
            status=ArtistProfile.Status.PENDING,
            verified_at=None,
        )
        for sample in samples:
            ArtistSampleWork.objects.create(artist=profile, file=sample, display_name=sample.name)
        ensure_artist_verification_notifications(profile)
        user.refresh_from_db()
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = authenticate(email=attrs["email"].lower().strip(), password=attrs["password"])
        if not user or not user.is_active or user.is_deleted:
            raise serializers.ValidationError("Invalid email or password.")
        attrs["user"] = user
        return attrs


class ArtistSampleSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="display_name")
    fileUrl = serializers.SerializerMethodField()
    downloadUrl = serializers.SerializerMethodField()
    mimeType = serializers.SerializerMethodField()
    size = serializers.SerializerMethodField()
    uploadedAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = ArtistSampleWork
        fields = ["id", "name", "fileUrl", "downloadUrl", "mimeType", "size", "uploadedAt"]

    def get_fileUrl(self, obj):
        return file_url(self.context.get("request"), obj.file)

    def get_downloadUrl(self, obj):
        request = self.context.get("request")
        path = f"/api/v1/artists/{obj.artist_id}/samples/{obj.id}/download/"
        return request.build_absolute_uri(path) if request else path

    def get_mimeType(self, obj):
        return (mimetypes.guess_type(obj.file.name)[0] or "application/octet-stream") if obj.file else ""

    def get_size(self, obj):
        try:
            return obj.file.size
        except (ValueError, OSError):
            return 0


class ArtistSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="stage_name")
    email = serializers.EmailField(source="user.email", read_only=True)
    bio = serializers.CharField(source="biography")
    verified = serializers.BooleanField(read_only=True)
    avatarUrl = serializers.SerializerMethodField()
    followers = serializers.SerializerMethodField()
    monthlyListeners = serializers.SerializerMethodField()
    monthlyStreams = serializers.SerializerMethodField()
    sampleWorks = serializers.SerializerMethodField()
    sampleWorkFiles = serializers.SerializerMethodField()
    rejectionReason = serializers.CharField(source="rejection_reason", read_only=True)
    submittedAt = serializers.DateTimeField(source="created_at", read_only=True)
    sampleCount = serializers.SerializerMethodField()

    class Meta:
        model = ArtistProfile
        fields = [
            "id",
            "name",
            "email",
            "bio",
            "verified",
            "status",
            "avatarUrl",
            "followers",
            "monthlyListeners",
            "monthlyStreams",
            "sampleWorks",
            "sampleWorkFiles",
            "sampleCount",
            "submittedAt",
            "rejectionReason",
        ]
        read_only_fields = ["status"]

    def validate_name(self, value):
        value = value.strip()
        queryset = ArtistProfile.objects.filter(stage_name__iexact=value)
        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError("This stage name is already in use.")
        return value

    def get_avatarUrl(self, obj):
        return file_url(self.context.get("request"), obj.user.avatar)

    def get_followers(self, obj):
        return obj.follower_links.count()

    def _can_view_analytics(self, obj) -> bool:
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        if request.user.role == User.Role.ARTIST and getattr(request.user, "artist_profile", None) == obj:
            return True
        return get_effective_subscription(request.user).plan.can_analytics

    def get_monthlyListeners(self, obj):
        if not self._can_view_analytics(obj):
            return 0
        annotated = getattr(obj, "monthly_listener_count", None)
        if annotated is not None:
            return annotated
        month = timezone.localdate().replace(day=1)
        return StreamEvent.objects.filter(track__artist=obj, stream_month=month).values("user_id").distinct().count()

    def get_monthlyStreams(self, obj):
        if not self._can_view_analytics(obj):
            return 0
        annotated = getattr(obj, "monthly_stream_count", None)
        if annotated is not None:
            return annotated
        month = timezone.localdate().replace(day=1)
        return StreamEvent.objects.filter(track__artist=obj, stream_month=month).count()

    def _can_view_samples(self, obj) -> bool:
        request = self.context.get("request")
        return bool(
            request
            and request.user.is_authenticated
            and (
                request.user.role in {User.Role.SUPPORT, User.Role.ADMIN}
                or obj.user_id == request.user.id
            )
        )

    def get_sampleCount(self, obj):
        return obj.sample_works.count()

    def get_sampleWorks(self, obj):
        if self._can_view_samples(obj):
            return [sample.display_name for sample in obj.sample_works.all()]
        return []

    def get_sampleWorkFiles(self, obj):
        if not self._can_view_samples(obj):
            return []
        return ArtistSampleSerializer(
            obj.sample_works.all(),
            many=True,
            context=self.context,
        ).data


class AlbumSerializer(serializers.ModelSerializer):
    artistId = serializers.UUIDField(source="artist_id", read_only=True)
    artistName = serializers.CharField(source="artist.stage_name", read_only=True)
    coverUrl = serializers.SerializerMethodField()
    releaseDate = serializers.DateTimeField(source="release_at")
    releaseDateTime = serializers.DateTimeField(source="release_at", read_only=True)
    isEarlyAccess = serializers.SerializerMethodField()
    genre = serializers.CharField(required=False, allow_blank=True)
    trackIds = serializers.SerializerMethodField()
    type = serializers.ChoiceField(source="release_type", choices=Album.ReleaseType.choices)
    publicationState = serializers.ChoiceField(
        source="publication_state",
        choices=Album.PublicationState.choices,
        required=False,
    )

    class Meta:
        model = Album
        fields = [
            "id",
            "title",
            "artistId",
            "artistName",
            "cover",
            "coverUrl",
            "releaseDate",
            "releaseDateTime",
            "isEarlyAccess",
            "genre",
            "trackIds",
            "type",
            "publicationState",
        ]
        extra_kwargs = {"cover": {"write_only": True, "required": False, "allow_null": True}}

    def get_coverUrl(self, obj):
        return file_url(self.context.get("request"), obj.cover)

    def get_isEarlyAccess(self, obj):
        now = timezone.now()
        return obj.publication_state == Album.PublicationState.PUBLISHED and obj.release_at > now

    def get_trackIds(self, obj):
        return [str(track.id) for track in obj.tracks.all()]

    def create(self, validated_data):
        request = self.context["request"]
        old_state = None
        instance = Album.objects.create(artist=request.user.artist_profile, **validated_data)
        if old_state != Album.PublicationState.PUBLISHED and instance.publication_state == Album.PublicationState.PUBLISHED:
            for track in instance.tracks.all():
                notify_release(track)
        return instance

    def update(self, instance, validated_data):
        old_cover = instance.cover.name if instance.cover else ""
        storage = instance.cover.storage if instance.cover else None
        old_state = instance.publication_state
        instance = super().update(instance, validated_data)
        new_cover = instance.cover.name if instance.cover else ""
        if old_cover and storage and "cover" in validated_data and old_cover != new_cover:
            transaction.on_commit(lambda: storage.delete(old_cover))
        if old_state != Album.PublicationState.PUBLISHED and instance.publication_state == Album.PublicationState.PUBLISHED:
            for track in instance.tracks.all():
                notify_release(track)
        return instance


class TrackSerializer(serializers.ModelSerializer):
    artistId = serializers.UUIDField(source="artist_id", read_only=True)
    artistName = serializers.CharField(source="artist.stage_name", read_only=True)
    albumTitle = serializers.CharField(source="album.title", read_only=True, allow_null=True)
    albumId = serializers.PrimaryKeyRelatedField(
        source="album",
        queryset=Album.objects.all(),
        required=False,
        allow_null=True,
    )
    coverUrl = serializers.SerializerMethodField()
    duration = serializers.IntegerField(source="duration_seconds", min_value=0)
    releaseDate = serializers.DateTimeField(source="release_at")
    releaseDateTime = serializers.DateTimeField(source="release_at", read_only=True)
    isEarlyAccess = serializers.SerializerMethodField()
    earlyAccessStartedAt = serializers.DateTimeField(source="early_access_at", allow_null=True, required=False)
    listeners = serializers.SerializerMethodField()
    streams = serializers.SerializerMethodField()
    collaborators = serializers.ListField(child=serializers.UUIDField(), write_only=True, required=False)
    collaboratorNames = serializers.SerializerMethodField()
    audioUrl = serializers.SerializerMethodField()
    audio = serializers.FileField(source="audio_file", write_only=True, validators=[validate_audio])
    cover = serializers.ImageField(write_only=True, required=False, allow_null=True, validators=[validate_image])
    publicationState = serializers.ChoiceField(
        source="publication_state",
        choices=Track.PublicationState.choices,
        required=False,
    )

    class Meta:
        model = Track
        fields = [
            "id",
            "title",
            "artistId",
            "artistName",
            "albumId",
            "albumTitle",
            "cover",
            "coverUrl",
            "duration",
            "releaseDate",
            "releaseDateTime",
            "isEarlyAccess",
            "earlyAccessStartedAt",
            "listeners",
            "streams",
            "lyrics",
            "genre",
            "collaborators",
            "collaboratorNames",
            "audio",
            "audioUrl",
            "publicationState",
        ]

    def _can_view_analytics(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        return (
            request.user.role == User.Role.ARTIST
            and getattr(request.user, "artist_profile", None) == obj.artist
        ) or get_effective_subscription(request.user).plan.can_analytics

    def get_coverUrl(self, obj):
        return file_url(self.context.get("request"), obj.cover or (obj.album.cover if obj.album else None))

    def get_isEarlyAccess(self, obj):
        now = timezone.now()
        return bool(obj.early_access_at and obj.early_access_at <= now < obj.release_at)

    def get_listeners(self, obj):
        if not self._can_view_analytics(obj):
            return 0
        annotated = getattr(obj, "listener_count", None)
        return annotated if annotated is not None else obj.stream_events.values("user_id").distinct().count()

    def get_streams(self, obj):
        if not self._can_view_analytics(obj):
            return 0
        annotated = getattr(obj, "stream_count", None)
        return annotated if annotated is not None else obj.stream_events.count()

    def get_collaboratorNames(self, obj):
        return [artist.stage_name for artist in obj.collaborators.all()]

    def get_audioUrl(self, obj):
        request = self.context.get("request")
        if not request:
            return f"/api/v1/tracks/{obj.id}/stream/"
        return request.build_absolute_uri(f"/api/v1/tracks/{obj.id}/stream/")

    def validate_albumId(self, album):
        request = self.context["request"]
        if album and album.artist != request.user.artist_profile:
            raise serializers.ValidationError("You can attach a track only to your own album.")
        return album

    def validate(self, attrs):
        attrs = super().validate(attrs)
        release_at = attrs.get("release_at", getattr(self.instance, "release_at", None))
        early_access_at = attrs.get("early_access_at", getattr(self.instance, "early_access_at", None))
        if early_access_at and release_at and early_access_at >= release_at:
            raise serializers.ValidationError(
                {"earlyAccessStartedAt": "Early access must begin before the public release time."}
            )
        return attrs

    def _set_collaborators(self, instance, collaborator_ids):
        if collaborator_ids is None:
            return
        profiles = list(ArtistProfile.objects.filter(id__in=collaborator_ids, status=ArtistProfile.Status.APPROVED))
        if len(profiles) != len(set(collaborator_ids)):
            raise serializers.ValidationError({"collaborators": "Every collaborator must be an approved artist."})
        TrackCollaborator.objects.filter(track=instance).delete()
        TrackCollaborator.objects.bulk_create(
            [TrackCollaborator(track=instance, artist=profile, position=index) for index, profile in enumerate(profiles)]
        )

    @transaction.atomic
    def create(self, validated_data):
        collaborator_ids = validated_data.pop("collaborators", [])
        request = self.context["request"]
        instance = Track.objects.create(artist=request.user.artist_profile, **validated_data)
        self._set_collaborators(instance, collaborator_ids)
        if instance.publication_state == Track.PublicationState.PUBLISHED:
            notify_release(instance)
        return instance

    @transaction.atomic
    def update(self, instance, validated_data):
        collaborator_ids = validated_data.pop("collaborators", None)
        old_audio = instance.audio_file.name if instance.audio_file else ""
        old_audio_storage = instance.audio_file.storage if instance.audio_file else None
        old_cover = instance.cover.name if instance.cover else ""
        old_cover_storage = instance.cover.storage if instance.cover else None
        instance = super().update(instance, validated_data)
        self._set_collaborators(instance, collaborator_ids)
        new_audio = instance.audio_file.name if instance.audio_file else ""
        new_cover = instance.cover.name if instance.cover else ""
        if old_audio and old_audio_storage and "audio_file" in validated_data and old_audio != new_audio:
            transaction.on_commit(lambda: old_audio_storage.delete(old_audio))
        if old_cover and old_cover_storage and "cover" in validated_data and old_cover != new_cover:
            transaction.on_commit(lambda: old_cover_storage.delete(old_cover))
        if instance.publication_state == Track.PublicationState.PUBLISHED:
            notify_release(instance)
        return instance


class PlaylistSerializer(serializers.ModelSerializer):
    ownerId = serializers.UUIDField(source="owner_id", read_only=True)
    coverUrl = serializers.SerializerMethodField()
    trackIds = serializers.SerializerMethodField()
    updatedAt = serializers.DateTimeField(source="updated_at", read_only=True)

    class Meta:
        model = Playlist
        fields = ["id", "ownerId", "title", "cover", "coverUrl", "trackIds", "updatedAt"]
        extra_kwargs = {"cover": {"write_only": True, "required": False, "allow_null": True}}

    def get_coverUrl(self, obj):
        return file_url(self.context.get("request"), obj.cover)

    def get_trackIds(self, obj):
        return [str(entry.track_id) for entry in obj.playlist_tracks.all()]

    def update(self, instance, validated_data):
        old_cover = instance.cover.name if instance.cover else ""
        storage = instance.cover.storage if instance.cover else None
        instance = super().update(instance, validated_data)
        if old_cover and "cover" in validated_data and old_cover != (instance.cover.name if instance.cover else ""):
            transaction.on_commit(lambda: storage.delete(old_cover))
        return instance


class PlaylistTrackMutationSerializer(serializers.Serializer):
    trackIds = serializers.ListField(child=serializers.UUIDField(), min_length=1)


class NotificationSerializer(serializers.ModelSerializer):
    userId = serializers.UUIDField(source="recipient_id", read_only=True)
    isRead = serializers.BooleanField(source="is_read", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    type = serializers.CharField(source="notification_type", read_only=True)

    class Meta:
        model = Notification
        fields = ["id", "userId", "title", "message", "link", "type", "isRead", "createdAt"]


class TicketMessageSerializer(serializers.ModelSerializer):
    from_ = serializers.SerializerMethodField(source="*")
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = TicketMessage
        fields = ["id", "from_", "body", "createdAt"]

    def get_from_(self, obj):
        return "support" if obj.sender.role in {User.Role.SUPPORT, User.Role.ADMIN} else "user"

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["from"] = data.pop("from_")
        return data


class TicketSerializer(serializers.ModelSerializer):
    userId = serializers.UUIDField(source="owner_id", read_only=True)
    userName = serializers.CharField(source="owner.display_name", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    messages = TicketMessageSerializer(many=True, read_only=True)

    class Meta:
        model = Ticket
        fields = ["id", "userId", "userName", "subject", "status", "createdAt", "messages"]
        read_only_fields = ["status"]


class CreateTicketSerializer(serializers.Serializer):
    subject = serializers.CharField(max_length=200)
    body = serializers.CharField()


class TicketMessageCreateSerializer(serializers.Serializer):
    body = serializers.CharField()


class SubscriptionPlanSerializer(serializers.ModelSerializer):
    monthlyPrice = serializers.IntegerField(source="monthly_price_irr")
    dailyStreamLimit = serializers.IntegerField(source="daily_stream_limit", allow_null=True)
    playlistLimit = serializers.IntegerField(source="playlist_limit", allow_null=True)
    canUploadAvatar = serializers.BooleanField(source="can_upload_avatar")
    canDownload = serializers.BooleanField(source="can_download")
    canEarlyAccess = serializers.BooleanField(source="can_early_access")
    canAnalytics = serializers.BooleanField(source="can_analytics")

    class Meta:
        model = SubscriptionPlan
        fields = [
            "code",
            "name",
            "monthlyPrice",
            "dailyStreamLimit",
            "playlistLimit",
            "canUploadAvatar",
            "canDownload",
            "canEarlyAccess",
            "canAnalytics",
        ]
        read_only_fields = [
            "code",
            "name",
            "dailyStreamLimit",
            "playlistLimit",
            "canUploadAvatar",
            "canDownload",
            "canEarlyAccess",
            "canAnalytics",
        ]


class CurrentSubscriptionSerializer(serializers.Serializer):
    plan = SubscriptionPlanSerializer()
    startAt = serializers.DateTimeField(allow_null=True)
    endAt = serializers.DateTimeField(allow_null=True)
    status = serializers.CharField()


class PaymentCheckoutSerializer(serializers.Serializer):
    plan = serializers.ChoiceField(choices=[SubscriptionPlan.Code.SILVER, SubscriptionPlan.Code.GOLD])
    durationMonths = serializers.ChoiceField(choices=[1, 3, 6, 12])


class PaymentTransactionSerializer(serializers.ModelSerializer):
    plan = serializers.CharField(source="plan_id", read_only=True)
    durationMonths = serializers.IntegerField(source="duration_months", read_only=True)
    amount = serializers.IntegerField(source="amount_irr", read_only=True)
    authority = serializers.CharField(source="gateway_authority", read_only=True)
    referenceId = serializers.CharField(source="reference_id", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = PaymentTransaction
        fields = [
            "id",
            "plan",
            "durationMonths",
            "amount",
            "gateway",
            "authority",
            "referenceId",
            "status",
            "createdAt",
        ]


class MonthlyPayoutSerializer(serializers.ModelSerializer):
    artistId = serializers.UUIDField(source="artist_id", read_only=True)
    artistName = serializers.CharField(source="artist.stage_name", read_only=True)
    uniqueListeners = serializers.IntegerField(source="unique_listeners", read_only=True)
    reward = serializers.IntegerField(source="reward_irr", read_only=True)

    class Meta:
        model = MonthlyPayout
        fields = ["id", "artistId", "artistName", "month", "uniqueListeners", "streams", "reward", "status"]
