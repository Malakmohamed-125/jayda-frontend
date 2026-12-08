# Jayda HIS Frontend, Phase 1: Requirements Traceability Matrix

Version 0.2 (provisional), 2026-12-08: statuses and implementation columns updated at the end of Phase 1. Phase 1 is **mock-ready only**: no real backend, no clinical production readiness.

## Sources

| Key | Document |
| --- | --- |
| **FAP** | *Jayda FINAL architecture and workflow plan* (21 pp). B2 modules, B3 services and events, B6 schema, B7 API and UI plan. **Source of truth for scope.** |
| **ARCH** | *Jayda Frontend Architecture, REST Only* (10 pp). Stack, rules and folder structure. |
| **CHK** | *Jayda Frontend Phase 1 Checklist + GitHub* (25 pp). Sections 01 to 25, E (module lists), G (test matrix), H (DoD), M (GitHub). |
| **PF** | *Jayda patient file and current system* (34 scanned pp). Paper forms plus BlueSoft screenshots. Page 24 shows the legacy reception field set. |
| **UI** | `remix-jayda-his` AI Studio prototype export. This is the only UI/UX reference supplied, so it is used as the visual design reference. There is no Figma file. |

## Module naming

The brief's **Module 1 (Patient Access)** maps to **FAP Module 1, Patient Access and Administration**. The brief's **Module 2 (Outpatient)** maps to **FAP Module 8, Outpatient Clinics**. FAP's "Module 2" is Clinical Care, which is **not** in scope.

An older draft embedded in the UI export (Part B v2) put outpatient reception inside Module 1. The FINAL plan moves booking, schedules and the queue to Module 8, and FAP wins.

## Status legend

- **IN**: in Phase 1 scope and documented well enough to build (with provisional contract).
- **IN-P**: in scope, but a business rule is missing. It is built behind a clearly labelled provisional assumption (see the A-xx list in the plan) and needs confirmation.
- **CONF**: documented in FAP but not confirmed as assigned for Phase 1. It is not built until Malak or the tech lead confirms.
- **DEF**: deferred. It belongs to another service or phase, or needs security/clinical approval.

## Module 1: Patient Access

| ID | Requirement | Source | Status | Frontend implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| PA-01 | Register a patient in the master index | FAP B2 M1; CHK E "Registration page"; CHK D | IN | `/patients/new` `PatientRegistrationPage`; `POST /v1/patients` | schema unit, form component, integration, E2E |
| PA-02 | Demographic fields: names AR/EN, national ID, birth date, sex, nationality, religion, marital status, blood group, phone, WhatsApp, email, address, governorate, occupation, referral source | FAP B6 `patient`; PF p.24 | IN-P (required-ness provisional, A-01) | `patient.schema.ts` | unit |
| PA-03 | Derive birth date, age and sex from the 14-digit Egyptian national ID | FAP B2 M1 | IN-P (checksum not documented, A-02) | `lib/validation/egyptian-national-id.ts` | unit |
| PA-04 | Legacy identifiers: BlueSoft card, paper file number, passport, other (unique per system) | FAP B2, B6 `patient_identifier` | IN | identifiers section of the form and profile | unit, component |
| PA-05 | Duplicate detection feedback at registration | FAP B2; CHK E, G | IN-P (match rules undocumented, A-03) | `POST /v1/patients/duplicate-check` plus 409 `DUPLICATE_PATIENT` | integration, E2E |
| PA-06 | Patient identifier (MRN) display after confirmed registration | CHK E | IN (MRN is server-generated) | confirmation panel | E2E |
| PA-07 | Patient list with search by national ID, phone, file number or name | FAP B2; CHK E | IN | `/patients` `PatientSearchPage`; `GET /v1/patients` | integration, E2E |
| PA-08 | Approved filters, sorting and pagination | CHK E, 06, 15 | IN-P (filter set provisional: status, sex; cursor pagination per FAP B7) | URL search params | integration |
| PA-09 | Patient profile | CHK E | IN | `/patients/:patientId` | component, E2E |
| PA-10 | Edit demographics with optimistic locking (`row_version`, 409 conflict) | CHK E; FAP B6 conventions | IN | `/patients/:patientId/edit`; `PATCH /v1/patients/{id}` with `rowVersion` in the body (replaces the planned `If-Match`) | integration, E2E |
| PA-11 | Identity verification before sensitive actions (show name, MRN, NID, DOB banner; explicit confirm) | CHK E, 14 | IN-P (exact verification steps undocumented, A-04) | `PatientIdentityBanner` on profile and edit; identity-verified checkbox at registration and edit; explicit identity confirmation at check-in and walk-in. Deviation: editing does not ask for a separate confirmation | integration, E2E |
| PA-12 | Related persons: spouse, guarantor, guardian, relative, consent signatory | FAP B2, B6 `related_person` | IN | profile tab plus `GET/POST/PATCH/DELETE /v1/patients/{id}/related-persons` | integration |
| PA-13 | Not-found and unauthorized record access | CHK E, 05, 12 | IN | route error states | integration, E2E |
| PA-14 | Quick registration from booking (name + phone, marked **unverified**, completed at check-in) | FAP B3 outpatient fallback | IN | `QuickRegisterDialog` inside the booking and walk-in patient picker; `POST /v1/patients` with `verificationStatus=unverified`; duplicates offer the existing record | integration |
| PA-15 | Visit list on profile (outpatient visit opened at check-in) | FAP B2 Visits; B3 `PatientCheckedIn` | IN (read-only) | `GET /v1/patients/{id}/visits` | integration |
| PA-16 | Duplicate **merge** with full audit trail | FAP B2 | CONF (irreversible identity action, needs approval and permission definition) | none | none |
| PA-17 | Couple record (wife and husband link for IVF and delivery) | FAP B2, B6 `couple` | CONF | none | none |
| PA-18 | Admission, transfer and discharge (stays, companions, clearances) | FAP B2; CHK E "if assigned" | CONF | none | none |
| PA-19 | Room and bed board | FAP B2 | CONF | none | none |
| PA-20 | Admission packet printing (permit, wristband, door card) | FAP B2; ARCH 19 | DEF (document service; printing templates not approved) | none | none |
| PA-21 | Document upload | CHK E "if assigned" | DEF (not assigned) | none | none |
| PA-22 | Audit-related responses | CHK E | IN (simulated `X-Request-Id`/audit headers only) | API client | contract |

