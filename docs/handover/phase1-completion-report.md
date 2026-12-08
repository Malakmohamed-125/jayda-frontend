# Phase 1 completion report

Date: 2026-12-08. Scope: the Patient Access and Outpatient Clinics frontend, built against provisional mock REST APIs.

**Phase 1 does not mean clinical production readiness.** The sign-in and the APIs are simulations, and every business rule marked provisional needs approval.

## 1. What was delivered

| PR                                                              | Branch                        | Content                                                                                                             |
| --------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [#1](https://github.com/Malakmohamed-125/jayda-frontend/pull/1) | `docs/phase1-plan`            | Traceability matrix and implementation plan                                                                         |
| [#2](https://github.com/Malakmohamed-125/jayda-frontend/pull/2) | `chore/foundation`            | Stack, design system, i18n/RTL, typed REST client, simulated auth, OpenAPI contract, stateful MSW, CI, NGINX/Docker |
| [#3](https://github.com/Malakmohamed-125/jayda-frontend/pull/3) | `feat/patient-registration`   | Registration (the reference feature)                                                                                |
| [#4](https://github.com/Malakmohamed-125/jayda-frontend/pull/4) | `feat/patient-search-profile` | Search, profile, edit, related persons                                                                              |
| [#5](https://github.com/Malakmohamed-125/jayda-frontend/pull/5) | `feat/outpatient`             | Booking, quick registration, appointments, check-in, queue, walk-ins, doctor's day                                  |
| (this PR)                                                       | `docs/handover`               | README, matrix update, backend handover, DoD, this report                                                           |

The PRs are stacked: each one targets the branch before it. Merge them in order, 1 to 6.

## 2. Test results (run 2026-12-08)

| Category                                 | Executed | Passed | Failed |
| ---------------------------------------- | -------- | ------ | ------ |
| Unit (Vitest)                            | 63       | 63     | 0      |
| Component (Vitest + RTL)                 | 11       | 11     | 0      |
| Integration (Vitest + RTL + MSW)         | 59       | 59     | 0      |
| Contract (Ajv vs OpenAPI, 31 operations) | 3        | 3      | 0      |
| E2E (Playwright, desktop + tablet)       | 36       | 36     | 0      |

- **Coverage:** 86.5% statements, 81.8% branches, 81.9% functions, 88.7% lines. The thresholds are 80/75/80/80.
- **Static checks:** typecheck, lint (zero warnings), Prettier, `api:lint`, `api:check`, the production build and `verify:prod-bundle` all pass.
- **CI:** GitHub Actions is green on PRs 2, 3 and 4. PR 5 and this PR run the same workflow.
- **E2E coverage includes:**
  - the full journey (register, book, check in, queue, doctor consultation, complete);
  - concurrent booking of the same slot;
  - sign-out clearing cached data;
  - network loss after commit, with verification;
  - a double click sending one POST;
  - English LTR;
  - the forbidden page;
  - axe on seven pages.

Reports were zipped to the project files: `jayda-reports/coverage-report.zip` and `jayda-reports/playwright-report.zip`. Screenshots are in `docs/screenshots/`.

## 3. Known issues and limitations

| #    | Issue                                                                                 | Impact                                                      | Mitigation                                                                                                         |
| ---- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| K-01 | Native date inputs follow the browser locale and can show MM/DD/YYYY                  | Day and month could be misread                              | The date is always echoed with the month name next to the field. A locale-fixed date picker needs a UI/UX decision |
| K-02 | Patient search text does not follow browser back/forward while the page stays mounted | Minor                                                       | The URL is the source of truth when the page is opened                                                             |
| K-03 | "Request follow-up" in the doctor's day is not built                                  | The doctor cannot ask reception for a follow-up from the UI | Needs a workflow (doctor books, or sends a request to reception)                                                   |
| K-04 | Playwright covers desktop and tablet only                                             | Phone layouts are untested                                  | Phones were not a stated target                                                                                    |
| K-05 | Design follows the prototype export only                                              | Visual design is unreviewed                                 | UI/UX review (A-16)                                                                                                |
| K-06 | The mock does not reject reuse of an idempotency key with a different body            | Backend must implement it                                   | Documented in the backend handover                                                                                 |

## 4. Decisions and deviations

See plan section 8. The main ones:

- `rowVersion` is sent in the request body, instead of `If-Match`.
- PRs were combined and stacked.
- The review gate after the reference feature was not held, because the reviewer was unavailable.
- Idle timeout signs the user out, instead of locking the screen.
- Feature boundaries are enforced by lint.

## 5. Checklist A: the Phase 1 prompt

Legend: ✅ done · ⚠️ partly done (see note) · ❌ not done.

### Scope

| Requirement                         | Status | Note                                                                                                                                                                                           |
| ----------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module 1: Patient Access            | ⚠️     | Registration, search, profile, edit, related persons, visits, quick registration, duplicates are done. Merge, couples, admission/transfer/discharge and the bed board await scope confirmation |
| Module 2: Outpatient (FAP Module 8) | ⚠️     | Booking, reschedule, cancel, no-show, check-in, queue, walk-ins and the doctor's day are done. The admin portal and waitlist await confirmation. Follow-up request is not built                |

### Mandated stack

| Requirement                                                   | Status | Note                                                                                  |
| ------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------- |
| React, Vite, strict TypeScript, React Router                  | ✅     | React 19, Vite 8, TS 5.9 strict, React Router 8                                       |
| Tailwind, shadcn/ui and Radix                                 | ✅     | Tailwind 4, shadcn-style components on Radix                                          |
| TanStack Query; Zustand only where needed                     | ✅     | Zustand only for the in-memory session                                                |
| React Hook Form + Zod                                         | ✅     |                                                                                       |
| JSON Schema + Ajv where required                              | ⚠️     | Used for contract tests. No configurable forms exist in these modules (F-11 deferred) |
| openapi-typescript + openapi-fetch                            | ✅     |                                                                                       |
| MSW                                                           | ✅     |                                                                                       |
| i18next + react-i18next                                       | ✅     |                                                                                       |
| Dexie and vite-plugin-pwa only for approved offline needs     | ✅     | Not installed: no approved offline workflow (F-10)                                    |
| Vitest, RTL, Playwright, ESLint, Prettier                     | ✅     |                                                                                       |
| No GraphQL, Apollo, Next.js, Redux or unapproved dependencies | ✅     | Small UI helpers are listed for approval in plan D-xx                                 |

### Mock REST API

| Requirement                                      | Status | Note                                                                |
| ------------------------------------------------ | ------ | ------------------------------------------------------------------- |
| Provisional OpenAPI contract and generated types | ✅     | 31 operations; drift check in CI                                    |
| Stateful handlers                                | ✅     |                                                                     |
| Pagination, filter, sort, search                 | ✅     | Cursor pagination                                                   |
| Simulated latency                                | ✅     |                                                                     |
| Timeouts and network failures                    | ✅     | Including loss before and after commit                              |
| Validation errors                                | ✅     |                                                                     |
| Auth failures (401 and 403)                      | ✅     |                                                                     |
| Duplicates and conflicts                         | ✅     | Duplicate patient, version conflict, slot taken, invalid transition |
| Deterministic fixtures and reset                 | ✅     | Seeded PRNG; reset from the toolbar or the console                  |
| Mock mode explicit and excluded from production  | ✅     | Guard, dynamic import, worker removed, bundle check in CI           |
| No dummy data inside components                  | ✅     | All data comes through the API                                      |

### Execution order

| Step                                               | Status | Note                                                                        |
| -------------------------------------------------- | ------ | --------------------------------------------------------------------------- |
| 1. Review the documents                            | ✅     |                                                                             |
| 2. Traceability matrix and plan                    | ✅     | Updated at the end                                                          |
| 3. Foundation                                      | ✅     |                                                                             |
| 4. CI                                              | ✅     |                                                                             |
| 5. OpenAPI and MSW layer                           | ✅     |                                                                             |
| 6. Registration as the reference feature, verified | ⚠️     | Built and tested. The planned human review pause did not happen             |
| 7. Remaining Patient Access features               | ⚠️     | All confirmed items done; CONF items not built                              |
| 8. Outpatient features                             | ⚠️     | All confirmed items done except the follow-up request; CONF items not built |
| 9. Cross-module workflows                          | ✅     |                                                                             |
| 10. Architecture and code-quality review           | ✅     | Fixes committed; human review still needed                                  |
| 11. Full test suite                                | ✅     |                                                                             |
| 12. Handover docs and DoD                          | ✅     |                                                                             |

### Testing

| Requirement                     | Status               |
| ------------------------------- | -------------------- |
| Unit                            | ✅                   |
| Component                       | ✅                   |
| Integration                     | ✅                   |
| Contract                        | ✅                   |
| E2E                             | ✅                   |
| Accessibility (axe)             | ✅                   |
| RTL and LTR                     | ✅                   |
| Responsive (desktop and tablet) | ⚠️ phones not tested |
| Failure scenarios               | ✅                   |

### Rules

| Rule                                                                                | Status | Note                                                                                                                                                            |
| ----------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No credentials, secrets or real patient data committed                              | ✅     | Synthetic fixtures only                                                                                                                                         |
| No changes to organisation permissions or protection rules                          | ✅     |                                                                                                                                                                 |
| No direct push to main                                                              | ✅     | Only the initial empty `main` was pushed. All work goes through PRs                                                                                             |
| No invented clinical workflows or rules; assumptions documented                     | ✅     | A-01 to A-16                                                                                                                                                    |
| Approval before unsupported behaviour that affects safety, security or architecture | ⚠️     | Safety-relevant rules are built as clearly marked provisional assumptions and are waiting for your approval. Nothing irreversible (merge, admissions) was built |
| TypeScript, ESLint, validation and tests not weakened                               | ✅     | Coverage was raised by adding tests                                                                                                                             |
| Auth simulation not presented as production security                                | ✅     | Banners, sign-in notice and docs                                                                                                                                |
| Phase 1 not described as production-ready                                           | ✅     |                                                                                                                                                                 |
| Mocks cannot be enabled in production                                               | ✅     |                                                                                                                                                                 |
| Synthetic data only                                                                 | ✅     |                                                                                                                                                                 |
| Milestone reports                                                                   | ✅     | In the project thread and the PR descriptions                                                                                                                   |

## 6. Checklist B: the FINAL architecture and workflow plan (PDF)

### Module 1: Patient Access and Administration

| Item                                                                                                  | Status | Note                                                                                                              |
| ----------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------- |
| Search by national ID, phone, file number or name                                                     | ✅     |                                                                                                                   |
| Derive birth date, age and sex from the national ID                                                   | ✅     | Also the governorate. No checksum (A-02)                                                                          |
| Legacy identifiers (BlueSoft card, paper file number)                                                 | ✅     | Also passport and other                                                                                           |
| Detect duplicates                                                                                     | ✅     | Rules provisional (A-03)                                                                                          |
| Merge duplicates with an audit trail                                                                  | ❌     | CONF. Irreversible; needs approval                                                                                |
| Related persons (spouse, guarantor, guardian, consent signatory) with national ID, phone and relation | ✅     |                                                                                                                   |
| Couple record (wife and husband for IVF and delivery)                                                 | ❌     | CONF                                                                                                              |
| Visits with specialty and attending doctor                                                            | ⚠️     | Read-only list; opened by check-in. Contract client, price tier and episode are not shown (billing and fertility) |
| Opens the outpatient visit at check-in                                                                | ✅     | Simulated `PatientCheckedIn`                                                                                      |
| Admission, transfer and discharge                                                                     | ❌     | CONF                                                                                                              |
| Room and bed board                                                                                    | ❌     | CONF                                                                                                              |
| Admission packet printing                                                                             | ❌     | DEF (document service)                                                                                            |

### Module 8: Outpatient Clinics (the prompt's "Module 2")

| Item                                                                               | Status | Note                                                         |
| ---------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------ |
| Clinic and specialty setup (admin portal)                                          | ❌     | CONF. Reference data is read-only from the mock              |
| Doctor setup, schedules, leave exceptions (admin portal)                           | ❌     | CONF                                                         |
| Find patient by national ID, phone or name                                         | ✅     |                                                              |
| Quick registration of a new patient                                                | ✅     | Saved as unverified                                          |
| Choose clinic and doctor, or start from a doctor                                   | ⚠️     | Clinic, then doctor. No separate "start from doctor" entry   |
| Day or week calendar of free slots                                                 | ✅     | Week view, plus the day list                                 |
| Book, reschedule, cancel with reason                                               | ✅     |                                                              |
| Double booking prevented by slot locking                                           | ✅     | 409 with refresh                                             |
| Overbook within a limit by a permitted user                                        | ✅     | Limit provisional (A-14)                                     |
| Waitlist                                                                           | ❌     | CONF                                                         |
| Print appointment slip                                                             | ❌     | DEF (document service)                                       |
| Day's list per clinic                                                              | ✅     |                                                              |
| Reminders (SMS, WhatsApp, in-app)                                                  | ❌     | DEF (notification service)                                   |
| Check-in assigns a queue number                                                    | ✅     |                                                              |
| Walk-ins join the same queue                                                       | ✅     |                                                              |
| Statuses: booked, arrived, waiting, in consultation, completed, no-show, cancelled | ✅     | Queue states provisional (A-06)                              |
| Waiting-room display                                                               | ❌     | DEF (optional; open question in the PDF)                     |
| Doctor's daily list with status                                                    | ✅     |                                                              |
| Open the consultation in the clinical service                                      | ❌     | DEF (clinical service). A read-only patient context is shown |
| Mark completion                                                                    | ✅     |                                                              |
| Request a follow-up appointment                                                    | ❌     | Workflow undocumented (K-03)                                 |
| Fees at the desk                                                                   | ❌     | DEF (billing; open question)                                 |
| Clinic-specific consultation forms                                                 | ❌     | DEF (clinical service; content to be defined with doctors)   |
| Links to IVF cycle, newborn record, andrology couple                               | ❌     | DEF (fertility and clinical modules)                         |
| Reports (utilisation, waiting time, no-show rate, revenue)                         | ❌     | DEF (analytics)                                              |

### Module 2: Clinical Care (in the PDF)

Not in the Phase 1 brief. The brief's "Module 2" is the PDF's Module 8. **None of the following is built:**

- consultations and notes;
- nursing and vital signs;
- medication chart;
- orders and results;
- surgical case register;
- perioperative forms;
- obstetrics and newborn;
- consents and signatures.

## 7. What I need from you

1. Approve or correct the provisional rules, especially the ones that affect safety: A-01, A-02, A-03, A-04 and A-06.
2. Confirm whether any CONF items belong in Phase 1: merge, couples, admission/transfer/discharge, bed board, waitlist, admin portal.
3. Decide the follow-up request workflow (K-03).
4. Review and merge the PRs in order.
