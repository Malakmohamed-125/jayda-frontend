# Module 2, Clinical Care: requirements matrix and slice plan

Version 0.1 (provisional), 2026-12-08. This is the frontend against provisional mock REST APIs, the same approach as Phase 1. **It is not clinical production readiness.** Every clinical rule marked provisional needs sign-off from the hospital's clinical lead before real use.

## Decision

On 2026-12-08 Malak chose to build **all of Module 2 now**, with every undocumented clinical, safety or legal rule built as a labelled provisional assumption (C-xx). Items marked APPROVAL below are therefore built, but they must not be used with real patients until the hospital's clinical lead (and, for signatures, legal) approves the C-xx rules they rely on. Offline capture (CC-91) still needs separate approval because it adds Dexie and a PWA, which the Phase 1 brief allows only for approved offline needs.

## Sources

| Key     | Document                                                                                                       |
| ------- | -------------------------------------------------------------------------------------------------------------- |
| **FAP** | _Jayda FINAL architecture and workflow plan_: B2 Module 2, B3 events, B6 `clinical-service` tables, B7 UI plan |
| **PF**  | _Jayda patient file and current system_: scanned paper forms (page numbers below are PDF pages)                |

### Paper forms found in PF

| PF page | Form                                                                                                                           | Requirement  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| 2       | Medication ticket, filled by nurses: drug and route, then time columns                                                         | CC-30        |
| 4, 11   | Doctor's notes: date, time, note, signature. Page 11 adds discharge condition, discharge time, consultant informed, sick leave | CC-02, CC-80 |
| 5       | Refusal of treatment and leaving against medical advice                                                                        | CC-70        |
| 6, 7    | Nursing notes: date, time, BP, pulse, temperature, treatment and notes, remarks (uterus, urine, drain), signature              | CC-10, CC-11 |
| 9       | Pre-op ward preparation checklist (5 items with signatures) and gauze and pack count (initial, added, at closure, final)       | CC-51, CC-54 |
| 10      | Surgical consent                                                                                                               | CC-70        |
| 12      | Newborn data: sex, APGAR 1, 5 and 10, delivery mode, weight, anomalies, resuscitation, footprints                              | CC-62        |
| 15      | Admission instructions and acknowledgement                                                                                     | CC-70        |
| 16      | Patient history questionnaire: 15 yes/no conditions, 5 questions, signature and capacity                                       | CC-03        |
| 18      | OR consumables sheet                                                                                                           | CC-90        |
| 19      | PACU recovery, vitals every 15 min, Aldrete discharge readiness                                                                | CC-55        |
| 20      | Robson classification reporting form                                                                                           | CC-63        |
| 21      | Intra-operative anesthesia and sedation record                                                                                 | CC-53        |
| 22, 23  | Pre-anesthesia assessment: history, airway (El-Ganzouri, Mallampati), ASA, plan                                                | CC-52        |

## Status legend

- **S1, S2, …**: the slice that builds it (see the slice plan).
- **P**: a clinical rule is not documented. The rule is built as a clearly labelled provisional assumption (C-xx) and needs clinical approval.
- **APPROVAL**: safety, legal or cross-module rules are missing. Built as provisional by Malak's decision; needs approval before real use.
- **DEP**: depends on a module that does not exist yet (inventory, billing, admissions). The mock provides a synthetic stand-in (for example a seeded in-patient stay or item catalogue) so the screen can be built and tested.

## Matrix

