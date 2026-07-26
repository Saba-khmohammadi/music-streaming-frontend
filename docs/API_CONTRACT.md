# API Contract

Base URL: `/api/v1/`. JSON uses camelCase. File endpoints use `multipart/form-data`. Collection responses use `{count,next,previous,results}` unless stated otherwise. Errors use the shared `error.status/code/details` envelope.

## Authentication

| Method/path | Request / response | Permission | Main errors |
|---|---|---|---|
| `GET /health/` | service status | Public | — |
| `GET /auth/csrf/` | sets CSRF cookie | Public | — |
| `POST /auth/register/listener/` | displayName, email, password/confirm, birthDate, gender, privacyAccepted → user | Public | 400 duplicate/weak password/privacy |
| `POST /auth/register/artist/` | artistName, biography, credentials, `sampleWorks[]` → pending artist user | Public | 400 duplicate/invalid files |
| `POST /auth/login/` | email/password → user + HttpOnly cookies | Public | 400 invalid credentials |
| `POST /auth/refresh/` | refresh cookie + CSRF → rotated cookies/user | Public with refresh cookie | 403 missing/expired/CSRF |
| `POST /auth/logout/` | blacklist refresh and clear cookies | Authenticated | 401/403 |
| `GET /auth/me/` | current private user DTO | Authenticated | 401 |
| `POST /auth/password-reset/` | email → generates an 8-digit new password, replaces the old password, invalidates refresh tokens and sends the new password by email; response remains neutral | Public; rate-limited | 400 malformed email, 429 rate limit, 5xx SMTP failure |

## Users and artists

| Method/path | Purpose | Permission |
|---|---|---|
| `GET /users/?search=` / `GET /users/{id}/` | public profile discovery | Authenticated |
| `GET/PATCH/DELETE /users/me/` | own account; PATCH supports avatar | Authenticated; avatar plan rule |
| `GET/PATCH /users/me/preferences/` | synchronized preferences | Owner |
| `POST/DELETE /users/{id}/follow/` | follow/unfollow target user | Authenticated actor; no self-follow |
| `GET /artists/?search=` / `GET /artists/{id}/` | public artist discovery | Authenticated |
| `GET/PATCH /artists/me/` | own artist biography/name | Artist owner |
| `POST/DELETE /artists/{id}/follow/` | follow/unfollow artist | Authenticated actor |
| `GET /artists/pending/` | pending verification list and samples | Support/Admin |
| `POST /artists/{id}/approve/` | approve | Support/Admin |
| `POST /artists/{id}/reject/` | `{reason}` required | Support/Admin |

## Home, releases and protected audio

| Method/path | Purpose | Permission/errors |
|---|---|---|
| `GET /home/` | recent play, latest albums, trends, eligible early access, recent playlists | Authenticated; server aggregate |
| `GET /albums/`, `GET /albums/{id}/` | public released albums; search/order | Authenticated |
| `POST /albums/`, `PATCH/DELETE /albums/{id}/` | own album management | Verified owning artist |
| `GET /tracks/`, `GET /tracks/{id}/` | eligible tracks; search/order by release/listener count | Authenticated; early access filtered |
| `POST /tracks/`, `PATCH/DELETE /tracks/{id}/` | audio/cover/metadata management | Verified owning artist |
| `POST /tracks/{id}/play/` | atomically authorize/register one stream event and return a short-lived signed stream URL | Authenticated; 403 unavailable, 429 Base limit |
| `GET /tracks/{id}/stream/?token=...` | protected bytes with HTTP Range; token must match user, track and StreamEvent | Eligible user/owner; 403 missing/invalid/expired token, 206/416 Range |
| `GET /tracks/{id}/download/` | original file as attachment | Silver/Gold and eligible track |

## Playlists and notifications

| Method/path | Purpose | Permission |
|---|---|---|
| `GET/POST /playlists/` | list/create own; plan limit locked transactionally | Owner |
| `GET/PATCH/DELETE /playlists/{id}/` | retrieve/rename/delete own | Owner |
| `POST /playlists/{id}/add_tracks/` | `{trackIds:[...]}` ordered append | Owner |
| `DELETE /playlists/{id}/tracks/{trackId}/` | remove and compact order | Owner |
| `GET /notifications/` | own notifications | Recipient |
| `POST /notifications/{id}/mark_read/` | read one | Recipient |
| `POST /notifications/mark_all_read/` | read all | Recipient |
| `DELETE /notifications/{id}/` | delete own | Recipient |

## Tickets

| Method/path | Purpose | Permission |
|---|---|---|
| `GET /tickets/` | own tickets; all tickets for support/admin | Scoped by role |
| `POST /tickets/` | subject/body; creates initial message | Authenticated |
| `GET /tickets/{id}/` | conversation | Owner or Support/Admin |
| `POST /tickets/{id}/message/` | add user/support message | Owner or Support/Admin; not closed |
| `POST /tickets/{id}/close/` | close ticket | Support/Admin |

## Subscriptions and payments

| Method/path | Purpose | Permission |
|---|---|---|
| `GET /plans/` | live Base/Silver/Gold capabilities/prices | Public |
| `PATCH /plans/pricing/` | integer IRR Silver/Gold monthly prices | Admin |
| `GET /subscriptions/current/` | effective plan/start/end/status | Authenticated |
| `DELETE /subscriptions/current/` | explicit cancellation/return to Base | Owner |
| `POST /payments/checkout/` | `{plan,durationMonths}`; backend calculates amount | Listener only; Base→Silver/Gold, Silver→Gold, Gold denied |
| `GET/POST /payments/callback/` | gateway callback and server verification | Gateway/Public; idempotent |
| `GET /payments/{transactionId}/` | own transaction status | Transaction owner |

## Reports and payouts

| Method/path | Purpose | Permission |
|---|---|---|
| `GET /reports/artist/?month=YYYY-MM` | own totals/per-track/reward/payment status | Artist owner |
| `GET /reports/support/` | pending artist and ticket-status counts | Support/Admin |
| `GET /reports/admin/?month=YYYY-MM` | distribution, revenue, payments, payouts, prices | Admin |
| `GET /payouts/` | monthly audit rows | Admin |
| `POST /payouts/{id}/mark_paid/` | settle once with actor/timestamp | Admin |

OpenAPI is generated from the running code at `/api/schema/`; Swagger and Redoc are the exhaustive machine-readable reference.

### Scheduled subscription lifecycle

`python manage.py process_subscription_expiry` idempotently creates near-expiry and expiry notifications and marks stale paid subscriptions expired.
