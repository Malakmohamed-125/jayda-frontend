# Patient journey: code inspection, data model, permissions and build status

Version 0.1, 2026-12-08. This answers Part 5 of the brief. It is about **this repository**, which is the frontend plus a provisional contract and a simulated server. There is no backend or database here. "Table" and "constraint" below mean what the backend must implement; the mock enforces the same rules so that the screens behave correctly.

## 1. What the code had before this change

| Area                     | Found on `main`                                                                                                                                                  | Problem                                                                                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework                | React 19, Vite, strict TypeScript, TanStack Query, Zustand, openapi-fetch against `src/contracts/openapi.provisional.yaml`, MSW mock, i18next (Arabic first)     | —                                                                                                                                                     |
| Authentication           | Simulated session with demo users and permission codes; blocked from production builds                                                                           | Not production security (unchanged)                                                                                                                   |
| Patient identity         | Search (ID, phone, MRN, name, BlueSoft card, paper file), registration with national ID derivation, duplicate check with override, related persons, verification | **Merge missing.** `Patient.mergedIntoId` and status `merged` existed in the contract but nothing used them                                           |
| Couples                  | None                                                                                                                                                             | **Missing**                                                                                                                                           |
| Visits                   | Read-only list; outpatient visit opened at check-in                                                                                                              | Visit had no contract client, price tier, episode or admission link; inpatient visits were only seeded                                                |
| Admissions, beds         | None                                                                                                                                                             | **Missing.** The three in-patient stays were mock fixtures with a free-text room name, so the ward list was not tied to any bed                       |
| Clinical care            | Complete provisional Module 2                                                                                                                                    | Clinical clearance set a flag but told no-one; newborn record had `newbornPatientId` but nothing could fill it; usage records never reached inventory |
| Cross-module events      | Check-in → visit and consultation → queue were done by direct writes inside the mock                                                                             | No record of the events, so the integration could not be tested or shown                                                                              |
| Duplicated functionality | None found. Outpatient booking stays in Module 8; Module 1 only opens the visit                                                                                  | —                                                                                                                                                     |
| Latent bug               | `usePatient('')` fired `GET /v1/patients/` (the search list) when no patient was chosen                                                                          | Fixed: the query is disabled for an empty id                                                                                                          |

## 2. Data model (backend must implement; mock follows it)

```
Patient 1─* PatientIdentifier (incl. MERGED_MRN)      Patient 1─* RelatedPerson
Patient *─1 Patient (mergedIntoId)  PatientMerge (survivor, merged, who, when, why, counts)
Couple (wifePatientId, husbandPatientId, status, linkedAt/By, endedAt, endReason)
Patient 1─* Visit (type, specialty, doctor, contractClient, priceTier, episode?, appointmentId?, admissionId?)
Visit 1─0..1 Admission (reason, doctor, expected discharge, status, clearances, discharge type)
Admission 1─* Companion            Admission 1─* BedAssignment (append-only)  *─1 Bed *─1 Room *─1 Ward
Visit 1─* Encounter (admissionId? for inpatient/day case)
Encounter 1─* Note, VitalSign, ClinicalOrder(+Result), MedicationOrder 1─* MedicationAdministration
Patient 1─* Allergy, Problem, PregnancyEpisode 1─* Delivery 1─* Newborn (newbornPatientId → Patient)
Encounter/Case 1─* FormInstance (payloadHash, signatures)   Encounter/Case 1─* ItemUsage (reversalOf)
Encounter 1─0..1 DischargeSummary, ClearanceItems, clinicallyClearedAt
IntegrationEvent (outbox; type, source, targets, aggregate, payload)
```

**Constraints the backend must enforce** (all enforced by the mock):

| Rule                                                                           | Constraint                                                                                                                                |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| One active admission per patient (J-08)                                        | Partial unique index on `admission(patient_id) where status in ('admitted','discharge_pending')`                                          |
| One open assignment per bed and per admission                                  | Partial unique indexes on `bed_assignment(bed_id)` and `(admission_id)` where `ended_at is null`                                          |
| Bed history never edited                                                       | `bed_assignment` is insert plus a single close (`ended_at`, `ended_by`); no update of other columns, no delete                            |
| One active couple per patient (J-05)                                           | Partial unique indexes on `couple(wife_patient_id)` and `(husband_patient_id)` where `status = 'active'`; check wife female, husband male |
| No self-merge, no merge of merged records, no merge during an admission (J-03) | Service check inside the merge transaction                                                                                                |
| Merged records stay                                                            | `patient.status = 'merged'`, `merged_into_id` set; no delete; old MRN kept as `MERGED_MRN` identifier                                     |
| Newborn registered once                                                        | Unique `newborn.newborn_patient_id`                                                                                                       |
| Optimistic locking                                                             | `row_version` on patient, admission, bed, couple, every clinical record                                                                   |
| Idempotency                                                                    | `Idempotency-Key` on every create/command, stored with the outcome                                                                        |
| Audit                                                                          | Every write stamps who and when; merges, overrides, transfers, exits and clearances are separate rows that are never updated              |

