# Validation Log

Validation was attempted on 2026-07-25 in the provided execution environment.

## Static checks that completed

| Command/check | Result |
|---|---|
| `python -m compileall -q backend` | PASS |
| Parse every backend `.py` file with Python `ast.parse` | PASS |
| Parse/transpile every `src/**/*.ts(x)` and `tests/**/*.ts(x)` with TypeScript | PASS (`TS_PARSE_OK`, `TS_TRANSPILE_OK`) |
| Source count of backend `test_*` functions | 66 |
| Resolve all relative and `@/` TypeScript imports | PASS |
| Parse project JSON and Compose YAML files | PASS |
| Source count of Playwright `test(...)` cases | 15 |
| Search for old LocalStorage/IndexedDB domain persistence | PASS: only transient player state remains |

## Runtime/toolchain commands

| Command | Result | Exact blocker |
|---|---|---|
| `python manage.py check` | BLOCKED | `ModuleNotFoundError: No module named 'django'` |
| `python manage.py makemigrations --check --dry-run` | BLOCKED | Django is not installed |
| `pytest --collect-only -q` | BLOCKED | collection stopped while importing Django; 0 collected |
| `pytest` | BLOCKED | collection stopped while importing Django |
| `coverage run -m pytest` | BLOCKED | same collection failure; the resulting 7% only covers the partially imported test configuration and is not project coverage |
| `ruff check .` | BLOCKED | `ruff: command not found` |
| dependency installation attempt | BLOCKED | configured package index returned “No matching distribution found for Django==5.2.4” |
| `npm ci` | BLOCKED | dependency retrieval did not complete and was terminated after timeout |
| `npm run lint` | BLOCKED | `next: not found` because `npm ci` did not complete |
| `npm run test` | BLOCKED | `vitest: not found` |
| `npm run build` | BLOCKED | `next: not found` |
| `npm run test:e2e` | BLOCKED | Playwright package/runtime unavailable from the incomplete install |
| `npx tsc --noEmit` | BLOCKED | incomplete `npm ci` left React/Node/Next type libraries unavailable |
| `docker compose config` | BLOCKED | `docker: command not found` |
| `docker compose up --build -d` | BLOCKED | Docker unavailable |
| `docker compose ps` | BLOCKED | Docker unavailable |

The unabridged terminal output is preserved in `docs/VALIDATION_RAW.log`. No runtime success is claimed for blocked commands.
