# Backend handover (mock to real REST)

Status: **provisional**. Everything here describes the contract that the Phase 1 frontend was built and tested against with MSW mocks. None of it is a final backend decision.

- Contract: `src/contracts/openapi.provisional.yaml` (OpenAPI 3.1, 31 operations; `npm run api:lint` passes).
- Generated types: `src/generated/openapi/api-types.ts` (`npm run api:generate`; CI fails if the file drifts from the contract).
- Mock implementation: `src/mocks/handlers/*`. It is stateful and enforces permissions, idempotency, row versions and state rules.
- Conformance: `src/test/contract/mock-api.contract.test.ts` sends at least one request to every operation and validates each request and response against the contract with Ajv.

## Conventions the frontend relies on

| Topic              | Convention                                                                                                                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base path          | Same origin `/api`, operations under `/v1`                                                                                                                                                                                                                                         |
| Errors             | RFC 9457 `application/problem+json` with `code` (see `ErrorCode`), optional `errors[]` (`field`, `code`), `duplicates[]`, `requestId`. The UI never shows `detail` text from the server                                                                                            |
| Correlation        | Client sends `X-Correlation-Id` (UUID) on every request; server echoes it and puts `requestId` in problems                                                                                                                                                                         |
| Language           | Client sends `Accept-Language: ar` or `en`                                                                                                                                                                                                                                         |
| Idempotency        | Every POST that creates or changes state sends `Idempotency-Key` (UUID). The same key must replay the original response (the mock adds `Idempotent-Replayed: true`). Expected but **not simulated**: the same key with a different body should return 409 `IDEMPOTENCY_KEY_REUSED` |
| Lost responses     | `GET /v1/operations/{idempotencyKey}` returns `{status: completed/failed/in_progress, httpStatus, resourceType, resourceId}`, or 404 when the key was never received. The UI uses it to decide between "already applied" and "safe to resend"                                      |
| Optimistic locking | `rowVersion` (integer) in the request body; a stale version returns 409 `VERSION_CONFLICT`                                                                                                                                                                                         |
| Pagination         | Cursor: `?cursor=&limit=`, response `{items, nextCursor, total}`                                                                                                                                                                                                                   |
| Times              | ISO 8601 UTC on the wire; the UI displays them in Africa/Cairo. Calendar dates are `YYYY-MM-DD`                                                                                                                                                                                    |
| Auth               | Simulated: `POST /v1/auth/session {username}` starts a server-side session (no password, no token in the browser); `GET /v1/auth/session` returns `{user, permissions[], expiresAt, simulated}`. A 401 on any call signs the user out of the UI                                    |

## Endpoint inventory

