# Architecture

## Boundaries

```text
Next.js UI
  └─ src/lib/api/* (single DTO/API boundary)
       └─ /api/v1/*
            ├─ DRF serializers/views/permissions
            ├─ explicit services (payments, subscriptions, playback, reports, notifications)
            └─ Django ORM → PostgreSQL
```

The frontend contains presentation state only. Domain records, counters, prices, permissions and media metadata are authoritative in Django. LocalStorage is limited to volume, repeat, shuffle and the optional local queue.

## Backend application

A single cohesive `core` app is intentionally used for this course-sized bounded context. Splitting every model into a separate Django app would add ceremony without independent deployment or ownership boundaries. The code is separated internally:

- `models.py`: schema, constraints and immutable domain relationships.
- `serializers.py`: API validation and DTO mapping to the existing camelCase frontend types.
- `views.py`: thin HTTP orchestration and method exposure.
- `permissions.py`: reusable role gates.
- `services/`: explicit business transactions for subscriptions, playback, verification, tickets, notifications and reports.
- `payments/`: Strategy interface plus Zarinpal and fake adapters.
- `validators.py`: shared upload path and file validation.
- `management/commands/`: deterministic seeding and idempotent periodic work.

## Authentication decision

Short-lived JWT access and refresh tokens are stored in HttpOnly cookies. Refresh tokens rotate and are blacklisted on refresh/logout. Unsafe cookie-authenticated requests must pass Django CSRF validation. The browser API client sends credentials, fetches a CSRF cookie, performs one safe refresh retry on 401 and never exposes tokens to JavaScript. Bearer tokens remain supported for documented non-browser clients.

## API and errors

The API is versioned under `/api/v1/`. Python remains snake_case; serializers expose a consistent camelCase contract matching TypeScript. A central exception handler returns:

```json
{
  "error": {
    "status": 400,
    "code": "validation_error",
    "details": {"field": ["message"]}
  }
}
```

Growing collections are paginated. Search/order fields are allow-listed. Immutable event/financial rows do not receive meaningless public CRUD endpoints.

## Transaction boundaries

- Playback locks the user row before checking/incrementing the Base daily limit.
- Playlist creation locks the owner before checking the plan limit.
- Payment verification locks the transaction and uses `activation_applied_at` for idempotency.
- Subscription extension starts from the later of now and the current plan end.
- Artist review, ticket messages, pricing and payout settlement are atomic.

## Media security

Random generated names prevent user-controlled paths. `/media/tracks/audio/*` always returns 404; audio is available only through protected Range/download actions. Artist samples are visible only to their owner or support/admin. Other authenticated images are served through the development media view. Production should use authenticated Nginx `X-Accel-Redirect` or signed object-storage URLs.

## Reporting

All counts and sums use ORM aggregation (`Count`, `Sum`, `distinct`, `annotate`, `select_related`, `prefetch_related`). The frontend receives display-ready totals rather than raw event/user/transaction tables. The payout formula is centralised in `core.services.reports.calculate_reward`.

## Scheduled logic

Celery/Redis is deliberately avoided because the project does not require high-frequency distributed jobs. Tested idempotent management commands are easier to deploy with cron/systemd/Kubernetes CronJobs:

- `process_subscription_expiry`
- `process_scheduled_releases`
- `generate_monthly_payouts --month YYYY-MM`

## Maintainability

Business rules occur once in backend services or plan rows. Views remain thin, method lists are explicit, ownership comes from the authenticated user rather than client input, and frontend components consume typed API modules instead of ad hoc fetch calls. PostgreSQL constraints protect uniqueness and impossible relationships even under concurrent requests.

## Password recovery

Recovery is an explicit backend operation rather than a frontend token flow. The backend validates the address, locks the user row, generates an 8-digit password with Python's `secrets` module, hashes it through `set_password`, invalidates outstanding refresh tokens and sends the new password through Django's configured SMTP backend. The password update and token invalidation run inside a database transaction, so an email-delivery exception rolls the database changes back. Responses remain identical for existing and missing accounts, and a scoped DRF throttle limits abuse.


## Playback authorization hardening

The player first calls the transactional playback service. That service enforces availability and the Base daily limit, stores a `StreamEvent`, and issues a Django-signed, time-limited token bound to the user, track and event. The Range endpoint accepts audio requests only with this token. This prevents clients from bypassing stream registration by directly guessing a media URL while still allowing multiple HTTP Range requests for one authorized playback.
