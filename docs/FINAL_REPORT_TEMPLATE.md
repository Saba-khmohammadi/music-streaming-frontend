# Final Group Report Template

> Complete the placeholders that a coding agent cannot know, then export this Markdown to PDF. Submission of this report is mandatory under the project document.

## 1. Group information

| Member | Student ID | Contact |
|---|---|---|
| `[Name]` | `[ID]` | `[Email]` |
| `[Name]` | `[ID]` | `[Email]` |
| `[Name]` | `[ID]` | `[Email]` |

## 2. Contributions

Describe each member's concrete work in **both** phases, including reviewed code and testing—not only commits.

| Member | Phase 1 contribution | Phase 2 contribution | Evidence/PRs |
|---|---|---|---|
| `[Name]` | `[Details]` | `[Details]` | `[Links]` |

## 3. Development process and rules

- Branch convention: `[e.g. feature/<scope>, fix/<scope>]`
- Commit convention: `[rule]`
- Python naming/formatting: snake_case, Ruff, type hints.
- TypeScript naming/formatting: `[rule]`
- Pull-request review and merge policy: `[rule]`
- Definition of done: implementation + integration + tests + documentation.

## 4. Project structures and justification

Use `docs/ARCHITECTURE.md` as the technical basis. Explain the Next.js page/API boundary and Django model/serializer/view/service separation in your own words.

## 5. Maintainability and changeability

Discuss dynamic plan rows, payment Strategy, reusable permissions/validators, explicit services, central error handling, API DTO boundary, database constraints and why LocalStorage is no longer domain storage.

## 6. Backend models and relationships

Insert/export the Mermaid diagram from `docs/ERD.md`, then justify every model and any intentionally omitted model.

## 7. Testing and validation

Paste final command output and exact numbers:

- Django checks/migration drift:
- Backend tests and coverage:
- Frontend lint/unit/build:
- Playwright:
- Docker health/smoke tests:

## 8. Role of AI

- AI tools/models used: `[tool and version]`
- Tasks where AI helped: `[examples]`
- Human verification performed: `[reviews/tests]`
- Data/security precautions: `[details]`

## 9. Required AI code examples

### Phase 1 example

```ts
// Paste one representative AI-assisted frontend excerpt and explain edits.
```

### Phase 2 example

```py
# Paste one representative AI-assisted backend excerpt and explain edits.
```

## 10. AI strengths and weaknesses

### Frontend

Strengths: `[examples]`  
Weaknesses/failures: `[examples and corrections]`

### Backend

Strengths: `[examples]`  
Weaknesses/failures: `[examples and corrections]`

## 11. Assumptions, conflicts and unresolved limitations

Use `docs/PHASE2_COMPLIANCE_REPORT.md`; do not hide PARTIAL/FAIL items. Record payment sandbox credentials/network verification and deployment-specific media limitations explicitly.