| Method | Path                                                     | Operation               | Parameters                                      | Body                   | Responses                    |
| ------ | -------------------------------------------------------- | ----------------------- | ----------------------------------------------- | ---------------------- | ---------------------------- |
| GET    | `/v1/auth/session`                                       | getSession              | —                                               | —                      | 200, 401                     |
| POST   | `/v1/auth/session`                                       | signIn                  | —                                               | SignInRequest          | 200, 401                     |
| DELETE | `/v1/auth/session`                                       | signOut                 | —                                               | —                      | 204, 401                     |
| GET    | `/v1/patients`                                           | searchPatients          | q, status, sex, sort, Cursor, Limit             | —                      | 200, 400, 401, 403           |
| POST   | `/v1/patients`                                           | registerPatient         | IdempotencyKey                                  | PatientCreate          | 201, 400, 401, 403, 409, 500 |
| POST   | `/v1/patients/duplicate-check`                           | checkPatientDuplicates  | —                                               | DuplicateCheckRequest  | 200, 400, 401, 403           |
| GET    | `/v1/patients/{patientId}`                               | getPatient              | PatientId                                       | —                      | 200, 401, 403, 404           |
| PATCH  | `/v1/patients/{patientId}`                               | updatePatient           | PatientId                                       | PatientUpdate          | 200, 400, 401, 403, 404, 409 |
| GET    | `/v1/patients/{patientId}/related-persons`               | listRelatedPersons      | PatientId                                       | —                      | 200, 401, 403, 404           |
| POST   | `/v1/patients/{patientId}/related-persons`               | addRelatedPerson        | PatientId, IdempotencyKey                       | RelatedPersonInput     | 201, 400, 401, 403, 404      |
| PATCH  | `/v1/patients/{patientId}/related-persons/{personId}`    | updateRelatedPerson     | PatientId, personId                             | RelatedPersonUpdate    | 200, 400, 403, 404, 409      |
| DELETE | `/v1/patients/{patientId}/related-persons/{personId}`    | removeRelatedPerson     | PatientId, personId                             | —                      | 204, 403, 404                |
| GET    | `/v1/patients/{patientId}/visits`                        | listPatientVisits       | PatientId                                       | —                      | 200, 403, 404                |
| GET    | `/v1/patients/{patientId}/appointments`                  | listPatientAppointments | PatientId                                       | —                      | 200, 403, 404                |
| GET    | `/v1/outpatient/specialties`                             | listSpecialties         | —                                               | —                      | 200, 401                     |
| GET    | `/v1/outpatient/clinics`                                 | listClinics             | specialtyId                                     | —                      | 200, 401                     |
| GET    | `/v1/outpatient/doctors`                                 | listDoctors             | clinicId                                        | —                      | 200, 401                     |
| GET    | `/v1/outpatient/appointment-types`                       | listAppointmentTypes    | —                                               | —                      | 200, 401                     |
| GET    | `/v1/outpatient/slots`                                   | listSlots               | clinicId, doctorId, from, to                    | —                      | 200, 400, 401                |
| GET    | `/v1/outpatient/appointments`                            | listAppointments        | date, clinicId, doctorId, status, Cursor, Limit | —                      | 200, 400, 401, 403           |
| POST   | `/v1/outpatient/appointments`                            | bookAppointment         | IdempotencyKey                                  | AppointmentCreate      | 201, 400, 401, 403, 409, 422 |
| GET    | `/v1/outpatient/appointments/{appointmentId}`            | getAppointment          | AppointmentId                                   | —                      | 200, 403, 404                |
| POST   | `/v1/outpatient/appointments/{appointmentId}/reschedule` | rescheduleAppointment   | AppointmentId, IdempotencyKey                   | RescheduleRequest      | 200, 400, 403, 404, 409      |
| POST   | `/v1/outpatient/appointments/{appointmentId}/cancel`     | cancelAppointment       | AppointmentId, IdempotencyKey                   | CancelRequest          | 200, 400, 403, 404, 409      |
| POST   | `/v1/outpatient/appointments/{appointmentId}/no-show`    | markNoShow              | AppointmentId, IdempotencyKey                   | RowVersionRequest      | 200, 403, 404, 409           |
| POST   | `/v1/outpatient/appointments/{appointmentId}/check-in`   | checkInAppointment      | AppointmentId, IdempotencyKey                   | CheckInRequest         | 200, 400, 403, 404, 409, 422 |
| GET    | `/v1/outpatient/queue`                                   | listQueue               | date, clinicId, doctorId, state                 | —                      | 200, 401, 403                |
| POST   | `/v1/outpatient/queue/walk-ins`                          | addWalkIn               | IdempotencyKey                                  | WalkInRequest          | 201, 400, 403, 409, 422      |
| POST   | `/v1/outpatient/queue/{queueEntryId}/transitions`        | transitionQueueEntry    | queueEntryId, IdempotencyKey                    | QueueTransitionRequest | 200, 400, 403, 404, 409      |
| GET    | `/v1/outpatient/doctors/me/day`                          | getMyDay                | date                                            | —                      | 200, 401, 403                |
| GET    | `/v1/operations/{idempotencyKey}`                        | getOperation            | idempotencyKey                                  | —                      | 200, 404                     |

All operations also declare a `default` problem response.

## Permissions enforced by the mock (provisional, A-05)

