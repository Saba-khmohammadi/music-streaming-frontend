# Sharif Music Streaming — Phase 2

A full-stack university project consisting of the original Next.js 14 interface and a Django 5 / Django REST Framework backend. Phase 2 replaces LocalStorage and IndexedDB domain persistence with a versioned REST API, PostgreSQL, protected media, server-side subscription rules, payments, reports and automated tests.

## Architecture at a glance

- **Frontend:** Next.js App Router, React 18, strict TypeScript, PWA, Vitest and Playwright.
- **Backend:** Django, DRF, custom email-based user, HttpOnly JWT cookies with refresh rotation/blacklisting and CSRF protection.
- **Database:** PostgreSQL in Docker; SQLite is available only as a zero-setup local development fallback.
- **Media:** validated generated filenames; authenticated image/sample delivery; track audio is never exposed under `/media/` and is delivered through protected Range/download endpoints.
- **Payments:** strategy interface with a Zarinpal Sandbox adapter and a deterministic fake gateway restricted to development/tests.
- **API:** `/api/v1/`; OpenAPI at `/api/schema/`, Swagger at `/api/docs/`, Redoc at `/api/redoc/`.

## Environment

For local commands, copy the example and set a real secret:

```bash
cp .env.example .env
```

Docker Compose also starts without a `.env` file by using clearly development-only defaults. Create `.env` before any non-local deployment.

Important variables:

| Variable | Purpose |
|---|---|
| `DJANGO_SECRET_KEY` | Django signing secret; mandatory in production |
| `DATABASE_URL` | PostgreSQL connection when running outside Compose |
| `NEXT_PUBLIC_API_BASE_URL` | Browser-visible API root |
| `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS` | Frontend origins |
| `PAYMENT_GATEWAY` | `zarinpal` by default; `fake` only in DEBUG/tests |
| `PAYMENT_MERCHANT_ID` | Zarinpal Sandbox merchant ID |
| `PAYMENT_CALLBACK_URL` | Backend verification callback |
| `PAYMENT_FRONTEND_RETURN_URL` | Frontend payment-result page |
| `EMAIL_BACKEND` / `EMAIL_HOST` / `EMAIL_PORT` | SMTP delivery for recovery passwords |
| `EMAIL_HOST_USER` / `EMAIL_HOST_PASSWORD` | SMTP account and provider-specific app password |
| `RECOVERY_PASSWORD_DIGITS` | Length of the generated numeric recovery password; default 8 |

## Docker setup

```bash
docker compose up --build
```

Compose waits for PostgreSQL, runs migrations and static collection, then starts:

- Frontend: `http://localhost:3000`
- API: `http://localhost:8000/api/v1/`
- Swagger: `http://localhost:8000/api/docs/`
- Django admin: `http://localhost:8000/admin/`

The supplied local Compose configuration seeds the demo accounts automatically. To seed them manually, run:

```bash
docker compose exec backend python manage.py seed_demo
```

Set `SEED_DEMO=false` before deploying outside a local/demo environment.

Persistent named volumes are used for PostgreSQL, media and static files.

## Local backend setup

Python 3.13 and PostgreSQL are recommended.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export DJANGO_SETTINGS_MODULE=config.settings.development
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

Without `DATABASE_URL`, development uses `backend/db.sqlite3`. Production settings require proper environment configuration and should use PostgreSQL.

