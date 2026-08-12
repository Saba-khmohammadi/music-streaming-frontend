from __future__ import annotations

from datetime import date
import mimetypes
import secrets
from pathlib import Path
from html import escape
from urllib.parse import urlencode

from django.conf import settings
from django.core.mail import send_mail
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Case, Count, IntegerField, Prefetch, Q, When
from django.http import FileResponse, Http404, HttpResponse, HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import APIException, NotFound, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from core.recommender.selector import get_best_recommendations
from core.recommender.recommender import get_recommended_tracks
from core.recommender.hybrid import get_hybrid_recommendations
from core.authentication import enforce_csrf

from core.media import ranged_file_response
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
    Subscription,
    SubscriptionPlan,
    Ticket,
    Track,
    User,
    UserFollow,
    UserPreference,
)
from core.payments.services import initiate_checkout, verify_callback
from core.permissions import IsAdminRole, IsSupportOrAdmin, IsVerifiedArtist
from core.serializers import (
    AlbumSerializer,
    ArtistRegistrationSerializer,
    ArtistSerializer,
    CreateTicketSerializer,
    CurrentSubscriptionSerializer,
    ListenerRegistrationSerializer,
    LoginSerializer,
    MonthlyPayoutSerializer,
    NotificationSerializer,
    OwnUserUpdateSerializer,
    PaymentCheckoutSerializer,
    PaymentTransactionSerializer,
    PlaylistSerializer,
    PlaylistTrackMutationSerializer,
    PublicUserSerializer,
    SubscriptionPlanSerializer,
    TicketMessageCreateSerializer,
    TicketSerializer,
    TrackSerializer,
    UserPreferenceSerializer,
    UserSerializer,
)
from core.services.artists import review_artist
from core.services.notifications import create_notification, ensure_artist_verification_notifications
from core.services.playback import register_playback, track_is_available
from core.services.reports import admin_aggregate, artist_aggregate, support_aggregate
from core.services.subscriptions import get_effective_subscription, return_to_base
from core.services.tickets import add_ticket_message, create_ticket


class EmailDeliveryUnavailable(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Recovery email delivery is not configured or is temporarily unavailable."
    default_code = "email_delivery_unavailable"


def _set_auth_cookies(response: Response, refresh: RefreshToken) -> None:
    response.set_cookie(
        settings.JWT_ACCESS_COOKIE,
        str(refresh.access_token),
        httponly=True,
        secure=settings.JWT_COOKIE_SECURE,
        samesite=settings.JWT_COOKIE_SAMESITE,
        max_age=int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds()),
        path="/",
    )
    response.set_cookie(
        settings.JWT_REFRESH_COOKIE,
        str(refresh),
        httponly=True,
        secure=settings.JWT_COOKIE_SECURE,
        samesite=settings.JWT_COOKIE_SAMESITE,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        path="/api/v1/auth/",
    )


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(settings.JWT_ACCESS_COOKIE, path="/")
    response.delete_cookie(settings.JWT_REFRESH_COOKIE, path="/api/v1/auth/")


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def media_asset(request, path: str):
    """Serve authenticated non-audio media while keeping track audio behind protected endpoints."""
    normalized = Path(path).as_posix().lstrip("/")
    if normalized.startswith("tracks/audio/"):
        raise Http404
    root = Path(settings.MEDIA_ROOT).resolve()
    candidate = (root / normalized).resolve()
    if root not in candidate.parents or not candidate.is_file():
        raise Http404
    if normalized.startswith("artists/samples/"):
        sample = ArtistSampleWork.objects.select_related("artist__user").filter(file=normalized).first()
        allowed = bool(
            sample
            and (
                request.user.role in {User.Role.SUPPORT, User.Role.ADMIN}
                or sample.artist.user_id == request.user.id
            )
        )
        if not allowed:
            raise Http404
    elif normalized.startswith("playlists/covers/"):
        if not Playlist.objects.filter(cover=normalized, owner=request.user).exists():
            raise Http404
    elif normalized.startswith("albums/covers/"):
        album = Album.objects.select_related("artist__user").filter(cover=normalized).first()
        is_owner = bool(album and album.artist.user_id == request.user.id)
        is_public = bool(
            album
            and album.publication_state == Album.PublicationState.PUBLISHED
            and album.release_at <= timezone.now()
        )
        if not (is_owner or is_public):
            raise Http404
    elif normalized.startswith("tracks/covers/"):
        track = Track.objects.select_related("artist__user").filter(cover=normalized).first()
        if not track or not track_is_available(track, request.user):
            raise Http404
    content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
    return FileResponse(candidate.open("rb"), content_type=content_type)


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response({"status": "ok", "time": timezone.now()})