| Permission               | Operations                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| _(signed in)_            | reference data (specialties, clinics, doctors, appointment types), `GET /v1/operations/{key}` |
| `patient.read`           | search, get patient, related persons list, visits                                             |
| `patient.register`       | register, duplicate check                                                                     |
| `patient.update`         | PATCH patient                                                                                 |
| `patient.related.write`  | add, update, remove related person                                                            |
| `appointment.read`       | appointments list and detail, slots, a patient's appointments                                 |
| `appointment.book`       | book                                                                                          |
| `appointment.reschedule` | reschedule                                                                                    |
| `appointment.cancel`     | cancel, **no-show** (no separate permission was defined)                                      |
| `appointment.overbook`   | booking into a full slot within `overbookRemaining`                                           |
| `queue.read`             | queue                                                                                         |
| `queue.checkin`          | check-in, walk-in                                                                             |
| `queue.transition`       | queue transitions                                                                             |
| `doctor.daylist.read`    | `GET /v1/outpatient/doctors/me/day` (also requires the user to be linked to a doctor)         |

## Business rules simulated by the mock (all provisional)

| Rule                    | Mock behaviour                                                                                                                                                                                                                                | Assumption                |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Required patient fields | `fullNameAr`, `birthDate`, `sex`, `nationality`, `phone`; national ID optional                                                                                                                                                                | A-01                      |
| National ID             | 14 digits, century 2/3, valid past date, known governorate; no checksum                                                                                                                                                                       | A-02                      |
| Duplicates              | Same national ID blocks (409 `DUPLICATE_PATIENT`, severity `block`). Same first two name tokens with same phone or same birth date warns (`warn`); registering needs `duplicateOverride {confirmed, candidateIds}`, which is stored for audit | A-03                      |
| Verification            | `verificationStatus` `verified` or `unverified`; check-in and walk-in return 422 `IDENTITY_NOT_VERIFIED` for unverified patients and require `identityVerified: true` in the body                                                             | A-04                      |
| Queue                   | waiting → called / left; called → in_consultation / waiting / left; in_consultation → done; appointment mirrors start (in_consultation) and finish (completed)                                                                                | A-06                      |
| Cancel                  | `reasonCode` + free text (3 to 250 chars); only `booked` appointments                                                                                                                                                                         | A-07                      |
| No-show                 | only `booked` appointments whose start time has passed                                                                                                                                                                                        | provisional               |
| Slots                   | generated 14 days ahead from weekly templates; capacity 1; `overbookRemaining` from `maxOverbook` (2)                                                                                                                                         | A-12, A-14                |
| Check-in                | same-day appointments only; assigns the next queue number per clinic, doctor and day; opens an outpatient visit                                                                                                                               | FAP B3 `PatientCheckedIn` |
| MRN                     | `J-` + 6 digits, opaque to the UI                                                                                                                                                                                                             | A-10                      |

## Questions for the backend team

| #    | Question                                                                                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-01 | Confirm the identity provider and session model (ARCH proposes Keycloak/OIDC; FAP B6 shows a custom identity service). The UI only needs `GET session` with permissions and a 401 on expiry |
| B-02 | Final permission codes and role matrix (A-05). Is no-show its own permission?                                                                                                               |
| B-03 | Optimistic locking: `rowVersion` in the body (as built) or `If-Match`/ETag?                                                                                                                 |
| B-04 | Idempotency retention period and the exact `/operations/{key}` contract                                                                                                                     |
| B-05 | Duplicate-detection rules, and where the override audit is stored (A-03)                                                                                                                    |
| B-06 | Does the backend enforce "verified identity before check-in", or does reception verify at the desk (A-04)?                                                                                  |
| B-07 | Queue and appointment state machines (A-06) and who may move each state                                                                                                                     |
| B-08 | Is `patientVerificationStatus` on appointments kept in sync by events (as simulated)?                                                                                                       |
| B-09 | Slot capacity, overbook limits and how schedules and exceptions are configured (admin portal OP-22 is not built)                                                                            |
| B-10 | Time zone handling for "today" on the server (the UI uses Africa/Cairo)                                                                                                                     |
| B-11 | Error code list: the UI maps codes in `errors.codes.*`; any new code falls back to a generic message                                                                                        |
| B-12 | Rate limits and payload size limits                                                                                                                                                         |

