from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import recommend_tracks

from core.views import (
    AdminReportView,
    AlbumViewSet,
    ArtistRegisterView,
    ArtistReportView,
    ArtistViewSet,
    CurrentSubscriptionView,
    CurrentUserView,
    HomeView,
    ListenerRegisterView,
    LoginView,
    LogoutView,
    NotificationViewSet,
    PasswordResetRequestView,
    FakePaymentCheckoutView,
    PaymentCallbackView,
    PaymentCheckoutView,
    PaymentHistoryView,
    PaymentStatusView,
    PayoutViewSet,
    PlaylistViewSet,
    RefreshView,
    SubscriptionPlanViewSet,
    SupportReportView,
    TicketViewSet,
    TrackViewSet,
    UserViewSet,
    csrf,
    health,
)

router = DefaultRouter()
router.register("users", UserViewSet, basename="users")
router.register("artists", ArtistViewSet, basename="artists")
router.register("albums", AlbumViewSet, basename="albums")
router.register("tracks", TrackViewSet, basename="tracks")
router.register("playlists", PlaylistViewSet, basename="playlists")
router.register("notifications", NotificationViewSet, basename="notifications")
router.register("tickets", TicketViewSet, basename="tickets")
router.register("plans", SubscriptionPlanViewSet, basename="plans")
router.register("payouts", PayoutViewSet, basename="payouts")

urlpatterns = [
    path("health/", health, name="health"),
    path("auth/csrf/", csrf, name="csrf"),
    path("auth/register/listener/", ListenerRegisterView.as_view(), name="register-listener"),
    path("auth/register/artist/", ArtistRegisterView.as_view(), name="register-artist"),
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/refresh/", RefreshView.as_view(), name="refresh"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/me/", CurrentUserView.as_view(), name="current-user"),
    path("auth/password-reset/", PasswordResetRequestView.as_view(), name="password-reset-request"),
    path("home/", HomeView.as_view(), name="home"),
    path("subscriptions/current/", CurrentSubscriptionView.as_view(), name="current-subscription"),
    path("payments/checkout/", PaymentCheckoutView.as_view(), name="payment-checkout"),
    path("payments/fake/checkout/", FakePaymentCheckoutView.as_view(), name="payment-fake-checkout"),
    path("payments/", PaymentHistoryView.as_view(), name="payment-history"),
    path("payments/callback/", PaymentCallbackView.as_view(), name="payment-callback"),
    path("payments/<uuid:transaction_id>/", PaymentStatusView.as_view(), name="payment-status"),
    path("reports/artist/", ArtistReportView.as_view(), name="artist-report"),
    path("reports/support/", SupportReportView.as_view(), name="support-report"),
    path("reports/admin/", AdminReportView.as_view(), name="admin-report"),
    path("", include(router.urls)),
    path('api/v1/recommend/', recommend_tracks, name='recommend-tracks'),

]
