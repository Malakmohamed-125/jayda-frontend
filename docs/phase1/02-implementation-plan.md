# Jayda HIS Frontend, Phase 1: Implementation Plan

Version 0.1, 2026-12-07. Status: **proposed**. Phase 1 = mock-ready frontend. It is not production, and it is not clinically approved.

## 1. Repository status

- No organization-owned Jayda frontend repository is reachable with the current GitHub access. The GitHub account can see only personal repositories, none of them Jayda.
- Per CHK M.1, the AI agent must not create the organization repository. An organization owner or maintainer creates it (proposed `<ORG>/jayda-frontend`, private, default branch `main`).
- **Until then:** work proceeds in a local git repository that follows the exact branch and commit workflow (`main` ← `feat/*`). It will be pushed to the organization repository once access is granted, with history preserved.

## 2. Architecture decisions

| # | Decision | Reason | Alternative considered |
| --- | --- | --- | --- |
| D-01 | Single Vite SPA at repo root (`jayda-frontend/`), following CHK C | CHK C names this layout; ARCH 24's `apps/frontend` monorepo path applies only if a monorepo exists | monorepo path, if the org already has one |
| D-02 | Provisional contract `src/contracts/openapi.provisional.yaml`, OpenAPI 3.1, paths under `/v1`, problem-details errors (RFC 9457), cursor pagination, `Idempotency-Key` on creates, `X-Correlation-Id` on every call, `If-Match` with `row_version` on updates | FAP B7 "API documentation"; B6 conventions | page/offset pagination (rejected: FAP says cursor) |
| D-03 | Base URL `/api` + contract paths `/v1/...` → requests go to `/api/v1/...` same-origin | ARCH 9 | absolute URL env (allowed later via `VITE_API_BASE_URL`) |
| D-04 | MSW handlers are **stateful in-memory DB** (`src/mocks/db.ts`) seeded from deterministic fixtures; a scenario registry injects latency, 401, 403, 500, timeout, network error and conflicts; `resetMockDb()` for tests; dev toolbar to switch scenarios | CHK 06 | static JSON responses (rejected: not stateful) |
| D-05 | Mock mode is enabled only when `import.meta.env.MODE !== 'production'` **and** `VITE_ENABLE_MOCKS === 'true'`. The MSW import is a dynamic import inside that branch, so production builds tree-shake it. A CI step greps `dist/` for MSW and fixture markers and fails if any are found | CHK 06, M.6 | runtime flag only (rejected: could be flipped in prod) |
| D-06 | Auth boundary `lib/auth/auth-provider.ts` (interface: `getSession`, `signIn`, `signOut`, `onSessionExpired`). Phase 1 implementation is `MockAuthProvider` (role picker, no passwords stored), session held **in memory only** | CHK 10; ARCH 15 (OIDC + PKCE later; identity choice is unresolved) | localStorage tokens (prohibited) |
| D-07 | Permissions are **presentation helpers only** (`can(session, 'patient.register')`), driven by the session's permission list returned from the mock `/v1/auth/session`. The server (mock) also enforces them and returns 403, so the UI handles both | CHK 10 "hidden UI is not authorization" | hardcoded role checks in components (prohibited) |
| D-08 | TanStack Query: per-feature key factories, `retry` ≤ 2 for reads only and never for 4xx, `retry: 0` for mutations, `queryClient.clear()` on logout or identity change, no persistence | ARCH 8; CHK 07 | none |
| D-09 | Mutation outcome model: `confirmed`, `rejected` (4xx), `uncertain` (timeout or network after send). On `uncertain`, the UI does **not** retry automatically. It offers "verify outcome", which re-queries by idempotency key (`GET /v1/operations/{idempotencyKey}`) before allowing a resend with the **same** key | ARCH 22; CHK 12 | blind retry (prohibited) |
| D-10 | Zustand used only for: UI preferences (sidebar collapsed; language is owned by i18n) and the mock-scenario dev toolbar. No patient data in stores | ARCH 10; CHK 08 | none |
| D-11 | i18next with `ar` default, `en` secondary; `dir` set on `<html>`; Tailwind logical properties (`ms-`, `pe-`, `start-`); identifiers wrapped in `<bdi dir="ltr">` | ARCH 16; CHK 11 | none |
| D-12 | Design tokens taken from the UI export: primary teal-700 `#0f766e`, slate neutrals, fonts Cairo (display) and IBM Plex Sans Arabic (body), min touch target 40 px. Fonts are self-hosted via `@fontsource` packages (no third-party CDN, per CHK 16) | UI export; CHK 16 | Google Fonts CDN (rejected: third-party request) |
| D-13 | Time zone `Africa/Cairo` for display; API timestamps are ISO-8601 UTC | FAP B6 "timestamptz in UTC" | none |
| D-14 | PWA, Dexie and Ajv are **not installed** in Phase 1 because no approved workflow in Modules 1 and 2 needs them (FAP B5 restricts offline to clinical capture). They are documented as deferred | ARCH 13 and 14; CHK 13 | install unused (rejected: unnecessary dependencies) |
| D-15 | Test split by file suffix: `*.unit.test.ts`, `*.component.test.tsx`, `*.integration.test.tsx`, `*.contract.test.ts`; Playwright under `e2e/`; `onUnhandledRequest: 'error'` in Vitest and E2E | CHK I, 06 | none |