## Differences from the original plan

See section 8 of `docs/phase1/02-implementation-plan.md`.

## Clinical Care endpoints (Module 2, provisional)

Added on 2026-12-08 with the Clinical Care screens. Same conventions as above: problem+json errors, `Idempotency-Key` on every write, `rowVersion` for optimistic concurrency, and `GET /v1/operations/{key}` to verify a write whose response was lost. Every rule the mock simulates is provisional (C-xx in `docs/clinical-care/01-requirements-and-slice-plan.md`).

| Method | Path                                                                   | Operation                 | Body                  | Responses                                  |
| ------ | ---------------------------------------------------------------------- | ------------------------- | --------------------- | ------------------------------------------ |
| GET    | `/v1/clinical/reference`                                               | getClinicalReference      | —                     | 200, 401, default                          |
| GET    | `/v1/clinical/icd10`                                                   | searchIcd10               | —                     | 200, 400, 401, default                     |
| GET    | `/v1/clinical/encounters`                                              | listEncounters            | —                     | 200, 401, 403, default                     |
| POST   | `/v1/clinical/encounters`                                              | startEncounter            | EncounterStart        | 201, 400, 401, 403, 404, 409, 422, default |
| GET    | `/v1/clinical/encounters/{encounterId}`                                | getEncounter              | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/clinical/encounters/{encounterId}/complete`                       | completeEncounter         | RowVersionOnly        | 200, 401, 403, 404, 409, default           |
| GET    | `/v1/clinical/encounters/{encounterId}/notes`                          | listNotes                 | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/clinical/encounters/{encounterId}/notes`                          | createNote                | NoteCreate            | 201, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/notes/{noteId}/amend`                                    | amendNote                 | NoteAmend             | 201, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/notes/{noteId}/entered-in-error`                         | markNoteEnteredInError    | NoteErrorMark         | 200, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/patients/{patientId}/clinical-summary`                            | getClinicalSummary        | —                     | 200, 401, 403, 404, default                |
| GET    | `/v1/patients/{patientId}/history`                                     | listHistory               | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/patients/{patientId}/history`                                     | recordHistory             | HistoryCreate         | 201, 400, 401, 403, 404, default           |
| GET    | `/v1/patients/{patientId}/allergies`                                   | listAllergies             | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/patients/{patientId}/allergies`                                   | recordAllergy             | AllergyCreate         | 201, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/allergies/{allergyId}/status`                            | changeAllergyStatus       | StatusChange          | 200, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/patients/{patientId}/problems`                                    | listProblems              | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/patients/{patientId}/problems`                                    | recordProblem             | ProblemCreate         | 201, 400, 401, 403, 404, default           |
| POST   | `/v1/clinical/problems/{problemId}/status`                             | changeProblemStatus       | StatusChange          | 200, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/patients/{patientId}/vitals`                                      | listVitals                | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/clinical/encounters/{encounterId}/vitals`                         | recordVitals              | VitalCreate           | 201, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/clinical/encounters/{encounterId}/orders`                         | listEncounterOrders       | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/clinical/encounters/{encounterId}/orders`                         | createOrder               | OrderCreate           | 201, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/clinical/orders`                                                  | listOrders                | —                     | 200, 401, 403, default                     |
| POST   | `/v1/clinical/orders/{orderId}/result`                                 | enterResult               | ResultEntry           | 200, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/orders/{orderId}/cancel`                                 | cancelOrder               | ReasonedRowVersion    | 200, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/orders/{orderId}/acknowledge`                            | acknowledgeResult         | RowVersionOnly        | 200, 401, 403, 404, 409, default           |
| GET    | `/v1/clinical/encounters/{encounterId}/medication-chart`               | getMedicationChart        | —                     | 200, 400, 401, 403, 404, default           |
| POST   | `/v1/clinical/encounters/{encounterId}/medication-orders`              | createMedicationOrder     | MedicationOrderCreate | 201, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/medication-orders/{orderId}/stop`                        | stopMedicationOrder       | ReasonedRowVersion    | 200, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/administrations/{administrationId}/record`               | recordAdministration      | AdministrationRecord  | 200, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/medication-orders/{orderId}/prn-doses`                   | givePrnDose               | PrnDoseCreate         | 201, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/clinical/surgical-cases`                                          | listSurgicalCases         | —                     | 200, 401, 403, default                     |
| POST   | `/v1/clinical/surgical-cases`                                          | createSurgicalCase        | CaseCreate            | 201, 400, 401, 403, 404, default           |
| GET    | `/v1/clinical/surgical-cases/{caseId}`                                 | getSurgicalCase           | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/clinical/surgical-cases/{caseId}/milestones`                      | recordCaseMilestone       | CaseMilestoneRecord   | 200, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/surgical-cases/{caseId}/status`                          | changeCaseStatus          | CaseStatusChange      | 200, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/clinical/surgical-cases/{caseId}/counts`                          | getCountSheet             | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/clinical/surgical-cases/{caseId}/counts/lines`                    | addCountLine              | CountLineCreate       | 201, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/surgical-cases/{caseId}/counts/lines/{lineId}`           | updateCountLine           | CountLineUpdate       | 200, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/surgical-cases/{caseId}/counts/sign-off`                 | signOffCount              | CountSignOff          | 200, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/clinical/surgical-cases/{caseId}/pacu`                            | listPacuAssessments       | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/clinical/surgical-cases/{caseId}/pacu`                            | recordPacuAssessment      | PacuAssessmentCreate  | 201, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/patients/{patientId}/pregnancies`                                 | listPregnancies           | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/patients/{patientId}/pregnancies`                                 | createPregnancy           | PregnancyCreate       | 201, 400, 401, 403, 404, 409, 422, default |
| POST   | `/v1/clinical/pregnancies/{episodeId}/deliveries`                      | recordDelivery            | DeliveryCreate        | 201, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/clinical/form-templates`                                          | listFormTemplates         | —                     | 200, 401, default                          |
| GET    | `/v1/clinical/forms`                                                   | listForms                 | —                     | 200, 400, 401, 403, default                |
| POST   | `/v1/clinical/forms`                                                   | createForm                | FormCreate            | 201, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/clinical/forms/{formId}`                                          | getForm                   | —                     | 200, 401, 403, 404, default                |
| POST   | `/v1/clinical/forms/{formId}/draft`                                    | saveFormDraft             | FormDraftSave         | 200, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/forms/{formId}/signatures`                               | signForm                  | FormSign              | 201, 400, 401, 403, 404, 409, 422, default |
| GET    | `/v1/clinical/usage`                                                   | listItemUsage             | —                     | 200, 400, 401, 403, default                |
| POST   | `/v1/clinical/usage`                                                   | recordItemUsage           | UsageCreate           | 201, 400, 401, 403, 404, default           |
| POST   | `/v1/clinical/usage/{usageId}/reverse`                                 | reverseItemUsage          | UsageReverse          | 201, 400, 401, 403, 404, 409, default      |
| GET    | `/v1/clinical/encounters/{encounterId}/discharge`                      | getDischarge              | —                     | 200, 401, 403, 404, 409, default           |
| POST   | `/v1/clinical/encounters/{encounterId}/discharge/summary`              | saveDischargeSummary      | DischargeSummaryInput | 200, 400, 401, 403, 404, 409, default      |
| POST   | `/v1/clinical/encounters/{encounterId}/discharge/summary/sign`         | signDischargeSummary      | RowVersionOnly        | 200, 401, 403, 404, 409, 422, default      |
| POST   | `/v1/clinical/encounters/{encounterId}/discharge/clearance/{itemCode}` | checkClearanceItem        | —                     | 200, 401, 403, 404, 409, default           |
| POST   | `/v1/clinical/encounters/{encounterId}/discharge/complete`             | completeClinicalDischarge | —                     | 200, 401, 403, 404, 409, 422, default      |