## Module 2: Outpatient (FAP Module 8)

| ID | Requirement | Source | Status | Frontend implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| OP-01 | Appointment list (day list per clinic) | FAP M8; CHK E | IN | `/outpatient/appointments` | integration, E2E |
| OP-02 | Day/week calendar of free slots | FAP M8; CHK E | IN (week view; the day list is the appointments page) | `SlotPicker` | integration, E2E |
| OP-03 | Patient selection: find by NID, phone or name, or quick register | FAP M8 | IN | `PatientPicker` from `patient-access/public.ts` (accessible combobox + quick registration) | integration, E2E |
| OP-04 | Clinic/specialty and doctor selection (or start from doctor) | FAP M8 | IN (starting from a clinic; "start from a doctor" is not a separate entry point) | booking page | integration, E2E |
| OP-05 | Available slot selection | FAP M8, B6 `slot` | IN | `GET /v1/outpatient/slots` | integration |
| OP-06 | Create appointment (idempotency key) | FAP M8, B7 | IN | `POST /v1/outpatient/appointments` | integration, E2E |
| OP-07 | Reschedule appointment | FAP M8 | IN | `POST /v1/outpatient/appointments/{id}/reschedule` | integration, E2E |
| OP-08 | Cancel with reason | FAP M8 | IN-P (reason list provisional, A-07) | `POST .../{id}/cancel` | integration, E2E |
| OP-09 | Booking conflict / double booking prevented by slot locking (409) | FAP M8, B6 | IN | 409 `SLOT_UNAVAILABLE` handling plus slot refresh | integration, E2E |
| OP-10 | Status display: booked, arrived, in_consultation, completed, no_show, cancelled | FAP B6 `appointment` | IN | status badges with text (never colour only) | integration |
| OP-11 | Check-in assigns queue number; outpatient visit opened (simulated `PatientCheckedIn`) | FAP M8, B3 | IN | `POST .../{id}/check-in` | integration, E2E |
| OP-12 | Walk-ins join the same queue | FAP M8 | IN | `POST /v1/outpatient/queue/walk-ins` | integration, E2E |
| OP-13 | Waiting queue with filtering by clinic, doctor and state | FAP M8; CHK E | IN | `/outpatient/queue` | integration, E2E |
| OP-14 | Queue transitions: waiting → called → in_consultation → done; left | FAP B6 `queue_entry` | IN-P (transition table provisional, A-06) | `POST /v1/outpatient/queue/{id}/transitions` | unit, integration, E2E |
| OP-15 | No-show marking | FAP B6 | IN-P (time threshold undocumented; manual only) | appointment action | integration |
| OP-16 | Doctor's daily list: today's patients with status, mark completion, request follow-up | FAP M8 | IN-P: today's list, status and completion are built. **"Request follow-up" is not built**: doctors have no booking permission and the request workflow is undocumented | `/outpatient/my-day` | integration, E2E |
| OP-17 | Open consultation in the clinical service | FAP M8 | DEF (clinical service, Module 2 of FAP). An encounter-context panel shows identity and a note that the consultation record is not in Phase 1 | `EncounterContext` in `my-day-page.tsx` | integration, E2E |
| OP-18 | Queue refresh via REST polling and stale-state indicator | ARCH 18; CHK E | IN | `refetchInterval` (15 s queue and day list, 30 s doctor day) + "updated at" time + stale warning that keeps the last data | integration |
| OP-19 | Overbooking within configured limit by a permitted user | FAP M8, B6 `max_overbook` | IN-P (permission code provisional, A-05) | slot shows overbook option | integration |
| OP-20 | Waitlist for earlier slot | FAP M8 | CONF | none | none |
| OP-21 | Appointment slip print | FAP M8 | DEF (document service) | none | none |
| OP-22 | Admin portal for clinics, doctors, schedules and exceptions | FAP M8 | CONF (large and admin-only; confirm whether Phase 1) | none | none |
| OP-23 | Fees at desk (open outpatient account, consultation fee) | FAP M8 | DEF (billing service; open question in FAP B7 Q11) | none | none |
| OP-24 | Reminders (SMS/WhatsApp) | FAP M8 | DEF (notification service) | none | none |
| OP-25 | Waiting-room display | FAP M8 (optional, open question) | DEF | none | none |
| OP-26 | Link appointment to IVF cycle stage or newborn delivery record | FAP M8 | DEF (fertility/clinical not built; `episode_type`/`episode_id` fields carried in contract only) | none | none |