### New dependencies beyond the mandated list (need approval)

| Package | Why | Alternative |
| --- | --- | --- |
| `@hookform/resolvers` | zodResolver bridge required by CHK 09 | none (part of the RHF+Zod pattern) |
| `@fontsource/cairo`, `@fontsource/ibm-plex-sans-arabic` | self-hosted fonts from the design | system fonts |
| `lucide-react` | icons used in the UI export; shadcn default | inline SVGs |
| `class-variance-authority`, `clsx`, `tailwind-merge` | standard shadcn/ui component dependencies | none |
| `@axe-core/playwright` | automated accessibility checks (CHK 11, 23) | manual only |
| `openapi-backend` or `ajv` (dev only) | contract tests validate mock responses against the OpenAPI schema | hand-written checks |
| `@redocly/cli` / `oasdiff` (dev/CI only) | lint OpenAPI and detect breaking changes (CHK 21) | none |

## 3. Assumptions and unresolved requirements (need confirmation)

Items marked **⚠ safety** affect patient identity or clinical workflow. These are built as clearly labelled provisional behavior, and each needs sign-off before Phase 2.

| ID | Topic | Gap | Provisional assumption used in Phase 1 |
| --- | --- | --- | --- |
| A-01 ⚠ safety | Required registration fields | ARCH 11 says its example rules "are not approved"; no approved list exists | Required: `full_name_ar`, `sex`, `birth_date` (auto-filled from NID), `phone`. Optional: everything else. NID is optional because FAP B6 has it nullable (foreigners or newborns), but when NID is absent a passport or "other" identifier is suggested. All rules live in one schema file marked PROVISIONAL |
| A-02 ⚠ safety | National ID validation | FAP says "derive birth date, age and sex from 14-digit NID"; no checksum algorithm documented | Validate: 14 digits; century digit 2 or 3; real calendar date not in the future; governorate code in the known list; sex = 13th digit parity. **No checksum validation.** A derived value conflicting with a manually entered DOB or sex blocks submission until resolved |
| A-03 ⚠ safety | Duplicate detection rules | FAP: "detect duplicates", no criteria | Mock server flags: exact NID match → **hard duplicate** (409, register blocked, link to existing record); same phone + similar Arabic name, or same name + DOB → **possible duplicate** (warning; user must tick "I confirm this is a different person" and the override is sent with the request for audit) |
| A-04 ⚠ safety | Identity verification steps | CHK lists "identity verification"; no procedure | Patient banner (name AR/EN, MRN, NID masked except last 4, age/DOB, sex) on every patient-scoped page. Check-in and edit require ticking "I verified the patient's identity" |
| A-05 | Roles and permission codes | FAP lists roles (reception, doctor, ...) and one example code `clinical.note.write`; no matrix | Provisional roles: `reception`, `doctor`, `nurse`, `clinic_manager`, `admin`. Codes: `patient.read`, `patient.register`, `patient.update`, `patient.related.write`, `appointment.read`, `appointment.book`, `appointment.reschedule`, `appointment.cancel`, `appointment.overbook`, `queue.read`, `queue.checkin`, `queue.transition`, `doctor.daylist.read`. Matrix in `docs/auth/permissions.provisional.md` |
| A-06 ⚠ safety | Queue state machine | FAP B6 has two status sets (appointment vs queue_entry) and the narrative lists "waiting", which is not in the appointment enum | Appointment: `booked → arrived (check-in) → in_consultation → completed`; `booked → cancelled / no_show`. Queue: `waiting → called → in_consultation → done`; `waiting/called → left`; `called → waiting` (recall). Appointment status mirrors queue start and finish |
| A-07 | Cancellation reasons | FAP: "cancel with a reason" | Free-text reason (min 3 chars) plus provisional codes: patient_request, doctor_unavailable, duplicate_booking, other |
| A-08 | Identity provider | ARCH says Keycloak/OIDC (proposed); FAP B6 shows a custom identity-service with password_hash. Conflict | Simulated provider only; real choice deferred (ARCH "open decision") |
| A-09 | Session inactivity timeout | "approved inactivity timeout"; no value | 15 min idle → lock screen; configurable via `VITE_IDLE_TIMEOUT_MINUTES` |
| A-10 | MRN format | Server-generated; format unknown | Mock generates `J-` + 6 digits; UI treats it as opaque |
| A-11 | Phone format | Not documented | Egyptian mobile `01[0125]` + 8 digits; landline optional free format. International numbers allowed when nationality ≠ EG |
| A-12 | Slot length and schedule source | Admin portal (OP-22) not confirmed | Mock schedule fixtures with 15/20-minute slots per doctor-clinic |
| A-13 | Fee collection | FAP open question (booking vs check-in) | Not implemented; UI shows nothing about fees |
| A-14 | Overbook limit | `max_overbook` per schedule template | Mock value 2 per session; only users with `appointment.overbook` |
| A-15 | Patient status values `merged`/`deceased` | Merge not in scope | Read-only display; booking blocked for non-active patients with a message |
| A-16 | Design system | No Figma; only the AI Studio prototype | Tokens and layout patterns copied from the prototype; **needs UI/UX review** |