### New error codes

| Code                         | When                                                                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `ENCOUNTER_CLOSED` (409)     | Writing to a completed encounter                                                                                       |
| `ALLERGY_WARNING` (409)      | Medication order matches an active allergy; `warnings[]` carries `{code, detail}`; resend with `allergyOverrideReason` |
| `COUNT_NOT_RECONCILED` (409) | Closure or count sign-off while the count is not reconciled; resend with `overrideReason`                              |
| `FORM_LOCKED` (409)          | Editing a form that has a signature, or signing a signed or superseded form                                            |
| `FORM_HASH_MISMATCH` (409)   | The signature's `payloadHash` is not the SHA-256 of the canonical JSON of the stored payload                           |
| `FORM_INCOMPLETE` (422)      | Signing a form whose payload fails its template's JSON Schema; `errors[]` lists the fields                             |
| `DISCHARGE_INCOMPLETE` (422) | Signing without a summary, or completing discharge with open checklist items                                           |

### Questions for the backend team (clinical)

1. Canonical JSON for `payloadHash`: the frontend sorts object keys recursively and drops `undefined`, then hashes UTF-8 with SHA-256 (`src/lib/clinical/canonical-hash.ts`). Please implement the same canonicalisation, or agree on RFC 8785.
2. Signature images are PNG data URLs inside the JSON body. A real service should store them as files and return a reference.
3. The allergy screen (C-32) should move to a drug knowledge source chosen by the hospital; the frontend only needs `409 ALLERGY_WARNING` with `warnings[]`.
4. Due-dose generation (frequency times, timezone Africa/Cairo) is done by the server in the mock; confirm the server owns it.
5. Reference data (`GET /v1/clinical/reference`) holds vital ranges, catalogues, frequencies, OR rooms, kits, clearance items and timing values; the frontend reads every clinical threshold from it.

