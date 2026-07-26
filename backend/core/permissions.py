from rest_framework.permissions import BasePermission

from core.models import ArtistProfile, User


class IsSupportOrAdmin(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user.is_authenticated and request.user.role in {User.Role.SUPPORT, User.Role.ADMIN})


class IsAdminRole(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user.is_authenticated and request.user.role == User.Role.ADMIN)


class IsVerifiedArtist(BasePermission):
    message = "Only verified artists may manage releases."

    def has_permission(self, request, view):
        return bool(
            request.user.is_authenticated
            and request.user.role == User.Role.ARTIST
            and hasattr(request.user, "artist_profile")
            and request.user.artist_profile.status == ArtistProfile.Status.APPROVED
        )


class IsOwnerOrStaff(BasePermission):
    def has_object_permission(self, request, view, obj):
        owner = getattr(obj, "owner", None) or getattr(obj, "user", None)
        return bool(owner == request.user or request.user.role in {User.Role.SUPPORT, User.Role.ADMIN})