**Scope items awaiting confirmation (CONF in the RTM):** duplicate merge (PA-16), couples (PA-17), admission/transfer/discharge (PA-18), bed board (PA-19), waitlist (OP-20), outpatient admin portal (OP-22).

## 4. Proposed folder structure (CHK C)

```
jayda-frontend/
  .github/workflows/ci.yml
  docs/ phase1/ api/ auth/ architecture/
  e2e/ patient-access/ outpatient/ authentication/ shared-workflows/ fixtures.ts
  public/ mockServiceWorker.js
  src/
    app/ providers/ router/ layouts/ error-boundaries/ App.tsx
    features/
      authentication/ pages/ components/ hooks/
      patient-access/ pages/ components/ api/ hooks/ schemas/ types/ utils/ tests/
      outpatient/     pages/ components/ api/ hooks/ schemas/ types/ utils/ tests/
    components/ ui/ (shadcn) forms/ tables/ layout/ feedback/ patient/
    lib/ api/ query/ auth/ validation/ monitoring/ i18n/ dates/ env.ts
    stores/
    generated/openapi/api-types.ts      (generated; never hand-edited)
    contracts/openapi.provisional.yaml
    mocks/ db.ts handlers/ fixtures/ scenarios/ browser.ts server.ts
    styles/
    test/ setup.ts render.tsx
    main.tsx
  .env.example  Dockerfile  nginx.conf  README.md
  vite.config.ts vitest.config.ts playwright.config.ts tsconfig*.json eslint.config.js .prettierrc
```

## 5. Provisional API endpoint inventory (v0.1, all PROVISIONAL)