## Admissions, beds, couples, merge and integration events (Module 1, provisional)

Added 2026-12-08. Rules are provisional (J-xx in `docs/patient-journey/01-patient-journey.md`); constraints and the permission matrix are in `docs/patient-journey/02-gap-analysis-and-build.md`.

| Method    | Path                                                                         | Permission                             | Notes                                                                                                                                          |
| --------- | ---------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| GET       | `/v1/admissions/reference`                                                   | `admission.read`                       | Contract clients and price tiers belong to billing; read-only here                                                                             |
| GET, POST | `/v1/admissions`                                                             | `admission.read`, `admission.manage`   | POST creates visit, admission, companions and first bed assignment in one transaction; publishes `PatientAdmitted`, `AdmissionPacketRequested` |
| GET       | `/v1/admissions/{id}`                                                        | `admission.read`                       |                                                                                                                                                |
| POST      | `/v1/admissions/{id}/transfer`                                               | `admission.manage`                     | Closes the open assignment, opens a new one; `PatientTransferred`                                                                              |
| POST      | `/v1/admissions/{id}/companions`, `/companions/{cid}/end`                    | `admission.manage`                     | Max three active companions                                                                                                                    |
| POST      | `/v1/admissions/{id}/packet`                                                 | `admission.manage`                     | Re-requests documents                                                                                                                          |
| POST      | `/v1/admissions/{id}/financial-clearance`                                    | `billing.clearance.simulate`           | **Testing only**; the real event comes from billing                                                                                            |
| POST      | `/v1/admissions/{id}/packet/prints`                                          | `admission.read`                       | 13 Dec. Records a print or reprint (who, when, documents, barcodes, reason). A print record, not a stored document: `storedDocumentId` is null |
| POST      | `/v1/admissions/{id}/exit`                                                   | `admission.manage`                     | Routine needs both clearances (422 `CLEARANCE_REQUIRED`); AMA and absconded need a reason                                                      |
| GET       | `/v1/beds`                                                                   | `admission.read`                       |                                                                                                                                                |
| POST      | `/v1/beds/{id}/status`                                                       | `bed.status.manage`                    | cleaning → vacant or out of service; out of service ↔ vacant                                                                                   |
| GET       | `/v1/patients/{id}/admissions`                                               | `admission.read`                       |                                                                                                                                                |
| GET       | `/v1/patients/{id}/couples`; POST `/v1/couples`; POST `/v1/couples/{id}/end` | `patient.read`, `patient.couple.write` | 409 `COUPLE_CONFLICT`                                                                                                                          |
| POST      | `/v1/patients/{id}/merge`; GET `/v1/patients/{id}/merges`                    | `patient.merge`, `patient.read`        | Irreversible; 409 `MERGE_NOT_ALLOWED`                                                                                                          |
| POST      | `/v1/patients/newborn-registrations`                                         | `patient.newborn.register`             | 409 `NEWBORN_ALREADY_REGISTERED`                                                                                                               |
| GET       | `/v1/integration/events`                                                     | `integration.events.read`              | Simulated outbox for testing; the real bus is a backend decision                                                                               |

