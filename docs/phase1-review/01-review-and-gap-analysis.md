# Phase 1 review and gap analysis (round 2)

Version 0.1, 2026-12-09. Branch `docs/phase1-review-and-ui-workflow`.

This is the step 1 to 3 output of the Phase 1 brief ("review the documents, inspect the repository, traceability, plan, unresolved requirements"). It does **not** restart Phase 1. The repository already holds a working Phase 1 build (PRs 1 to 8, merged on 2026-12-08), so this review measures that build against the reference documents and lists what is still missing.

Phase 1 is mock-ready only. Nothing here is clinical production readiness.

## 1. Sources reviewed

| Key      | Document                                                   | Read?  | Notes                                                                                                                                                                                                                                                |
| -------- | ---------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FAP**  | _Jayda FINAL architecture and workflow plan_               | Yes    | B2 modules, B3 services and events, B6 schema, B7 phases, API and UI plan. Source of truth for scope                                                                                                                                                 |
| **ARCH** | _Jayda Frontend Architecture, REST Only_                   | Yes    | Stack, implementation rules, folder structure (section 24). The "Explained" PDF is the same text with GraphQL; superseded by REST-only                                                                                                               |
| **CL**   | _Jayda-Phase1-change-log.docx_ (6 to 8 Dec)                | Yes    | 17 requested changes plus open questions. **It describes a project folder called `jayda-web-phase1`, not this repository.** See section 4                                                                                                            |
| **UI**   | `remix-jayda-his` AI Studio export                         | Yes    | Single-page prototype: 10 module tabs, role switcher, `mockHisData.ts`, `egyptianId.ts`, print modal, signature pad. Also embeds an older Part B v2 draft and a _Master Workflow Document_ (8-phase patient journey from the receptionist interview) |
| **PF**   | _Jayda patient file and current system_ (34 scanned pages) | Partly | Scanned images with no text layer. The earlier round used it for the BlueSoft reception field set (p. 24). It was not re-read page by page this round                                                                                                |
| **CHK**  | _Phase 1 Frontend Development Master Checklist_            | **No** | **Not in the project files this round.** The existing RTM and DoD cite it ("CHK", 25 pp, sections 01 to 25, E, G, H, M), so its structure is carried over from those documents. Please upload it again if it changed                                 |

## 2. Module naming discrepancy (flagged)

The brief calls Module 2 "clinical care" in its list and "Outpatient" in section 7, and section 7 describes outpatient work (scheduling, check-in, queues, encounter context).

- FAP **Module 2 is Clinical Care**. FAP **Module 8 is Outpatient Clinics**. FAP phase P1 contains patient-access, outpatient **and** clinical.
- The repository already treats the brief's Module 2 as **Outpatient (FAP Module 8)** (RTM v0.2), and later added Clinical Care (PR 7) as a provisional extra.

**Decision (Malak, 2026-12-09): Module 2 = Clinical Care (FAP Module 2).** Outpatient stays in the build as the front door to clinical care. Scope and acceptance gaps: [04-module2-clinical-care-scope.md](04-module2-clinical-care-scope.md).

## 3. What the repository has today

Measured on `main` at `30bc2e1` on 2026-12-09, in this container.