All paths are relative to `/api`. Every response carries `X-Correlation-Id`. Errors use `application/problem+json` with `{type, title, status, code, detail, errors[{field, code}], requestId}`.

| # | Method | Path | Purpose | Key errors |
| --- | --- | --- | --- | --- |
| 1 | POST | `/v1/auth/session` | mock sign-in (choose role) | 401 |
| 2 | GET | `/v1/auth/session` | current session + permissions | 401 |
| 3 | DELETE | `/v1/auth/session` | sign out | none |
| 4 | GET | `/v1/patients` | search/list (`q`, `status`, `sex`, `sort`, `cursor`, `limit`) | 400, 401, 403 |
| 5 | POST | `/v1/patients` | register (Idempotency-Key) | 400 validation, 409 `DUPLICATE_PATIENT`, 401, 403 |
| 6 | POST | `/v1/patients/duplicate-check` | pre-submit duplicate candidates | 400 |
| 7 | GET | `/v1/patients/{patientId}` | profile (+ `row_version`, ETag) | 404, 403 |
| 8 | PATCH | `/v1/patients/{patientId}` | update demographics (If-Match) | 409 `VERSION_CONFLICT`, 412, 400 |
| 9 | GET/POST | `/v1/patients/{patientId}/related-persons` | list/add | 400, 404 |
| 10 | PATCH/DELETE | `/v1/patients/{patientId}/related-persons/{personId}` | update/remove | 404, 409 |
| 11 | GET | `/v1/patients/{patientId}/visits` | visits (read-only) | 404 |
| 12 | GET | `/v1/patients/{patientId}/appointments` | patient appointments | 404 |
| 13 | GET | `/v1/outpatient/specialties` | specialties | none |
| 14 | GET | `/v1/outpatient/clinics` | clinics (`specialtyId`) | none |
| 15 | GET | `/v1/outpatient/doctors` | doctor profiles (`clinicId`) | none |
| 16 | GET | `/v1/outpatient/slots` | free slots (`doctorClinicId` or `clinicId`, `from`, `to`) | 400 |
| 17 | GET | `/v1/outpatient/appointments` | list (`date`, `clinicId`, `doctorId`, `status`, `cursor`) | none |
| 18 | POST | `/v1/outpatient/appointments` | book (Idempotency-Key, `overbook` flag) | 409 `SLOT_UNAVAILABLE`, 422 `PATIENT_NOT_ACTIVE`, 403 |
| 19 | GET | `/v1/outpatient/appointments/{appointmentId}` | detail + event history | 404 |
| 20 | POST | `/v1/outpatient/appointments/{id}/reschedule` | move to new slot (If-Match) | 409 slot/version |
| 21 | POST | `/v1/outpatient/appointments/{id}/cancel` | cancel with reason (If-Match) | 409 `INVALID_TRANSITION` |
| 22 | POST | `/v1/outpatient/appointments/{id}/no-show` | mark no-show | 409 |
| 23 | POST | `/v1/outpatient/appointments/{id}/check-in` | arrival → queue number, opens visit | 409, 422 `IDENTITY_NOT_VERIFIED` |
| 24 | GET | `/v1/outpatient/queue` | queue (`date`, `clinicId`, `doctorId`, `state`) | none |
| 25 | POST | `/v1/outpatient/queue/walk-ins` | walk-in entry (Idempotency-Key) | 409 |
| 26 | POST | `/v1/outpatient/queue/{queueId}/transitions` | `{to, row_version}` | 409 `INVALID_TRANSITION`/`VERSION_CONFLICT` |
| 27 | GET | `/v1/outpatient/doctors/me/day` | doctor's daily list | 403 |
| 28 | GET | `/v1/operations/{idempotencyKey}` | verify outcome of an uncertain write | 404 |

Full request and response schemas are in `src/contracts/openapi.provisional.yaml`; a human-readable copy goes in `docs/api/endpoint-inventory.md` (generated with the contract).

## 6. Task breakdown and branches

Each row is one GitHub issue and one PR into `main`.