New error codes: `BED_NOT_AVAILABLE`, `ACTIVE_ADMISSION_EXISTS`, `CLEARANCE_REQUIRED`, `MERGE_NOT_ALLOWED`, `COUPLE_CONFLICT`, `NEWBORN_ALREADY_REGISTERED`.

Events (producer → consumers): `PatientCheckedIn` (8 → 1), `ConsultationStarted` / `ConsultationCompleted` (2 → 8), `PatientAdmitted` (1 → 2, 5), `AdmissionPacketRequested` (1 → documents), `PatientTransferred` (1 → 2, 5), `ClinicalDischargeCompleted` (2 → 1, 5), `AccountCleared` (5 → 1; renamed 13 Dec, payload `AccountClearedEvent`), `PatientDischarged` (1 → 2, 5), `ItemUsageRecorded` / `ItemUsageReversed` (2 → 4), `DocumentRenderRequested` (2 → documents), `CoupleLinked` (1 → 3, 2), `NewbornRegistered` (1 → 2), `PatientsMerged` (1 → all).

Questions: which message bus and delivery guarantee; whether Module 2 or Module 1 owns the encounter-creation step on admission (the mock does it synchronously); bed layout source; who may merge; whether a newborn sex of "undetermined" may be registered.

## 13 Dec additions (Module 1 and 2 gap completion)

Full list, statuses and open questions: `docs/phase1-review/06-module1-2-gap-completion.md`.

| Method | Path                                                      | Permission                                                                | Notes                                                                                                |
| ------ | --------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| POST   | `/v1/clinical/files`                                      | `clinical.result.write` (result), `clinical.obstetrics.write` (footprint) | multipart; type and size from `ClinicalReference.fileRules`; 400 `type_not_allowed` / `too_large`    |
| GET    | `/v1/clinical/files/{fileId}/content`                     | `clinical.read`                                                           | bytes for preview and download; the mock answers 410 `FILE_CONTENT_UNAVAILABLE` after a reload       |
| POST   | `/v1/clinical/newborns/{newbornId}/footprints`            | `clinical.obstetrics.write`                                               | attaches an uploaded image to one foot of one newborn; an image is never reused                      |
| GET    | `/v1/clinical/surgical-cases/{caseId}/safety-check?step=` | `clinical.read`                                                           | `in_or` (consent, pre-op checklist, pre-anesthesia signed) or `finish` (latest Aldrete vs threshold) |

Changed: the `inOr` milestone and `status {to: done}` answer 409 `SAFETY_CHECK_FAILED` with `warnings[]` unless `overrideReason` (3+ characters) is sent; every override, including the closure count override, is appended to `SurgicalCase.safetyOverrides`. `SurgicalCase` also carries `lastPacuAssessedAt` and `lastAldreteTotal`, and `GET /v1/clinical/surgical-cases` accepts `status`. `Clearance` carries `source` and `sourceEventId`; `PatientAdmitted`, `PatientTransferred` and `PatientDischarged` have typed payloads with `BedRef` (room type and `roomPriceTierCode`, no prices).