## Local frontend setup

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Set in `.env.local`:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
```

## Demo accounts

After `python manage.py seed_demo`, every account below uses development-only password `Password123!`:

| Role/access | Email |
|---|---|
| Base listener | `listener@example.com` |
| Silver listener | `silver@example.com` |
| Gold listener | `gold@example.com` |
| Approved artist | `artist@example.com` |
| Approved mock artist: Arash Band | `arash.artist@example.com` |
| Approved mock artist: Nila Wave | `nila.artist@example.com` |
| Approved mock artist: Sepehr Off | `sepehr.artist@example.com` |
| Pending artist | `pending.artist@example.com` |
| Support | `support@example.com` |
| Single system admin | `admin@example.com` |

Never reuse this password or seed command in production.

Every newly registered artist is created with `pending` verification status. The artist may sign in and view the account status, but Work Management, owned release data, artist analytics, and upload/edit/delete APIs remain unavailable until a support user or administrator approves the account. A data migration also returns any legacy `approved` artist without a recorded reviewer to `pending` status.

## Validation and tests

Backend:

```bash
cd backend
python manage.py check
python manage.py makemigrations --check --dry-run
ruff check .
ruff format --check .
pytest
pytest --cov=core --cov-report=term-missing
```

Scheduled/idempotent logic:

```bash
python manage.py process_subscription_expiry
python manage.py process_scheduled_releases
python manage.py generate_monthly_payouts --month 2026-07
```

Run these commands from cron or another scheduler. Each command is designed to be safe when repeated.

Frontend:

```bash
npm run lint
npm run test
npm run build
```

The Playwright suite includes a deterministic successful-payment flow. Start the documented local E2E override, which enables the fake gateway only under Django development settings and seeds the required accounts:

```bash
docker compose -f docker-compose.yml -f docker-compose.e2e.yml up --build -d
npm run test:e2e
```

Docker:

```bash
docker compose config
docker compose up --build -d
docker compose ps
curl http://localhost:8000/api/v1/health/
```


## Password recovery email

`POST /api/v1/auth/password-reset/` now generates a cryptographically random numeric new password, immediately replaces the account's previous password, invalidates outstanding refresh tokens, and emails the new password to the account address. The endpoint always returns the same success message for known and unknown addresses and is rate-limited.

For actual delivery, configure an SMTP provider in `.env`. On Windows with Gmail, run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\SETUP_GMAIL_WINDOWS.ps1
```

The script writes the SMTP values to the Git-ignored `.env`, recreates the backend and sends a test email. Use a provider-specific App Password rather than the mailbox's normal password. Without SMTP configuration, the default console backend prints the email in backend logs instead of delivering it.

## Payment Sandbox

1. Obtain a Zarinpal Sandbox merchant ID.
2. Keep `PAYMENT_GATEWAY=zarinpal`.
3. Set `PAYMENT_MERCHANT_ID`, callback URL and frontend return URL.
4. The backend reads the current database price, creates a pending transaction, verifies the callback server-side and activates a subscription exactly once.

The fake gateway never silently replaces the production gateway. It is rejected when Django is not in DEBUG/test mode.

## Media notes

Accepted audio: MP3, WAV, FLAC. Accepted images: JPEG, PNG, WebP. Extension, MIME and configured size are validated. Files receive random generated names in organised folders. The HTML audio player uses the protected `/tracks/{id}/stream/` endpoint with HTTP Range support. Silver/Gold downloads use `/tracks/{id}/download/`. For production, place Nginx/object storage in front of authorised internal redirects rather than exposing the media volume.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [ERD](docs/ERD.md)
- [API contract](docs/API_CONTRACT.md)
- [Permissions matrix](docs/PERMISSIONS_MATRIX.md)
- [Frontend/backend mapping](docs/FRONTEND_BACKEND_MAPPING.md)
- [Phase 2 traceability](docs/PHASE2_TRACEABILITY.md)
- [Final report template](docs/FINAL_REPORT_TEMPLATE.md)
- [Compliance report](docs/PHASE2_COMPLIANCE_REPORT.md)


## Local payment simulator

When `PAYMENT_GATEWAY=fake` is enabled for local development, checkout opens an English-language local payment simulator instead of immediately succeeding. The transaction stays `pending` until the tester chooses successful, failed, or cancelled. Payment history is displayed in Settings. For a real sandbox page, configure `PAYMENT_GATEWAY=zarinpal` and a valid merchant ID, then start Compose without `docker-compose.e2e.yml`.

## Original frontend appearance

This edition preserves the uploaded Phase 1 visual design and CSS while connecting its interactions to Django. The stylesheet is unchanged from the supplied frontend, and the original admin dashboard, cards, responsive layout, navigation and player markup are retained. See `docs/ORIGINAL_UI_MERGE.md` for the merge boundary.


## Docker SWC note (v8)

The frontend Docker image uses Debian and pins the matching Linux GNU SWC binary as a direct dependency, so `next build` does not need a late dynamic SWC download.
