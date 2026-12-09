# Implementation plan, folder structure, API inventory and task breakdown (round 2)

Version 0.1, 2026-12-09. Builds on `docs/phase1/02-implementation-plan.md` (decisions D-xx, assumptions A-01 to A-16) and `docs/handover/backend-handover.md` (full endpoint inventory). Only changes are listed here.

## 1. Approach

The shared foundation and the reference feature (patient registration) already exist and pass all checks. This round does not rebuild them. It:

1. fixes the red CI on `main`;
2. applies the change-log requirements (CL-01 to CL-17) that are missing from this repository, starting with patient registration so the reference feature carries the new rules first;
3. reorganizes the UI around the hospital workflow (UX-01 to UX-08);
4. re-runs the whole Phase 1 test suite and updates the RTM, DoD and handover documents.

Each step is a separate branch and pull request, with tests, so it can be reviewed on its own.

## 2. Folder structure

Unchanged (ARCH section 24, enforced by ESLint boundaries). New files land here:

```
src/
  app/
    layouts/nav-items.ts            regrouped by work area (UX-04)
    pages/today/                    role-based Today page and its sections (UX-01)
  components/
    forms/date-field.tsx            DD/MM/YYYY entry (CL-01)
    forms/submit-bar.tsx            disabled-until-valid submit with hint (CL-16)
    layout/patient-front-door.tsx   global find-or-register search (UX-02); uses patient-access/public.ts
    layout/page-frame.tsx           title, purpose line, breadcrumbs, primary action (UX-07)
  features/
    patient-access/
      components/journey-bar.tsx    patient journey and Next step (UX-03)
      components/delete-file-dialog.tsx, pages/deleted-patients-page.tsx   (CL-10, CL-13)
      schemas/patient.schema.ts     name scripts, required fields (CL-03, CL-04, CL-09)
      schemas/related-person.schema.ts  own national ID check (CL-12)
    outpatient/
      utils/clinic-eligibility.ts   sex and age rules (CL-07, CL-17)
  mocks/
    fixtures/reference.ts           prototype doctors (CL-06), clinic eligibility
    handlers/patients.ts            delete, restore, deleted list, 422 rules
docs/phase1-review/                 this review
```

## 3. API inventory changes (provisional)

All existing 111 operations stay. Additions and changes, all marked provisional in `openapi.provisional.yaml`:

| Change                                                                                                          | Why          | Errors                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/patients/{patientId}/delete` body `{ reason, rowVersion }` → Patient (status `deleted`)               | CL-10        | 403, 404, 409 `VERSION_CONFLICT`, 409 `PATIENT_HAS_UPCOMING_APPOINTMENTS`, 409 `PATIENT_HAS_OPEN_VISIT`, 422 reason required |
| `POST /v1/patients/{patientId}/restore` body `{ rowVersion }` → Patient                                         | CL-10        | 403, 404, 409                                                                                                                |
| `GET /v1/patients?status=deleted&sort=-deletedAt`                                                               | CL-13        | 403 without `patient.delete.read`                                                                                            |
| `Patient`: `status` adds `deleted`; adds `deletedAt`, `deletedBy`, `deleteReason`                               | CL-10        | —                                                                                                                            |
| `PatientCreate` / `PatientUpdate`: `nationalId`, `fullNameEn`, `email` required (exceptions pending decision 3) | CL-04, CL-09 | 422 `VALIDATION_FAILED` with field paths                                                                                     |
| Name script rules: `fullNameAr` Arabic letters, `fullNameEn` Latin letters                                      | CL-03        | 422 field errors                                                                                                             |
| `POST /v1/files` (multipart) → `{ fileId }`; `PatientIdentifier.photoFileId` optional                           | CL-05        | 413, 415, 422                                                                                                                |
| `RelatedPerson` create/update: national ID must differ from the patient's                                       | CL-12        | 422 `SAME_AS_PATIENT`                                                                                                        |
| `Clinic.eligibility` `{ sex?: 'female' \| 'male', maxAgeYears?: number }`                                       | CL-07        | Booking, reschedule, walk-in: 422 `CLINIC_NOT_ELIGIBLE` with `reason` (`sex`, `age`)                                         |
| Permissions: `patient.delete`, `patient.restore`, `patient.delete.read`                                         | CL-10, CL-13 | —                                                                                                                            |

No new endpoints are needed for the UI reorganization; the Today page uses existing list endpoints with filters.

## 4. Task breakdown

| #   | Task                                                                                                                        | Branch                               | Tests                                              | Blocked by                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------- | --------------------------------------------- |
| T1  | Fix flaky search test; review docs; RTM delta                                                                               | `docs/phase1-review-and-ui-workflow` | Full Vitest + E2E                                  | —                                             |
| T2  | Shared `DateField` and DD/MM/YYYY formatting (CL-01)                                                                        | `feat/cl-dates-and-forms`            | Unit (parse/format), component, E2E date entry     | —                                             |
| T3  | Shared `SubmitBar` disabled-until-valid with hint (CL-16), rolled out to all forms                                          | `feat/cl-dates-and-forms`            | Component per form, axe                            | —                                             |
| T4  | Registration rules: name scripts, required English name, e-mail, national ID (CL-03, CL-04, CL-09); mock 422                | `feat/cl-registration-rules`         | Schema unit, integration, contract, E2E            | Decision 3 for exceptions only                |
| T5  | Related person own-ID rule (CL-12)                                                                                          | `feat/cl-registration-rules`         | Schema unit, integration                           | —                                             |
| T6  | Identifier photo, file or camera, optional (CL-05)                                                                          | `feat/cl-identifier-photo`           | Component, integration, contract                   | Decision 6 for storage (frontend can proceed) |
| T7  | Soft delete, restore, Deleted files page (CL-10, CL-13)                                                                     | `feat/cl-delete-file`                | Integration (blocked cases), contract, E2E         | Decision 4 for roles                          |
| T8  | Prototype doctors, clinic eligibility, hidden doctors and slots (CL-06, CL-07, CL-17)                                       | `feat/cl-clinic-eligibility`         | Unit, integration (book, reschedule, walk-in), E2E | —                                             |
| T9  | Newest-first check, spouse link, 5 companions (CL-08, CL-14, CL-15)                                                         | `feat/cl-registration-rules`         | Integration                                        | —                                             |
| T10 | Sidebar regroup + Today page (UX-01, UX-04)                                                                                 | `feat/ux-today-and-nav`              | Component per role, E2E, axe                       | —                                             |
| T11 | Front door search with prefilled registration (UX-02)                                                                       | `feat/ux-front-door`                 | Component, E2E                                     | —                                             |
| T12 | Patient journey bar, Next step, tab regroup, single entry points (UX-03, UX-06)                                             | `feat/ux-patient-hub`                | Unit (journey state), component, E2E               | —                                             |
| T13 | Next-step panels and page frame (UX-05, UX-07)                                                                              | `feat/ux-next-steps`                 | Component, E2E                                     | —                                             |
| T14 | Cross-module E2E rewritten on the new navigation; full suite; coverage; screenshots; RTM, DoD, handover, completion reports | `docs/phase1-round2-handover`        | Everything                                         | T2 to T13                                     |

## 5. Definition of Done for this round

Same as `docs/handover/definition-of-done.md` (CHK H), re-measured at T14: typecheck, lint, format, all Vitest projects with coverage thresholds, contract tests on every operation, Playwright desktop and tablet with axe in Arabic and English, production build with the bundle check, green CI on the PR, and updated documents. Phase 1 completion is still not clinical production readiness.