@api_view(["GET"])
@permission_classes([AllowAny])
@ensure_csrf_cookie
def csrf(request):
    return Response({"detail": "CSRF cookie set."})


class ListenerRegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ListenerRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        response = Response(UserSerializer(user, context={"request": request}).data, status=status.HTTP_201_CREATED)
        _set_auth_cookies(response, refresh)
        return response


class ArtistRegisterView(APIView):
    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        data = request.data.copy()
        data.setlist("sampleWorks", request.FILES.getlist("sampleWorks"))
        serializer = ArtistRegistrationSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        response = Response(UserSerializer(user, context={"request": request}).data, status=status.HTTP_201_CREATED)
        _set_auth_cookies(response, refresh)
        return response


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        if user.role == User.Role.ARTIST and hasattr(user, "artist_profile"):
            ensure_artist_verification_notifications(user.artist_profile)
        refresh = RefreshToken.for_user(user)
        response = Response(UserSerializer(user, context={"request": request}).data)
        _set_auth_cookies(response, refresh)
        return response


class RefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        enforce_csrf(request)
        raw = request.COOKIES.get(settings.JWT_REFRESH_COOKIE)
        if not raw:
            raise PermissionDenied("Refresh cookie is missing.")
        try:
            old_refresh = RefreshToken(raw)
            user = User.objects.get(pk=old_refresh["user_id"], is_active=True, is_deleted=False)
            old_refresh.blacklist()
            refresh = RefreshToken.for_user(user)
        except (TokenError, User.DoesNotExist) as exc:
            raise PermissionDenied("Refresh session is invalid or expired.") from exc
        response = Response(UserSerializer(user, context={"request": request}).data)
        _set_auth_cookies(response, refresh)
        return response


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        raw = request.COOKIES.get(settings.JWT_REFRESH_COOKIE)
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except TokenError:
                pass
        response = Response(status=status.HTTP_204_NO_CONTENT)
        _clear_auth_cookies(response)
        return response