| ID    | Requirement                                                                                                               | Source                                   | Status                                                       |
| ----- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------ |
| CC-01 | Clinical encounter per visit (outpatient now; in-patient once admissions exist)                                           | FAP B6 `clinical_encounter`              | S1; in-patient DEP (admissions)                              |
| CC-02 | Doctor notes: append-only, author and time stamped. Corrections are amendments that point at the original                 | FAP B2, B6 `clinical_note`; PF 4         | S1                                                           |
| CC-03 | Structured history questionnaire (PF 16)                                                                                  | FAP B2; PF 16                            | S1                                                           |
| CC-04 | Allergies: substance, reaction, severity, status. Shown on the patient banner                                             | FAP B6 `allergy`                         | S1, P (C-02 severity values)                                 |
| CC-05 | Problems with ICD-10 code, onset, status                                                                                  | FAP B6 `problem`                         | S1, P (C-03 code list source)                                |
| CC-06 | Start and complete a consultation from the doctor's day (`ConsultationStarted`, `ConsultationCompleted`)                  | FAP B3; Module 8                         | S1                                                           |
| CC-10 | Nursing notes (PF 6 and 7)                                                                                                | FAP B2; PF 6, 7                          | S2                                                           |
| CC-11 | Vital signs: temperature, pulse, BP, respiration, SpO2, urine; context ward, OR or PACU                                   | FAP B6 `vital_sign`                      | S2                                                           |
| CC-12 | Out-of-range highlighting of vitals: a warning only, never a block                                                        | FAP B2                                   | S2, P (C-01 ranges)                                          |
| CC-13 | Vitals trend table and chart                                                                                              | FAP B2                                   | S2                                                           |
| CC-20 | Lab, imaging and blood requests                                                                                           | FAP B2, B6 `clinical_order`              | S3, P (C-10 test catalogue)                                  |
| CC-21 | Manual result entry or file upload                                                                                        | FAP B6 `clinical_result`                 | S3                                                           |
| CC-22 | Critical-value flag and doctor acknowledgement                                                                            | FAP B2, B3 `CriticalResult`              | S3, APPROVAL (who is notified, escalation)                   |
| CC-30 | Medication orders: item, dose, route, frequency, PRN, start, stop                                                         | FAP B6 `medication_order`; PF 2          | S4, APPROVAL                                                 |
| CC-31 | Electronic medication chart: due times, given, held, refused, missed; who gave what and when                              | FAP B2, B6 `medication_administration`   | S4, APPROVAL                                                 |
| CC-32 | Optional barcode confirmation at administration                                                                           | FAP B2                                   | S4, APPROVAL (FAP question 2)                                |
| CC-33 | Giving a stock item creates a usage record                                                                                | FAP B2, B3                               | S4, DEP (inventory)                                          |
| CC-40 | Surgical case register: procedure, team, OR 1 to 4, planned time, status, actual times, complexity, anesthesia type, ASA  | FAP B2, B6 `surgical_case`               | S5                                                           |
| CC-51 | Pre-op preparation checklist                                                                                              | FAP B2; PF 9                             | S5                                                           |
| CC-52 | Pre-anesthesia assessment with El-Ganzouri and Mallampati                                                                 | FAP B2; PF 22, 23                        | S5, P (scores shown, not interpreted)                        |
| CC-53 | Intra-operative anesthesia record                                                                                         | FAP B2; PF 21                            | S5                                                           |
| CC-54 | Gauze and instrument count with sign-off before closure; warning with documented override                                 | FAP B2, B6 `periop_count`; PF 9          | S5                                                           |
| CC-55 | PACU recovery with Aldrete score and a 15-minute reminder                                                                 | FAP B2, B6 `pacu_assessment`; PF 19      | S5, P (C-20 discharge threshold)                             |
| CC-60 | Pregnancy episode: LMP, EDD, gravida, para                                                                                | FAP B6 `pregnancy_episode`               | S6                                                           |
| CC-61 | Delivery record                                                                                                           | FAP B6 `delivery_record`                 | S6                                                           |
| CC-62 | Newborn record: APGAR 1, 5 and 10, mode, weight, resuscitation, anomalies, footprint scan                                 | FAP B2, B6 `newborn`; PF 12              | S6; newborn registration DEP (Module 1)                      |
| CC-63 | Robson group derived from delivery data                                                                                   | FAP B2; PF 20                            | S6, P (derivation shown for confirmation)                    |
| CC-70 | Consents and forms engine: surgical, anesthesia, refusal of treatment, hospital rules                                     | FAP B2, B6 `form_template`; PF 5, 10, 15 | S7, APPROVAL (FAP question 7)                                |
| CC-71 | Finger or stylus signature of patient, relative, witness, doctor; content hash and audit; PDF rendering; printed fallback | FAP B2, B6 `form_signature`              | S7, APPROVAL (legal acceptance)                              |
| CC-80 | Discharge summary, instructions, take-home prescriptions, sick leave                                                      | FAP B2, B6 `discharge_summary`; PF 11    | S8, DEP (admissions)                                         |
| CC-81 | Clinical clearance checklist that releases financial clearance                                                            | FAP B2                                   | S8, DEP (admissions, billing)                                |
| CC-90 | Point-of-care item usage from list, kit or barcode; append-only with reversals                                            | FAP B2, B6 `patient_item_usage`; PF 18   | S8, DEP (inventory catalogue)                                |
| CC-91 | Offline capture of usage, vitals and form drafts on tablets                                                               | FAP "Tablets"                            | APPROVAL (Dexie and PWA need approval per the Phase 1 brief) |