## 3. Permissions (provisional, J-xx and C-05)

| Permission                                                 | reception1 | admission1 |  doctor1   |  nurse1   |  anesthetist1   |  lab1   | billing1 |  admin1   |
| ---------------------------------------------------------- | :--------: | :--------: | :--------: | :-------: | :-------------: | :-----: | :------: | :-------: |
| `patient.read`, register, update, related                  |     ✓      |     ✓      |    read    |   read    |      read       |  read   |   read   |     ✓     |
| `patient.couple.write`                                     |     ✓      |     ✓      |            |           |                 |         |          |     ✓     |
| `patient.merge`                                            |            |            |            |           |                 |         |          |     ✓     |
| `patient.newborn.register`                                 |            |     ✓      |            |     ✓     |                 |         |          |     ✓     |
| `admission.read`                                           |     ✓      |     ✓      |     ✓      |     ✓     |                 |         |    ✓     |     ✓     |
| `admission.manage` (admit, move, companions, packet, exit) |            |     ✓      |            |           |                 |         |          |     ✓     |
| `bed.status.manage` (cleaning, out of service)             |            |     ✓      |            |     ✓     |                 |         |          |     ✓     |
| `billing.clearance.simulate` (testing only)                |            |            |            |           |                 |         |    ✓     |     ✓     |
| `integration.events.read`                                  |            |            |            |           |                 |         |          |     ✓     |
| Clinical write permissions                                 |            |            | doctor set | nurse set | anaesthesia set | results |          | read only |

The surgeon is the doctor role in this build. A separate surgeon role needs the hospital's role list.

## 4. Build status of this change

| Brief item                                                                                               | Status                                                                                                                           |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Part 1 to 4 explanation and four scenarios                                                               | Done: [01-patient-journey.md](01-patient-journey.md)                                                                             |
| Search by all identifiers; registration; ID derivation; duplicates                                       | Already built                                                                                                                    |
| Merge with audit trail                                                                                   | **Built** (profile → Merge a duplicate; administrator only)                                                                      |
| Related persons                                                                                          | Already built                                                                                                                    |
| Couple record                                                                                            | **Built** (profile → Couple tab)                                                                                                 |
| Visit with contract client, price tier, episode, admission link                                          | **Built**                                                                                                                        |
| Outpatient visit from Module 8 check-in, idempotent                                                      | Already built; now publishes `PatientCheckedIn`                                                                                  |
| Admission with reason, doctor, expected discharge, companions, bed                                       | **Built** (Admissions → New admission, or Admit on the profile)                                                                  |
| Admission packet                                                                                         | **Requested** from the document service (event) with a **print view** fallback; real PDFs and barcodes need the document service |
| Bed board with vacant, occupied, awaiting exit, cleaning, out of service; single, suite, shared, nursery | **Built**                                                                                                                        |
| Transfers with closed and new assignments, history kept                                                  | **Built**                                                                                                                        |
| Encounter created from the admission; location follows the bed                                           | **Built**                                                                                                                        |
| Clinical clearance → discharge pending, bed awaiting exit, financial clearance requested                 | **Built**                                                                                                                        |
| Financial clearance                                                                                      | **Simulated** (billing1 button). Module 5 is not built                                                                           |
| Exit: routine needs both clearances; against advice and absconded need a reason                          | **Built**                                                                                                                        |
| Newborn registration linking mother and child                                                            | **Built** (Obstetrics tab → Register newborn)                                                                                    |
| Usage and medication administration → Module 4                                                           | **Event published**; stock deduction belongs to Module 4                                                                         |
| Signed forms → PDF                                                                                       | **Event published**; rendering needs the document service                                                                        |
| Integration events visible for testing                                                                   | **Built** (Integration events, administrator)                                                                                    |

## 5. Still missing or needing decisions

- Everything in [`docs/clinical-care/02-completion-report.md`](../clinical-care/02-completion-report.md) "Not done" still applies (offline tablets, consent wording, legal signatures, drug interactions, escalation, real file upload).
- Document service, billing (Module 5), inventory (Module 4) and IVF (Module 3) are not built; their side of each event is simulated or absent.
- Ward and bed layout, contract clients and price tiers are invented (J-06, J-12).
- Unmerge is out of scope (J-02).
- A separate surgeon role and a records-supervisor role need the hospital's role list.
- The brief's message was cut off at "Security and Permissions … Hospital"; anything after that point is not covered.

Nothing here is clinical production readiness.