class PasswordResetRequestView(APIView):
    """Replace the account password with an emailed new numeric password.

    The response is deliberately identical for known and unknown addresses so the
    endpoint does not disclose whether an account exists. A successful request
    invalidates outstanding refresh tokens for the account.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_recovery"

    @transaction.atomic
    def post(self, request):
        email = str(request.data.get("email", "")).lower().strip()
        if not email:
            raise ValidationError({"email": "Email is required."})
        try:
            validate_email(email)
        except DjangoValidationError as exc:
            raise ValidationError({"email": "Enter a valid email address."}) from exc

        if settings.EMAIL_BACKEND == "django.core.mail.backends.console.EmailBackend":
            raise EmailDeliveryUnavailable(
                "Recovery email delivery is not configured. Configure SMTP before using password recovery."
            )

        detail = "If the account exists, a new numeric password has been sent to its email address."
        user = User.objects.select_for_update().filter(email=email, is_active=True, is_deleted=False).first()
        if not user:
            return Response({"detail": detail})

        digit_count = settings.RECOVERY_PASSWORD_DIGITS
        lower_bound = 10 ** (digit_count - 1)
        new_password = str(secrets.randbelow(9 * lower_bound) + lower_bound)

        user.set_password(new_password)
        user.save(update_fields=["password", "updated_at"])

        for outstanding in OutstandingToken.objects.filter(user=user):
            BlacklistedToken.objects.get_or_create(token=outstanding)

        try:
            send_mail(
                subject="Your new Music Streaming password",
                message=(
                    f"Hello {user.display_name or user.username},\n\n"
                    "A password recovery request was submitted for your Music Streaming account.\n"
                    f"Your new password is: {new_password}\n\n"
                    "Your previous password no longer works. Sign in with this new password.\n\n"
                    "If you did not request this change, contact support immediately."
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )
        except Exception as exc:
            raise EmailDeliveryUnavailable() from exc
        return Response({"detail": detail})


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user, context={"request": request}).data)


class UserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = PublicUserSerializer
    permission_classes = [IsAuthenticated]
    search_fields = ["display_name", "username"]
    ordering_fields = ["display_name", "date_joined"]

    def get_queryset(self):
        now = timezone.now()
        effective_subscriptions = Subscription.objects.filter(
            status=Subscription.Status.ACTIVE,
        ).filter(Q(end_at__isnull=True) | Q(end_at__gt=now)).select_related("plan").order_by("-end_at", "-created_at")
        return (
            User.objects.filter(is_active=True, is_deleted=False)
            .select_related("preferences", "artist_profile")
            .prefetch_related(
                "follower_user_links",
                "following_user_links",
                "following_artist_links",
                Prefetch("subscriptions", queryset=effective_subscriptions, to_attr="effective_subscriptions"),
            )
        )

    @action(detail=False, methods=["get", "patch", "delete"], url_path="me", parser_classes=[JSONParser, MultiPartParser, FormParser])
    def me(self, request):
        if request.method == "GET":
            return Response(UserSerializer(request.user, context={"request": request}).data)
        if request.method == "DELETE":
            request.user.soft_delete()
            response = Response(status=status.HTTP_204_NO_CONTENT)
            _clear_auth_cookies(response)
            return response
        serializer = OwnUserUpdateSerializer(request.user, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user, context={"request": request}).data)

    @action(detail=False, methods=["get", "patch"], url_path="me/preferences")
    def preferences(self, request):
        preferences, _ = UserPreference.objects.get_or_create(user=request.user)
        if request.method == "GET":
            return Response(UserPreferenceSerializer(preferences).data)
        serializer = UserPreferenceSerializer(preferences, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=True, methods=["post", "delete"], url_path="follow")
    def follow(self, request, pk=None):
        target = self.get_object()
        if target == request.user:
            raise ValidationError({"detail": "You cannot follow yourself."})
        if request.method == "POST":
            _, created = UserFollow.objects.get_or_create(follower=request.user, followed=target)
            return Response({"following": True}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)
        UserFollow.objects.filter(follower=request.user, followed=target).delete()
        return Response({"following": False})


class ArtistViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = ArtistSerializer
    permission_classes = [IsAuthenticated]
    search_fields = ["stage_name", "biography"]
    ordering_fields = ["stage_name", "created_at"]

    def get_queryset(self):
        month = timezone.localdate().replace(day=1)
        queryset = (
            ArtistProfile.objects.select_related("user", "user__preferences")
            .prefetch_related("sample_works", "follower_links")
            .annotate(
                monthly_listener_count=Count(
                    "tracks__stream_events__user_id",
                    filter=Q(tracks__stream_events__stream_month=month),
                    distinct=True,
                ),
                monthly_stream_count=Count(
                    "tracks__stream_events",
                    filter=Q(tracks__stream_events__stream_month=month),
                ),
            )
        )
        if self.action in {"pending", "approve", "reject"}:
            return queryset
        return queryset.filter(status=ArtistProfile.Status.APPROVED)

    @action(detail=False, methods=["get", "patch"], url_path="me", parser_classes=[JSONParser, MultiPartParser, FormParser])
    def me(self, request):
        if request.user.role != User.Role.ARTIST or not hasattr(request.user, "artist_profile"):
            raise PermissionDenied("An artist account is required.")
        profile = request.user.artist_profile
        if request.method == "GET":
            return Response(self.get_serializer(profile).data)
        serializer = self.get_serializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=["get"], permission_classes=[IsSupportOrAdmin])
    def pending(self, request):
        queryset = self.get_queryset().filter(status=ArtistProfile.Status.PENDING)
        page = self.paginate_queryset(queryset)
        serializer = self.get_serializer(page if page is not None else queryset, many=True)
        return self.get_paginated_response(serializer.data) if page is not None else Response(serializer.data)

    @action(detail=True, methods=["post"], permission_classes=[IsSupportOrAdmin])
    def approve(self, request, pk=None):
        profile = get_object_or_404(ArtistProfile, pk=pk)
        try:
            reviewed = review_artist(artist=profile, reviewer=request.user, approved=True)
        except ValueError as exc:
            raise ValidationError({"detail": str(exc)}) from exc
        return Response(self.get_serializer(reviewed).data)

    @action(detail=True, methods=["post"], permission_classes=[IsSupportOrAdmin])
    def reject(self, request, pk=None):
        profile = get_object_or_404(ArtistProfile, pk=pk)
        try:
            reviewed = review_artist(
                artist=profile,
                reviewer=request.user,
                approved=False,
                reason=str(request.data.get("reason", "")),
            )
        except ValueError as exc:
            raise ValidationError({"reason": str(exc)}) from exc
        return Response(self.get_serializer(reviewed).data)

    @action(
        detail=True,
        methods=["get"],
        permission_classes=[IsSupportOrAdmin],
        url_path=r"samples/(?P<sample_id>[^/.]+)/download",
    )
    def download_sample(self, request, pk=None, sample_id=None):
        profile = get_object_or_404(ArtistProfile, pk=pk)
        sample = get_object_or_404(ArtistSampleWork, pk=sample_id, artist=profile)
        if not sample.file:
            raise NotFound("The sample audio file is not available.")
        filename = sample.display_name or Path(sample.file.name).name or "artist-sample.mp3"
        return FileResponse(
            sample.file.open("rb"),
            as_attachment=True,
            filename=filename,
            content_type=mimetypes.guess_type(filename)[0] or "application/octet-stream",
        )

    @action(detail=True, methods=["post", "delete"], url_path="follow")
    def follow(self, request, pk=None):
        artist = get_object_or_404(ArtistProfile, pk=pk, status=ArtistProfile.Status.APPROVED)
        if request.user.role == User.Role.ARTIST and getattr(request.user, "artist_profile", None) == artist:
            raise ValidationError({"detail": "You cannot follow your own artist profile."})
        if request.method == "POST":
            _, created = ArtistFollow.objects.get_or_create(follower=request.user, artist=artist)
            return Response({"following": True}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)
        ArtistFollow.objects.filter(follower=request.user, artist=artist).delete()
        return Response({"following": False})


class HomeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        now = timezone.now()
        effective = get_effective_subscription(request.user)
        public_filter = Q(publication_state=Track.PublicationState.PUBLISHED, release_at__lte=now)
        early_filter = Q(
            publication_state=Track.PublicationState.PUBLISHED,
            early_access_at__isnull=False,
            early_access_at__lte=now,
            release_at__gt=now,
        )
        allowed = public_filter | (early_filter if effective.plan.can_early_access else Q(pk__isnull=True))
        recent_values = request.user.stream_events.order_by("-streamed_at").values_list("track_id", flat=True)[:50]
        recent_track_ids = list(dict.fromkeys(recent_values))[:12]
        recent_order = Case(
            *[When(pk=track_id, then=position) for position, track_id in enumerate(recent_track_ids)],
            output_field=IntegerField(),
        )
        recent_tracks = (
            Track.objects.filter(id__in=recent_track_ids)
            .select_related("artist", "album")
            .prefetch_related("collaborators")
            .annotate(
                listener_count=Count("stream_events__user_id", distinct=True),
                stream_count=Count("stream_events"),
            )
            .order_by(recent_order)
        )
        latest_albums = Album.objects.filter(
            publication_state=Album.PublicationState.PUBLISHED,
            release_at__lte=now,
        ).select_related("artist")[:12]
        trending = (
            Track.objects.filter(allowed)
            .select_related("artist", "album")
            .prefetch_related("collaborators")
            .annotate(
                listener_count=Count("stream_events__user_id", distinct=True),
                stream_count=Count("stream_events"),
            )
            .order_by("-stream_count", "-release_at")[:12]
        )
        early = Track.objects.none()
        if effective.plan.can_early_access:
            early = (
                Track.objects.filter(early_filter)
                .select_related("artist", "album")
                .prefetch_related("collaborators")
                .annotate(
                    listener_count=Count("stream_events__user_id", distinct=True),
                    stream_count=Count("stream_events"),
                )[:12]
            )

        # Use the unified selector for recommendations
        recommended_tracks = get_best_recommendations(request.user, limit=12)

        return Response(
            {
                "recentlyPlayed": TrackSerializer(recent_tracks, many=True, context={"request": request}).data,
                "latestAlbums": AlbumSerializer(latest_albums, many=True, context={"request": request}).data,
                "trendingTracks": TrackSerializer(trending, many=True, context={"request": request}).data,
                "earlyAccess": TrackSerializer(early, many=True, context={"request": request}).data,
                "recentPlaylists": PlaylistSerializer(
                    request.user.playlists.prefetch_related("playlist_tracks")[:6],
                    many=True,
                    context={"request": request},
                ).data,
                "recommendedTracks": TrackSerializer(
                    recommended_tracks,
                    many=True,
                    context={"request": request}
                ).data,
            }
        )


class AlbumViewSet(viewsets.ModelViewSet):
    serializer_class = AlbumSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    search_fields = ["title", "artist__stage_name", "genre"]
    ordering_fields = ["release_at", "title"]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        queryset = Album.objects.select_related("artist", "artist__user").prefetch_related("tracks")
        if self.action in {"update", "partial_update", "destroy"} or self.request.query_params.get("owned") == "true":
            if self.request.user.role == User.Role.ARTIST and hasattr(self.request.user, "artist_profile"):
                return queryset.filter(artist=self.request.user.artist_profile)
            return queryset.none()
        now = timezone.now()
        return queryset.filter(publication_state=Album.PublicationState.PUBLISHED, release_at__lte=now)

    def get_permissions(self):
        if self.action in {"create", "update", "partial_update", "destroy"} or self.request.query_params.get("owned") == "true":
            return [IsVerifiedArtist()]
        return super().get_permissions()


class TrackViewSet(viewsets.ModelViewSet):
    serializer_class = TrackSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    search_fields = ["title", "artist__stage_name", "album__title", "genre"]
    ordering_fields = ["release_at", "title", "listener_count"]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        queryset = (
            Track.objects.select_related("artist", "artist__user", "album")
            .prefetch_related("collaborators")
            .annotate(
                listener_count=Count("stream_events__user_id", distinct=True),
                stream_count=Count("stream_events"),
            )
        )
        if self.action in {"update", "partial_update", "destroy"} or self.request.query_params.get("owned") == "true":
            if self.request.user.role == User.Role.ARTIST and hasattr(self.request.user, "artist_profile"):
                return queryset.filter(artist=self.request.user.artist_profile)
            return queryset.none()
        now = timezone.now()
        effective = get_effective_subscription(self.request.user)
        available = Q(publication_state=Track.PublicationState.PUBLISHED, release_at__lte=now)
        if effective.plan.can_early_access:
            available |= Q(
                publication_state=Track.PublicationState.PUBLISHED,
                early_access_at__isnull=False,
                early_access_at__lte=now,
                release_at__gt=now,
            )
        if self.request.user.role == User.Role.ARTIST and hasattr(self.request.user, "artist_profile"):
            available |= Q(artist=self.request.user.artist_profile)
        queryset = queryset.filter(available)
        requested_ordering = self.request.query_params.get("ordering")
        if requested_ordering in {"listeners", "-listeners"}:
            queryset = queryset.order_by(requested_ordering.replace("listeners", "listener_count"))
        return queryset

    def get_permissions(self):
        if self.action in {"create", "update", "partial_update", "destroy"} or self.request.query_params.get("owned") == "true":
            return [IsVerifiedArtist()]
        return super().get_permissions()

    def retrieve(self, request, *args, **kwargs):
        track = self.get_object()
        if not track_is_available(track, request.user):
            raise NotFound("Track not found.")
        return Response(self.get_serializer(track).data)

    @action(detail=True, methods=["post"])
    def play(self, request, pk=None):
        track = self.get_object()
        event = register_playback(user=request.user, track=track)
        return Response(
            {
                "eventId": str(event.id),
                "streamUrl": request.build_absolute_uri(f"/api/v1/tracks/{track.id}/stream/"),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["get"])
    def stream(self, request, pk=None):
        track = self.get_object()
        if not track_is_available(track, request.user):
            raise NotFound("Track not found.")
        return ranged_file_response(request, track.audio_file)

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        track = self.get_object()
        effective = get_effective_subscription(request.user)
        if not effective.plan.can_download:
            raise PermissionDenied("Your subscription does not include downloads.")
        if not track_is_available(track, request.user):
            raise NotFound("Track not found.")
        return ranged_file_response(request, track.audio_file, as_attachment=True)


class PlaylistViewSet(viewsets.ModelViewSet):
    serializer_class = PlaylistSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return Playlist.objects.filter(owner=self.request.user).prefetch_related("playlist_tracks")

    @transaction.atomic
    def perform_create(self, serializer):
        locked_user = User.objects.select_for_update().get(pk=self.request.user.pk)
        plan = get_effective_subscription(locked_user).plan
        if plan.playlist_limit is not None and Playlist.objects.filter(owner=locked_user).count() >= plan.playlist_limit:
            raise PermissionDenied("Playlist limit reached for your subscription.")
        serializer.save(owner=locked_user)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def add_tracks(self, request, pk=None):
        playlist = self.get_object()
        serializer = PlaylistTrackMutationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        track_ids = serializer.validated_data["trackIds"]
        tracks = list(Track.objects.filter(id__in=track_ids).select_related("artist"))
        if len(tracks) != len(set(track_ids)):
            raise ValidationError({"trackIds": "One or more tracks do not exist."})
        unavailable = [str(track.id) for track in tracks if not track_is_available(track, request.user)]
        if unavailable:
            raise PermissionDenied("One or more tracks are not available for your account.")
        max_position = playlist.playlist_tracks.order_by("-position").values_list("position", flat=True).first()
        next_position = 0 if max_position is None else max_position + 1
        existing = set(playlist.playlist_tracks.values_list("track_id", flat=True))
        created = []
        track_map = {track.id: track for track in tracks}
        for track_id in track_ids:
            if track_id in existing:
                continue
            created.append(PlaylistTrack(playlist=playlist, track=track_map[track_id], position=next_position))
            next_position += 1
        PlaylistTrack.objects.bulk_create(created)
        playlist.save(update_fields=["updated_at"])
        return Response(self.get_serializer(playlist).data)

    @action(detail=True, methods=["delete"], url_path=r"tracks/(?P<track_id>[^/.]+)")
    @transaction.atomic
    def remove_track(self, request, pk=None, track_id=None):
        playlist = self.get_object()
        deleted, _ = PlaylistTrack.objects.filter(playlist=playlist, track_id=track_id).delete()
        if not deleted:
            raise NotFound("Track is not in this playlist.")
        for index, entry in enumerate(playlist.playlist_tracks.order_by("position")):
            if entry.position != index:
                entry.position = index
                entry.save(update_fields=["position"])
        playlist.save(update_fields=["updated_at"])
        return Response(self.get_serializer(playlist).data)


class NotificationViewSet(mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user)

    @action(detail=True, methods=["post"])
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        notification.is_read = True
        notification.save(update_fields=["is_read", "updated_at"])
        return Response(self.get_serializer(notification).data)

    @action(detail=False, methods=["post"])
    def mark_all_read(self, request):
        updated = self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({"updated": updated})


class TicketViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = Ticket.objects.select_related("owner").prefetch_related("messages__sender")
        if self.request.user.role in {User.Role.SUPPORT, User.Role.ADMIN}:
            return queryset
        return queryset.filter(owner=self.request.user)

    def get_serializer_class(self):
        return CreateTicketSerializer if self.action == "create" else TicketSerializer

    def create(self, request, *args, **kwargs):
        serializer = CreateTicketSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ticket = create_ticket(owner=request.user, **serializer.validated_data)
        return Response(TicketSerializer(ticket, context={"request": request}).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def message(self, request, pk=None):
        ticket = self.get_object()
        serializer = TicketMessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            add_ticket_message(ticket=ticket, sender=request.user, body=serializer.validated_data["body"])
        except ValueError as exc:
            raise ValidationError({"detail": str(exc)}) from exc
        ticket.refresh_from_db()
        return Response(TicketSerializer(ticket, context={"request": request}).data)

    @action(detail=True, methods=["post"], permission_classes=[IsSupportOrAdmin])
    def close(self, request, pk=None):
        ticket = self.get_object()
        ticket.status = Ticket.Status.CLOSED
        ticket.save(update_fields=["status", "updated_at"])
        return Response(TicketSerializer(ticket, context={"request": request}).data)


class SubscriptionPlanViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = SubscriptionPlan.objects.filter(is_active=True)
    serializer_class = SubscriptionPlanSerializer

    def get_permissions(self):
        return [AllowAny()] if self.action in {"list", "retrieve"} else [IsAdminRole()]

    @action(detail=False, methods=["patch"], permission_classes=[IsAdminRole])
    @transaction.atomic
    def pricing(self, request):
        allowed = {SubscriptionPlan.Code.SILVER, SubscriptionPlan.Code.GOLD}
        updated = []
        for code in allowed:
            if code not in request.data:
                continue
            try:
                value = int(request.data[code])
            except (TypeError, ValueError) as exc:
                raise ValidationError({code: "Price must be an integer IRR value."}) from exc
            if value < 0:
                raise ValidationError({code: "Price cannot be negative."})
            plan = SubscriptionPlan.objects.select_for_update().get(code=code)
            plan.monthly_price_irr = value
            plan.save(update_fields=["monthly_price_irr", "updated_at"])
            updated.append(plan)
        return Response(SubscriptionPlanSerializer(updated, many=True).data)


class CurrentSubscriptionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        effective = get_effective_subscription(request.user)
        payload = {
            "plan": effective.plan,
            "startAt": effective.subscription.start_at if effective.subscription else None,
            "endAt": effective.subscription.end_at if effective.subscription else None,
            "status": effective.subscription.status if effective.subscription else "active",
        }
        return Response(CurrentSubscriptionSerializer(payload).data)

    def delete(self, request):
        return_to_base(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PaymentCheckoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PaymentCheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            result = initiate_checkout(
                user=request.user,
                plan_code=serializer.validated_data["plan"],
                duration_months=int(serializer.validated_data["durationMonths"]),
            )
        except (ValueError, RuntimeError) as exc:
            raise ValidationError({"detail": str(exc)}) from exc
        return Response(
            {
                "transaction": PaymentTransactionSerializer(result.transaction).data,
                "redirectUrl": result.redirect_url,
            },
            status=status.HTTP_201_CREATED,
        )


class PaymentHistoryView(generics.ListAPIView):
    serializer_class = PaymentTransactionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return PaymentTransaction.objects.filter(user=self.request.user).select_related("plan")


class FakePaymentCheckoutView(APIView):
    """Local-only checkout simulator that keeps a payment pending until the user chooses an outcome."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        authority = request.query_params.get("authority", "")
        transaction_record = get_object_or_404(
            PaymentTransaction.objects.select_related("plan"),
            gateway_authority=authority,
            gateway="fake",
        )
        callback = settings.PAYMENT_CALLBACK_URL
        successful_url = f"{callback}?{urlencode({'authority': authority, 'status': 'OK'})}"
        failed_url = f"{callback}?{urlencode({'authority': authority, 'status': 'FAILED'})}"
        cancelled_url = f"{callback}?{urlencode({'authority': authority, 'status': 'CANCELLED'})}"
        amount = f"{transaction_record.amount_irr:,}"
        status_label = escape(transaction_record.get_status_display())
        already_finished = transaction_record.status != PaymentTransaction.Status.PENDING
        actions = (
            f'<a class="button success" href="{escape(successful_url)}">Complete successful payment</a>'
            f'<a class="button danger" href="{escape(failed_url)}">Simulate failed payment</a>'
            f'<a class="button secondary" href="{escape(cancelled_url)}">Cancel payment</a>'
            if not already_finished
            else '<p class="notice">This transaction has already been processed.</p>'
        )
        html = f"""<!doctype html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Local Test Payment Gateway</title>
  <style>
    *{{box-sizing:border-box}} body{{margin:0;background:#0f172a;color:#e2e8f0;font-family:Inter,Segoe UI,Arial,sans-serif;min-height:100vh;display:grid;place-items:center;padding:24px}}
    .card{{width:min(520px,100%);background:#111827;border:1px solid #334155;border-radius:20px;padding:28px;box-shadow:0 24px 70px #0008}}
    h1{{margin-top:0;color:#f8fafc}} .row{{display:flex;justify-content:space-between;gap:24px;padding:12px 0;border-bottom:1px solid #263244}}
    .muted{{color:#94a3b8}} .amount{{font-size:30px;font-weight:700;color:#f8fafc;margin:24px 0}}
    .button{{display:block;text-decoration:none;text-align:center;color:white;padding:13px 16px;border-radius:12px;margin-top:10px;font-weight:700}}
    .success{{background:#059669}} .danger{{background:#dc2626}} .secondary{{background:#475569}} .notice{{padding:12px;background:#1e293b;border-radius:10px}}
    .warning{{margin-top:18px;font-size:13px;line-height:1.8;color:#fbbf24}}
  </style>
</head>
<body>
  <main class="card">
    <h1>Local Test Payment Gateway</h1>
    <p class="muted">This is a local payment simulator. No real money will be charged.</p>
    <div class="row"><span>Plan</span><strong>{escape(transaction_record.plan.name)}</strong></div>
    <div class="row"><span>Duration</span><strong>{transaction_record.duration_months} month(s)</strong></div>
    <div class="row"><span>Current status</span><strong>{status_label}</strong></div>
    <div class="amount">{amount} IRR</div>
    {actions}
    <p class="warning">The transaction remains pending until you choose one of the options above.</p>
  </main>
</body>
</html>"""
        return HttpResponse(html)


