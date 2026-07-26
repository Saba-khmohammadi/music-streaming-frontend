from .base import *  # noqa: F403,F401

DEBUG = False
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"

from django.core.exceptions import ImproperlyConfigured

if SECRET_KEY == "unsafe-development-secret-change-me":
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set in production.")
