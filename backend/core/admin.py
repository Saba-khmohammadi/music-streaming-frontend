from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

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


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    ordering = ("email",)
    list_display = ("email", "display_name", "role", "is_active", "is_deleted")
    fieldsets = UserAdmin.fieldsets + (
        ("Music account", {"fields": ("display_name", "role", "birth_date", "gender", "avatar", "privacy_accepted", "is_deleted")}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ("Music account", {"fields": ("email", "display_name", "role")}),
    )


for model in [
    UserPreference,
    ArtistProfile,
    ArtistSampleWork,
    SubscriptionPlan,
    Subscription,
    PaymentTransaction,
    Album,
    Track,
    TrackCollaborator,
    Playlist,
    PlaylistTrack,
    UserFollow,
    ArtistFollow,
    StreamEvent,
    Notification,
    Ticket,
    TicketMessage,
    MonthlyPayout,
]:
    admin.site.register(model)