## Cross-module

| ID | Requirement | Source | Status | Tests |
| --- | --- | --- | --- | --- |
| X-01 | Patient profile → book appointment (patient preselected) | CHK E | IN | E2E |
| X-02 | Reuse patient search in booking | CHK E | IN | integration |
| X-03 | Correct identity across navigation; no stale patient context | CHK E, 05, 14 | IN | E2E |
| X-04 | Appointment visible on profile after registration and booking | CHK E | IN (profile appointments tab; not asserted in E2E) | integration |
| X-05 | Cache invalidation across modules | CHK 07, E | IN | integration |
| X-06 | Concurrent bookings of the same slot → one wins, one 409 | CHK E | IN | integration, E2E |
| X-07 | Full Patient Access → Outpatient journey (register → book → check-in → queue → complete) | CHK E | IN | E2E |

## Shared foundation (summary; full detail in the CHK section mapping in the plan)

| ID | Requirement | Source | Status |
| --- | --- | --- | --- |
| F-01 | Mandated stack only, strict TS, no GraphQL | ARCH 1; CHK 02 | IN |
| F-02 | Feature-based structure | ARCH 24; CHK C | IN |
| F-03 | Shared openapi-fetch client, timeouts, cancellation, normalized errors, correlation ID, idempotency key | ARCH 9, 22; FAP B7 | IN |
| F-04 | Provisional OpenAPI → generated types; contract tests | CHK 06, 21 | IN |
| F-05 | Stateful MSW with latency/failure scenarios, reset, explicit mock mode excluded from prod | CHK 06 | IN |
| F-06 | Simulated auth behind a replaceable boundary; roles; session expiry; logout clears caches | CHK 10; ARCH 15 | IN-P (roles/permissions provisional, A-05) |
| F-07 | Arabic-first i18n, RTL/LTR, locale formatting | ARCH 16; CHK 11 | IN |
| F-08 | Design system (tokens from UI export), shadcn/Radix components | ARCH 7; CHK 04 | IN |
| F-09 | Error boundaries, uncertain-outcome handling, privacy-safe monitoring interface + mock sink | ARCH 22; CHK 12, 17 | IN |
| F-10 | PWA / offline / Dexie | ARCH 13, 14; CHK 13 | DEF (no approved offline workflow in Modules 1 and 2; FAP B5 lists only clinical capture for offline) |
| F-11 | JSON Schema + Ajv | ARCH 12 | DEF (no configurable clinical forms in these modules) |
| F-12 | CI: typecheck, lint, format, tests, contract, E2E, build | CHK 24, M.6 | IN |
| F-13 | NGINX SPA config, Dockerfile, secure headers | CHK 24 | IN (config only; no deployment) |