## Slice plan

Each slice is one PR, stacked on the previous one, with the same quality bar as Phase 1: contract first, stateful MSW, unit, component, integration and E2E tests, axe, RTL and LTR.

| Slice | Content                                                                                                            | Needs before starting                                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1    | Encounters, consultation workspace from the doctor's day, doctor notes, history questionnaire, allergies, problems | Nothing (provisional C-02, C-03)                                                                                                                    |
| S2    | Nursing notes and vital signs, out-of-range warnings, trend                                                        | Nothing to start (provisional C-01). Ranges need clinical sign-off before use                                                                       |
| S3    | Orders and results                                                                                                 | Test catalogue; in-house lab or not (FAP question 3); critical-result escalation                                                                    |
| S4    | Medication orders and medication chart                                                                             | **Clinical approval**: drug list source, frequencies and due-time rules, late-dose window, hold and refuse reasons, double-check rules, barcode use |
| S5    | Surgical register and perioperative forms                                                                          | Team roles and the OR list confirmed; Aldrete threshold                                                                                             |
| S6    | Obstetrics, newborn, Robson                                                                                        | Newborn registration in Module 1                                                                                                                    |
| S7    | Consents and forms engine with signatures                                                                          | **Legal acceptance of tablet signatures** (FAP question 7); approved consent wording                                                                |
| S8    | Item usage and discharge                                                                                           | Inventory item and kit catalogue (Module 4); admissions (Module 1)                                                                                  |

## Provisional clinical assumptions

| ID   | Assumption                                                                                                                                                                                                                                                                                                 | Why                                                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| C-01 | Adult vital-sign warning ranges: temperature 36.0 to 37.9 °C, pulse 50 to 110/min, systolic 90 to 159, diastolic 50 to 99 mmHg, respiration 10 to 24/min, SpO2 at least 94%. They come from server reference data, so the hospital can change them without a frontend release. Warning only, never a block | FAP asks for highlighting but gives no ranges       |
| C-02 | Allergy severity values: mild, moderate, severe, unknown. Status: active, inactive, entered in error                                                                                                                                                                                                       | FAP lists the field but not its values              |
| C-03 | ICD-10 lookup comes from a server endpoint. The mock holds a small synthetic subset of real codes for testing only. The hospital must choose the licensed code set                                                                                                                                         | Code set source not documented                      |
| C-04 | Notes are never edited or deleted. A correction is an amendment linked to the original, and "entered in error" hides the original behind a marker                                                                                                                                                          | FAP B6 says clinical rows are never edited in place |
| C-05 | Permissions: doctors write doctor notes, problems and allergies; nurses write nursing notes and vitals, and can record allergies; everyone with clinical access reads. Names follow `clinical.note.write` from FAP B6                                                                                      | Permission matrix not documented                    |
| C-06 | The history questionnaire is entered by staff on the patient's behalf, with who answered (patient or relative) recorded. Patient self-entry on a tablet waits for the signature decision (S7)                                                                                                              | PF 16 is signed by the patient                      |