class PaymentCallbackView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        payload = request.query_params.dict()
        if hasattr(request, "data") and isinstance(request.data, dict):
            payload.update(request.data)
        authority = payload.get("authority") or payload.get("Authority")
        if not authority:
            raise ValidationError({"authority": "Gateway authority is required."})
        try:
            transaction_record = verify_callback(authority=authority, payload=payload)
        except PaymentTransaction.DoesNotExist as exc:
            raise NotFound("Unknown payment transaction.") from exc
        redirect_url = f"{settings.PAYMENT_FRONTEND_RETURN_URL}?transaction={transaction_record.id}&status={transaction_record.status}"
        return HttpResponseRedirect(redirect_url)

    post = get


class PaymentStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, transaction_id):
        transaction_record = get_object_or_404(PaymentTransaction, pk=transaction_id, user=request.user)
        return Response(PaymentTransactionSerializer(transaction_record).data)


class ArtistReportView(APIView):
    permission_classes = [IsVerifiedArtist]

    def get(self, request):
        month = _parse_month(request.query_params.get("month"))
        return Response(artist_aggregate(request.user.artist_profile, month))


class SupportReportView(APIView):
    permission_classes = [IsSupportOrAdmin]

    def get(self, request):
        return Response(support_aggregate())


class AdminReportView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        month = _parse_month(request.query_params.get("month"))
        return Response(admin_aggregate(month))


class PayoutViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = MonthlyPayoutSerializer
    permission_classes = [IsAdminRole]
    ordering_fields = ["month", "status", "artist__stage_name"]
    filterset_fields = ["month", "status"]

    def get_queryset(self):
        return MonthlyPayout.objects.select_related("artist")

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def mark_paid(self, request, pk=None):
        payout = (
            MonthlyPayout.objects.select_for_update()
            .select_related("artist__user")
            .get(pk=pk)
        )
        if payout.status != MonthlyPayout.Status.PAID:
            payout.status = MonthlyPayout.Status.PAID
            payout.paid_at = timezone.now()
            payout.paid_by = request.user
            payout.save(update_fields=["status", "paid_at", "paid_by", "updated_at"])
            create_notification(
                payout.artist.user,
                title="Artist payout settled",
                message=f"Your payout for {payout.month:%Y-%m} was marked paid.",
                notification_type=Notification.Type.PAYOUT,
                link="/artist/manage",
            )
        return Response(self.get_serializer(payout).data)


# ===================== Recommendation endpoints =====================
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def recommend_tracks(request):
    """
    Endpoint for personalized track recommendations based on user listening history.
    """
    user = request.user
    limit = request.GET.get('limit', 12)
    try:
        limit = int(limit)
    except ValueError:
        limit = 12

    tracks = get_best_recommendations(user, limit=limit)
    serializer = TrackSerializer(tracks, many=True, context={'request': request})
    return Response(serializer.data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def hybrid_recommend_tracks(request):
    """
    Hybrid recommendation endpoint combining content similarity, genre, artist, and popularity.
    """
    user = request.user
    limit = request.GET.get('limit', 12)
    try:
        limit = int(limit)
    except ValueError:
        limit = 12
    limit = min(max(limit, 1), 50)

    tracks = get_hybrid_recommendations(user, limit=limit)
    serializer = TrackSerializer(tracks, many=True, context={'request': request})
    return Response(serializer.data)
# =============================================================


def _parse_month(raw: str | None) -> date | None:
    if not raw:
        return None
    try:
        return date.fromisoformat(f"{raw}-01" if len(raw) == 7 else raw).replace(day=1)
    except ValueError as exc:
        raise ValidationError({"month": "Use YYYY-MM or YYYY-MM-DD."}) from exc