| # | Branch | Scope | Exit evidence |
| --- | --- | --- | --- |
| T1 | `docs/phase1-plan` | RTM, plan, endpoint inventory | reviewed docs |
| T2 | `chore/foundation` | Vite + React + TS strict, Tailwind, shadcn base, ESLint/Prettier, path aliases, env, providers, router, layouts, i18n (ar/en, RTL), error boundary, monitoring interface | typecheck, lint, build pass |
| T3 | `chore/ci` | GitHub Actions: install, typecheck, lint, format, unit/component/integration/contract, E2E, build, mock-exclusion check, report artifacts | green CI run |
| T4 | `feat/api-mock-infrastructure` | OpenAPI provisional contract, type generation, shared client + errors + idempotency + outcome model, MSW db/fixtures/scenarios/reset, dev toolbar, contract test harness, mock auth + permissions | contract tests pass |
| T5 | `feat/patient-registration` | **Reference vertical feature**: schema, NID utils, API, hooks, form, duplicate check, confirmation, all tests incl. E2E | full test pyramid green; review gate |
| T6 | `feat/patient-search-profile` | list/search/filters/pagination, profile, identity banner, not-found/403 | tests |
| T7 | `feat/patient-edit-related-persons` | edit with version conflict, related persons, visits tab | tests |
| T8 | `feat/outpatient-booking` | reference data, slot picker, booking wizard, quick-register, conflicts, overbook | tests |
| T9 | `feat/outpatient-appointment-management` | day list, reschedule, cancel, no-show, status history | tests |
| T10 | `feat/outpatient-checkin-queue` | check-in, walk-ins, queue + polling + transitions, doctor's day list, encounter context | tests |
| T11 | `test/cross-module-workflows` | E2E journeys, RTL/LTR, tablet/desktop, axe, network failure, shared-device logout | Playwright report |
| T12 | `docs/phase1-handover` | README, completion reports, DoD, screenshots, coverage, backend handover | deliverables |

## 7. Review gates

After T5 (the reference feature), work pauses for a review of architecture, design and tests before scaling to T6 to T10 (CHK J step 4). Work on independent items continues meanwhile.

## 8. Changes made during implementation (2026-12-08)

These changes supersede the matching parts of sections 2 to 7.

| Topic | Plan | What was built | Why |
| --- | --- | --- | --- |
| Optimistic locking | `If-Match` header with `row_version` | `rowVersion` in the JSON body of PATCH and of every appointment/queue command; 409 `VERSION_CONFLICT` | One mechanism for PATCH and POST commands; the generated types check it. The backend may still choose `If-Match` (handover question B-03) |
| Patient update | Partial PATCH | PATCH sends the full demographic field set plus `rowVersion` | Avoids a partial update silently clearing or keeping fields; simpler to validate |
| Endpoint count | 28 | 31 operations (added `GET /v1/outpatient/appointment-types`, `PATCH` and `DELETE` related person) | Needed by the booking form and related-person editing |
| Branches | T1 to T12, one PR each | `docs/phase1-plan` (T1); `chore/foundation` (T2 + T3 + T4); `feat/patient-registration` (T5); `feat/patient-search-profile` (T6 + T7); `feat/outpatient` (T8 to T11); `docs/handover` (T12). PRs are stacked | Fewer, reviewable PRs while working without a reviewer in the loop |
| Review gate after T5 | Pause for review | Not paused: the reviewer was unavailable; work continued and all PRs wait for review | Must be reviewed before merge |
| A-04 identity steps | Banner on every patient page; confirm at check-in and edit | Banner on profile and edit; identity-verified checkbox at registration and edit; mandatory identity confirmation at check-in and walk-in; check-in refused for unverified patients | Edit already carries the identity-verified flag |
| A-09 idle timeout | Lock screen | Sign-out with cache clearing after 15 idle minutes | Safer on shared devices; a lock screen needs a re-authentication design |
| Feature boundaries | Convention | Enforced by ESLint (`no-restricted-imports`) | Prevents drift |
| Quick registration | In booking | In the patient picker used by booking and walk-ins | Same component for both flows |