| Check                                               | Result                                                                                                                                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck` (strict)                        | Pass                                                                                                                                                                                  |
| `npm run lint` (zero warnings)                      | Pass                                                                                                                                                                                  |
| `npm run format:check`                              | Pass                                                                                                                                                                                  |
| `npm test` (unit, component, integration, contract) | 206 / 206 pass, 26 files                                                                                                                                                              |
| `npm run build` + `verify:prod-bundle`              | Pass; no mock artefacts in `dist/`                                                                                                                                                    |
| Playwright E2E                                      | 52 passed, 3 skipped (section 7)                                                                                                                                                      |
| GitHub Actions on `main` after PR 8                 | **Failed**: one flaky search test (`patient-records.integration.test.tsx`, "searches by MRN") under coverage. Fixed on this branch: the test re-queries the table and waits up to 5 s |

Feature coverage (routes in brackets):

| Area                                | Built                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation                          | Providers, router, layouts, error boundaries, openapi-fetch client with timeouts, correlation and idempotency keys, normalized errors, query policy, simulated auth with permissions and idle sign-out, i18n Arabic-first RTL, design tokens, monitoring interface, MSW with scenarios and reset, CI, NGINX and Docker config |
| Patient Access (FAP M1)             | Search `/patients`, registration `/patients/new`, profile, edit, related persons, quick registration, identity verification, duplicate check with override, merge, couples, visits, newborn registration                                                                                                                      |
| Admissions (FAP M1)                 | `/admissions`, `/admissions/new`, `/admissions/:id`, bed board `/admissions/beds`, transfers, companions, clearances, exit, admission packet print view                                                                                                                                                                       |
| Outpatient (FAP M8)                 | `/outpatient/appointments`, `/outpatient/book`, `/outpatient/queue`, `/outpatient/my-day`; check-in, walk-ins, overbook, reschedule, cancel, no-show                                                                                                                                                                          |
| Clinical Care (FAP M2, provisional) | `/clinical/ward`, `/clinical/results`, `/clinical/or`, encounter and surgical case pages, JSON Schema + Ajv forms                                                                                                                                                                                                             |
| Contract                            | `src/contracts/openapi.provisional.yaml`, 111 operations; generated types in `src/generated/openapi`                                                                                                                                                                                                                          |
| Integration events                  | `/integration/events` (admin)                                                                                                                                                                                                                                                                                                 |

Stack compliance: every mandated library is present except **Dexie and vite-plugin-pwa**, which are deliberately not installed because no offline workflow has been approved (F-10). Extra dependencies already in use and listed for approval in the plan: `radix-ui` umbrella, `sonner`, `lucide-react`, `@fontsource/*`, `@axe-core/playwright`, `@redocly/cli`.

## 4. Change log items: what is and is not in this repository

The change log reports 17 changes and "150 unit, component, integration and contract tests, 23 browser tests" in a folder called `jayda-web-phase1`. This repository has 206 Vitest tests and different code, and most of those changes are **not** here. The `jayda-web-phase1` code was not supplied. Unless Malak can share it, these items are re-implemented in this repository as approved requirements (they were her own requests).

| ID    | Change log request                                                                                                                             | In this repo?                                                                                        | Plan                                                                                                                |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| CL-01 | Dates shown and typed DD/MM/YYYY; language switch on sign-in; mock recovers after tab sleep                                                    | Partly. Language switch on sign-in exists. Dates display as `12 Apr 1995` and use native date inputs | Shared `DateField` (DD/MM/YYYY mask, ISO value) and `formatDate` change; mock wake-up check                         |
| CL-02 | Governorate suggested from the national ID                                                                                                     | **Yes**                                                                                              | —                                                                                                                   |
| CL-03 | Arabic name Arabic letters only; English name English letters only (form and server)                                                           | Partly. English is Latin-only; Arabic is not restricted; mock does not check                         | Schema + mock 422                                                                                                   |
| CL-04 | English name and e-mail required                                                                                                               | No (both optional)                                                                                   | Schema + contract `required` + mock 422. Conflicts with CL open question on newborns and foreigners (see section 6) |
| CL-05 | Optional photo per legacy identifier (file or camera)                                                                                          | No                                                                                                   | Needs a file-upload endpoint (provisional) and a storage decision; built as optional                                |
| CL-06 | Use the prototype's doctors (Gyn: Osama El-Kady, Heba El-Naggar; Peds: Mohamed Salah; Andrology: Mazhar Attia, Karim Fouad)                    | Partly (Osama El-Kady only)                                                                          | Fixture change only                                                                                                 |
| CL-07 | Clinic eligibility: Andrology male only, Gynecology female only, Pediatrics age ≤ 15 (confirmed)                                               | No                                                                                                   | Clinic `eligibility` in contract; enforced in booking, reschedule, walk-in UI and mock 422                          |
| CL-08 | Newly registered patient appears first (seed dated yesterday)                                                                                  | To verify; seed timestamps use a fixed clock                                                         | Fixture check + test                                                                                                |
| CL-09 | National ID required on registration and edit                                                                                                  | No (optional)                                                                                        | Schema + mock. Same newborn/foreigner open question                                                                 |
| CL-10 | "Delete file" with required reason; soft delete, hidden from search, director can restore; blocked with upcoming appointments or an open visit | No                                                                                                   | New endpoints `POST /v1/patients/{id}/delete`, `POST /v1/patients/{id}/restore`; status `deleted`                   |
| CL-11 | Nationality required                                                                                                                           | Yes (defaults to EG, required)                                                                       | —                                                                                                                   |
| CL-12 | Relative or guarantor cannot use the patient's own national ID                                                                                 | No                                                                                                   | Schema + mock 422                                                                                                   |
| CL-13 | "Deleted files" page, newest first, who, when, why                                                                                             | No                                                                                                   | `/patients/deleted`, `GET /v1/patients?status=deleted`                                                              |
| CL-14 | Link wife and husband to each other's files; "Open spouse's file"                                                                              | Mostly (Couple tab with opposite-sex, one active couple rules). "Open spouse's file" link to verify  | Small UI check                                                                                                      |
| CL-15 | Admission, transfer, discharge (up to 5 companions), bed board with 5 states                                                                   | Yes (built in PR 8). 5-companion limit to verify                                                     | Verify limit                                                                                                        |
| CL-16 | Submit buttons grey until required fields are valid, with a short hint                                                                         | No. Forms validate on submit and focus the first error                                               | Shared `SubmitBar` with hint; see accessibility note in section 6                                                   |
| CL-17 | Hide doctors and slots when the clinic does not accept the patient; show only the reason                                                       | No                                                                                                   | Part of CL-07                                                                                                       |

## 5. Requirements traceability (delta to RTM v0.2)

The full matrix is `docs/phase1/01-requirements-traceability-matrix.md`. These rows change status or are new. The matrix file is updated in the same branch.

| ID              | Requirement                                                                         | v0.2 status | Now                                                        |
| --------------- | ----------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------- |
| PA-16           | Duplicate merge with audit trail                                                    | CONF        | IN-P, built (PR 8), administrator only                     |
| PA-17           | Couple record                                                                       | CONF        | IN-P, built (PR 8)                                         |
| PA-18           | Admission, transfer, discharge                                                      | CONF        | IN-P, built (PR 8); discharge order D-14 still to confirm  |
| PA-19           | Room and bed board                                                                  | CONF        | IN-P, built (PR 8) on sample rooms                         |
| PA-20           | Admission packet printing                                                           | DEF         | IN-P, print view only; real PDF needs the document service |
| PA-23 (new)     | Soft delete and restore of a patient file, Deleted files list (CL-10, CL-13)        | —           | IN-P, to build                                             |
| PA-24 (new)     | Name script rules, required English name, e-mail, national ID (CL-03, CL-04, CL-09) | —           | IN-P, to build; exceptions open                            |
| PA-25 (new)     | Identifier photo (CL-05)                                                            | —           | IN-P, to build; storage location open                      |
| PA-26 (new)     | Related person cannot reuse the patient's national ID (CL-12)                       | —           | IN, to build                                               |
| OP-27 (new)     | Clinic eligibility by sex and age (CL-07, CL-17)                                    | —           | IN, to build                                               |
| OP-28 (new)     | Prototype doctor list in fixtures (CL-06)                                           | —           | IN, to build                                               |
| F-14 (new)      | DD/MM/YYYY date display and entry (CL-01)                                           | —           | IN-P: `formatDate`, `DateInput` on all date fields         |
| F-15 (new)      | Submit disabled until required fields valid, with hint (CL-16)                      | —           | IN-P: `SubmitButton` on patient forms; others next         |
| UX-01..08 (new) | Workflow-based navigation and next-step guidance                                    | —           | Proposed, see `02-ui-workflow-reorganization.md`           |

## 6. Unresolved requirements and decisions

Items that affect patient safety, security, clinical workflow or architecture are marked **(approval)**. Nothing in this list is implemented beyond what the change log already approved.

1. ~~Module 2 meaning~~: decided, Clinical Care (section 2).
2. **Missing master checklist** (CHK). Upload again or confirm the old structure still applies.
3. **National ID, English name and e-mail required (CL-04, CL-09) vs newborns and foreigners** (CL open question) **(approval)**. Newborns registered from the delivery record and foreign patients cannot always meet these rules. Proposal: keep them required for ordinary registration and allow a documented exception path for newborns (registered from the obstetrics record) and for non-Egyptian nationality (passport identifier instead of national ID). Until approved, newborn registration keeps its current behaviour.
4. **Soft delete of a patient file (CL-10)** **(approval of the rule details)**. The change log approves it. Still open: who may delete (proposal: `patient.delete` for registration supervisors and admin), who may restore ("director", proposal: admin), and that merged files and files with any clinical record are also blocked. FAP B6 says clinical rows are never deleted; a soft-deleted identity keeps all history.
5. **Disabled submit buttons (CL-16)**. Approved, but WCAG guidance prefers enabled buttons with error summaries. Built: the button is greyed out with a hint saying how many fields are left, and the hint is its accessible description. It is not actually disabled, so a click still shows every error and moves focus to the first one. A truly disabled button would leave keyboard and screen-reader users with no way to find out what is missing.
6. **Identifier photo storage (CL-05)** **(security)**. Photos of identity documents are sensitive. The frontend sends them to a provisional upload endpoint; it never stores them in browser storage. Retention and storage location need the hospital.
7. **Idle sign-out** (CL open): 15 min today; proposal is a warning dialog with "Stay signed in" at 13 min.
8. **Admission rules** (D-14, CL open): discharge order, bed to cleaning after exit, who may block beds, nursery for newborns only, real rooms and bed counts, discharge cutoff 8 or 11 AM.
9. FAP M8 open questions: fee at booking or check-in, fixed or variable doctor sessions, waiting-room display, IVF bookings through the same portal.
10. Workflow reorganization (UX-01..08) changes navigation only, not clinical rules. It is built behind the existing permissions and can be reviewed on screen.

## 7. End-to-end results

Run on 2026-12-09 in this container against `main` plus the test fix (Chrome at `/usr/bin/google-chrome` via `PW_CHROMIUM_PATH`): **52 passed, 0 failed, 3 skipped** (the 3 screenshot specs only run with `SCREENSHOTS=1`). This covers desktop 1366×768 and tablet 1024×768 with touch, including axe checks on registration, search, profile, outpatient pages, home and clinical screens.
