# Phase 2 Traceability Matrix

Evidence maps Sections 3.1–3.9 and checklist 6.2 to actual code. `IMPLEMENTED / UNVERIFIED` means code and tests exist but this execution environment could not install/run the required toolchain; final command evidence is in the compliance report.

| ID | Requirement | Model/service evidence | Endpoint evidence | Frontend evidence | Test evidence | Status |
|---|---|---|---|---|---|---|
| 3.1-MODELS | Minimum sufficient models | `backend/core/models.py`, migration `0001_initial.py`, `docs/ERD.md` | — | typed DTOs | model/service/API tests | IMPLEMENTED / UNVERIFIED |
| 3.1-CRUD | Necessary, non-excessive CRUD | serializers + explicit `http_method_names`/mixins | users, artists, albums, tracks, playlists, tickets, notifications, plans, payouts | all domain pages | unsupported-method/ownership tests | IMPLEMENTED / UNVERIFIED |
| 3.1-REST | REST, validation, pagination, predictable errors | `exceptions.py`, pagination/filter config | `/api/v1/*`, OpenAPI | `src/lib/api/client.ts` | 400 envelope, 405, pagination/search | IMPLEMENTED / UNVERIFIED |
| 3.2-PLANS | Base/Silver/Gold capabilities | `SubscriptionPlan`, `services/subscriptions.py` | plans/current subscription | settings/player/playlists/profile | limits/access/expiry tests | IMPLEMENTED / UNVERIFIED |
| 3.2-PRICE | Dynamic DB pricing | plan rows + locked admin update | `PATCH /plans/pricing/` | admin dashboard/settings | admin/support/amount tests | IMPLEMENTED / UNVERIFIED |
| 3.2-DURATION | 1/3/6/12 months and extension | `PaymentTransaction`, `Subscription`, `activate_paid_subscription` | checkout/callback | settings checkout | duration/extension/idempotency | IMPLEMENTED / UNVERIFIED |
| 3.3-ROLE | Role access | `permissions.py`, scoped querysets | verification/support/reports/pricing/payout | guarded pages/actions | listener/support/artist/admin tests | IMPLEMENTED / UNVERIFIED |
| 3.3-PLAN | Subscription access | effective plan + playback/avatar/download rules | play/stream/download/playlist/profile | controls + server errors | Base/Silver/Gold tests | IMPLEMENTED / UNVERIFIED |
| 3.3-OBJECT | Ownership/read-write protection | authenticated ownership and querysets | own profile/playlists/tickets/releases | target IDs only | cross-user/cross-artist tests | IMPLEMENTED / UNVERIFIED |
| 3.4-IMAGE | Image upload | generated paths, validators, cleanup | user/album/track/playlist multipart | profile/artist manage | valid/invalid image/avatar tests | IMPLEMENTED / UNVERIFIED |
| 3.4-AUDIO | Audio upload/delivery/download | validators + `ranged_file_response` | track CRUD/stream/download | upload/player/download | MIME/ext/range/direct-path tests | IMPLEMENTED / UNVERIFIED |
| 3.5-PREF | Cross-device preferences | `UserPreference` | `/users/me/preferences/` | settings/AuthContext | persistence session test | IMPLEMENTED / UNVERIFIED |
| 3.6-PAY | Gateway abstraction and real adapter | `payments/gateways.py` Zarinpal + fake test strategy | checkout/callback/status | settings/result message | mocked/fake service/API tests | PARTIAL: real credential verification pending |
| 3.6-STATE | Pending/success/failed/idempotency | `PaymentTransaction`, verification service | payment endpoints | status/return handling | payment lifecycle tests | IMPLEMENTED / UNVERIFIED |
| 3.7-ARTIST | Artist reports | `artist_aggregate`, payout formula | `/reports/artist/` | artist manage | aggregate/reward tests | IMPLEMENTED / UNVERIFIED |
| 3.7-SUPPORT | Support reports | `support_aggregate` | `/reports/support/` | dashboard | ticket/status tests | IMPLEMENTED / UNVERIFIED |
| 3.7-ADMIN | Admin reports/payouts | `admin_aggregate`, `generate_monthly_payouts` | admin report/payout endpoints | dashboard | revenue/distribution/idempotency/settlement | IMPLEMENTED / UNVERIFIED |
| 3.8-INTEGRATION | Full API integration | API DTO contract | all groups | centralized modules; all listed pages refactored | backend integration + Playwright specs | IMPLEMENTED / UNVERIFIED |
| 3.8-CLEAN | Naming/docs/testability | service boundary, camelCase serializers, type hints | schema/docs | no mock fallback | lint/tests planned | IMPLEMENTED / UNVERIFIED |
| 3.9-DOCKER | Frontend/backend/Postgres Docker | both Dockerfiles, entrypoint, compose/volumes/health | health endpoint | public browser API URL | compose/smoke commands | IMPLEMENTED / UNVERIFIED (Docker unavailable here) |
| 4-REPORT | Required final report structure | `docs/FINAL_REPORT_TEMPLATE.md` | — | — | manual group completion | TEMPLATE COMPLETE |
| 6.2-TESTS | At least 15 backend tests | 66 test functions in four files | representative endpoints | E2E file | collection/run blocked by missing packages | IMPLEMENTED / UNVERIFIED |
| 6.2-DRF | Correct Django/DRF and reduced repetition | routers, viewsets, serializers, permissions, filters | documented API | central client | API tests | IMPLEMENTED / UNVERIFIED |
| 6.2-PATTERNS | Appropriate patterns | payment Strategy, services, selectors/aggregates | thin views | typed API modules | service/API tests | IMPLEMENTED / UNVERIFIED |
| 6.2-MAINT | Clean/changeable code | dynamic plans, env settings, constraints, docs | stable versioned contract | no scattered fetch/mappers | lint/build pending | IMPLEMENTED / UNVERIFIED |
| 6.2-BONUS | Optional advanced player/recommender/group listening | none claimed | — | — | — | N/A |

| Password recovery email | User password hashing, SMTP, token blacklist | `POST /api/v1/auth/password-reset/` | `/login` Forgot password form | auth recovery tests | Implemented: generated numeric password replaces old password and is emailed |

## v11 final audit additions

| Requirement | Actual evidence added in v11 | Test evidence | Status |
|---|---|---|---|
| Playback registration cannot be bypassed | `core/services/playback.py` signed token; `TrackViewSet.play/stream` | direct stream denial, token user binding, Range through authorised URL | Implemented |
| Subscription expiry warnings/expiry notification | `process_subscription_lifecycle`; `process_subscription_expiry` command | idempotent warning/expiry test | Implemented |
| Transaction callback identity | conditional unique gateway/authority constraint, migration `0002` | payment callback/idempotency tests | Implemented |
| One active subscription | conditional unique user constraint, migration `0002` | activation/extension/expiry tests | Implemented |
| Correct admin subscription distribution | listener-only aggregate selector | staff/artist exclusion test | Implemented |
| Listener-only subscription purchase | payment service role check and Settings UI guard | support/admin denial test | Implemented |
