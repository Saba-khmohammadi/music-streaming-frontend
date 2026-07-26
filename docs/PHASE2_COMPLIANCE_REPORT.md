# Phase 2 Compliance Report — v11 Audited

This report separates source-code compliance from runtime verification. `PASS` means the implementation and static evidence are present. `PARTIAL` means an external/runtime validation still has to be executed on a machine with Docker and the required credentials.

## Validation snapshot

- Backend test functions in source: **81** (collected cases will be higher because of parametrization).
- Playwright scenarios: **15**.
- Python compile/AST: **PASS, 49 files**.
- TypeScript/TSX parse: **PASS, 56 files**.
- JSON and Compose YAML parse: **PASS**.
- Domain LocalStorage/IndexedDB persistence: **none**; only transient player state uses LocalStorage.
- Direct frontend `fetch` calls outside the centralized API client: **none**.
- Runtime pytest/coverage, Ruff, Next lint, Vitest and v11 Docker health: **pending execution with `AUDIT_WINDOWS.ps1`**.
- Real Zarinpal sandbox payment: **PARTIAL**, because a valid merchant credential is external to the repository.

## Requirement audit

| ID | Requirement | Status | Implementation evidence | Endpoint evidence | Frontend evidence | Test evidence | Notes |
|---|---|---|---|---|---|---|---|
| 3.1-A | Correct model design | PASS | `core/models.py`, migrations `0001`/`0002`, `docs/ERD.md` | Model-backed resources | Typed domain DTOs | Model, ownership and lifecycle tests | 19 minimum-sufficient models; unique active subscription and gateway authority constraints. |
| 3.1-B | Necessary/sufficient CRUD | PASS | DRF mixins, restricted `http_method_names`, command actions | Versioned router | Per-domain API modules | 405 and ownership tests | No public CRUD for stream events, generated notifications, successful payments or payout calculations. |
| 3.1-C | REST principles | PASS | serializers, pagination, filters, consistent errors | `/api/v1/`, schema/docs | Central client and error handling | payload, pagination, filter and 405 tests | PUT omitted where replacement is not meaningful. |
| 3.2-A | Subscription plans | PASS | DB-backed Base/Silver/Gold | plans/current | Settings and feature guards | limits and tier tests | Entitlements are backend-derived. |
| 3.2-B | Dynamic pricing | PASS | admin-locked DB update | `PATCH /plans/pricing/` | admin dashboard/settings | role and price tests | No code change needed for price updates. |
| 3.2-C | Expiry/renewal | PASS | effective-plan service, lifecycle command, DB constraint | current/callback | settings expiry display | expiry, extension and idempotency tests | Warning and expiry notifications are idempotent. |
| 3.2-D | 1/3/6/12 months | PASS | serializer, service and DB constraint | checkout | duration selector | parametrized duration tests | Other values return 400. |
| 3.3-A | Role access control | PASS | custom permissions and role-scoped querysets | verification/reports/pricing/payout/tickets | role-specific navigation | denial tests | Subscription checkout is listener-only. |
| 3.3-B | Subscription access control | PASS | playback/playlist/avatar/download/analytics rules | play/stream/download/playlists/user update | hidden controls plus backend errors | tier-limit tests | Signed stream token prevents bypassing the daily limit via a guessed stream URL. |
| 3.3-C | Object-level restrictions | PASS | owner querysets and serializer validation | own playlists/tickets/releases/preferences | actor IDs not trusted | cross-user/cross-artist tests | Client role, price, counters and report data are ignored. |
| 3.4-A | Image upload | PASS | safe paths, ImageField/Pillow validation, cleanup | multipart user/album/track/playlist | profile and artist forms | valid/restricted/size tests | JPEG/PNG/WebP and size limits. |
| 3.4-B | Audio upload | PASS | MP3/WAV/FLAC MIME/ext/size/signature validation | artist registration/track multipart | artist forms | invalid extension/MIME/content/size tests | Safe UUID filenames. |
| 3.4-C | Media delivery | PASS | authenticated media view, Range support, signed playback authorization | stream/download/media | Player registers play first | Range, direct media and token tests | Direct audio media path is denied. |
| 3.5 | Backend-synchronised preferences | PASS | one-to-one preferences | `GET/PATCH /users/me/preferences/` | settings/AuthContext | persistence test | No domain LocalStorage source of truth. |
| 3.6-A | Real gateway adapter | PARTIAL | Strategy interface + Zarinpal sandbox adapter | checkout/callback | payment flow/result UI | fake/mocked gateway tests | Real external verification requires merchant ID/network. |
| 3.6-B | Transaction states | PASS | pending/success/failed/cancelled model and idempotent activation | checkout/history/status/callback | visible local test gateway and history | lifecycle/idempotency tests | Backend computes amount and verifies callback. |
| 3.7-A | Artist reports | PASS | ORM aggregation and central formula | artist report | artist dashboard | aggregate/reward tests | No raw stream list sent for frontend counting. |
| 3.7-B | Support reports | PASS | ticket/verification aggregates | support report and lists | support dashboard | ticket/report tests | Backend counts. |
| 3.7-C | Admin reports | PASS | distribution/revenue/payment/payout aggregates | admin report/payout | admin dashboard | admin aggregate/payout tests | Staff/artist accounts excluded from listener plan distribution. |
| 3.7-D | Backend-side aggregation | PASS | `Count`, `Sum`, `distinct`, annotations and relation loading | home/reports | display-only frontend | aggregation tests | Query-count runtime test remains optional. |
| 3.8-A | Frontend integration | PASS | `src/lib/api/*`, contexts and all principal pages | all primary API groups | original UI preserved | 15 E2E scenarios | Runtime E2E must be recorded on the delivery machine. |
| 3.8-B | Contracts | PASS | camelCase serializer boundary and common errors | API contract/OpenAPI routes | typed API modules | API behavior tests | No scattered naming conversion. |
| 3.8-C | Clean naming/docs | PASS | service boundaries, type hints, docs, no debug logs | documented methods | no hidden mock fallback | static checks | Runtime Ruff/ESLint pending. |
| 3.9 | Docker | PASS | two Dockerfiles, Compose, Postgres, volumes, entrypoint, health checks | health endpoint | public API URL | audit script | v11 health must be rerun after extraction. |
| 6.2-A | Correct model design | PASS | same as 3.1-A | — | — | tests present | — |
| 6.2-B | REST rules | PASS | same as 3.1-C | — | — | tests present | — |
| 6.2-C | CRUD neither excessive nor insufficient | PASS | same as 3.1-B | — | — | tests present | — |
| 6.2-D | Correct file handling | PASS | same as 3.4 | — | — | tests present | — |
| 6.2-E | Full integration | PASS | same as 3.8-A | — | — | E2E source present | Runtime record pending. |
| 6.2-F | At least 15 backend tests | PASS | 81 test functions | — | — | source count verified | Far above minimum. |
| 6.2-G | Django/DRF principles | PASS | custom user, serializers, viewsets, transactions | — | — | tests present | — |
| 6.2-H | DRF reuse | PASS | routers, mixins, serializers, permissions, pagination/filters | — | — | tests present | — |
| 6.2-I | Design patterns | PASS | Strategy, service layer, policy permissions, validators | — | — | service tests | — |
| 6.2-J | Clean code | PASS | no debug logs/dead mock persistence; central rules | — | — | static parse | Runtime lint pending. |
| 6.2-K | Maintainability | PASS | env configuration, dynamic plans, service boundaries | — | — | regression tests | — |
| 6.2-L | Dockerization | PASS | Compose/Dockerfiles/health/volumes | — | — | audit script | Runtime health rerun pending. |
| 6.2-M | Optional bonus activity | N/A | No recommender/group listening bonus claimed | — | — | — | Docker bonus is implemented separately. |

## Status totals

- PASS: **35**
- PARTIAL: **1**
- FAIL: **0**
- N/A: **1**

The one partial item is real external Zarinpal sandbox verification. Source implementation of that adapter is present.

## Required final commands

Run `AUDIT_WINDOWS.ps1`, preserve its output, then run Playwright as documented in `docs/FINAL_GRADING_AUDIT_FA.md`. Do not change runtime-pending items to verified until those commands pass.
