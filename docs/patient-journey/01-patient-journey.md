# The integrated patient journey (Modules 1 and 2)

Version 0.1, 2026-12-08. Status: **provisional design**. It is based on the FINAL architecture and workflow plan (FAP), the project brief of 2026-12-08, and the code on `main`. Every rule marked **J-xx** is an assumption that needs the hospital's sign-off. Rules marked A-xx and C-xx are the existing Phase 1 and Clinical Care assumptions.

This frontend runs against a provisional contract and a simulated server (MSW). "Record created" below means the record the real backend must create. In this repository that record is simulated. Nothing here is clinical production readiness.

## Module boundaries

| Module                              | Owns                                                                                                                                                                                                                                                                                            | Does not own                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 1 Patient Access and Administration | Patient identity (PMI), identifiers, related persons, couples, merges, visits, admissions, companions, bed assignments, transfers, administrative discharge, room and bed board                                                                                                                 | Clinical content, prices, stock                                                 |
| 2 Clinical Care                     | Encounters, notes, history, allergies, problems, vitals, medication orders and administration, diagnostic requests and results, surgical cases, perioperative forms, obstetrics, newborn clinical record, consents and signed forms, point-of-care usage, discharge summary, clinical clearance | Who the patient is, where the patient lies, money, stock levels                 |
| 3 IVF                               | IVF cycle details                                                                                                                                                                                                                                                                               | Couple identity (Module 1 keeps the couple record)                              |
| 4 Inventory                         | Item catalogue, kits, stock levels, deductions                                                                                                                                                                                                                                                  | Usage capture at the bedside (Module 2 records it, Module 4 consumes the event) |
| 5 Billing                           | Contract clients, price tiers, deposits, room-night charges, financial clearance                                                                                                                                                                                                                | Bed history (Module 1 keeps it; Module 5 reads it)                              |
| 8 Outpatient Clinics                | Appointments, doctor schedules, clinic queues                                                                                                                                                                                                                                                   | The visit itself (Module 1 opens it on check-in)                                |
| Document service                    | PDF rendering, barcodes, printing                                                                                                                                                                                                                                                               | The data on the document                                                        |

Modules talk through **events** (asynchronous, at least once, idempotent by event id) and **reads** of each other's public API. No module writes another module's tables. In the mock, every cross-module event is written to a simulated outbox that an administrator can read on the **Integration events** screen.

---

# Part 1: Patient Access (Module 1)

## Stage 1: Arrival and identification

**Who:** receptionist (outpatient desk) or admission clerk (admission office). **Screen:** Patients, search.

1. The receptionist types one value. The search accepts a 14-digit national ID, a phone number, the hospital file number (MRN), a name in Arabic or English, a legacy BlueSoft card number, or a previous paper file number. The server decides which identifier it is; the screen does not ask.
2. **The patient exists.** The result shows name, MRN, age, sex, phone and the matched identifier. The receptionist opens the profile, checks identity against the ID card (verbal check of name and birth date when there is no card) and marks the record verified if it was not. The profile shows identifiers, related persons, couple links, previous visits and admissions, so no second record is needed.
3. **The patient does not exist.** The receptionist registers a new patient: Arabic name (four parts), optional English name, national ID, birth date, sex, phone, governorate, address, nationality, marital status, legacy identifiers. A valid national ID fills birth date, age, sex and governorate. The form validates the Arabic name, phone format and ID format before saving.
4. **Duplicate check.** Before saving, the server compares the national ID, phone, and name with birth date (rules provisional, A-03). Candidates are shown; the receptionist either opens the existing record or overrides with a reason, which is kept.
5. **Merge.** Records that turn out to be the same person are merged by an authorized user (records supervisor, J-01). The merge is described below.

**Edge cases**

| Situation                                              | What happens                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No national ID (child, foreigner, unconscious patient) | Register without it. Birth date and sex are entered by hand (estimated birth date allowed). A passport or other ID can be added as an identifier. The record stays "unverified" until a document is seen.                                                                                          |
| Incorrect national ID                                  | The format check rejects it at once (length, century digit, date, governorate code). A number that passes the format check but belongs to someone else is caught by the duplicate check (same ID already registered) and must be resolved by the supervisor. There is no official checksum (A-02). |
| Already registered under another phone                 | Searching by phone finds nothing; searching by name, ID or file number finds the record. Reception updates the phone on the existing record (the old phone remains in the audit history).                                                                                                          |
| Old paper file, no digital record                      | Register a new patient and enter the paper file number as a legacy identifier. A later search by that number finds the new record.                                                                                                                                                                 |
| Two records for the same person                        | Merge (below).                                                                                                                                                                                                                                                                                     |

### Merge (J-01, J-02)

**Who:** a user with `patient.merge` (provisionally the administrator, standing in for a records supervisor). **Screen:** patient profile, Merge duplicate.

1. The supervisor opens the record to keep (the survivor), chooses the duplicate, reads both side by side, types a reason and confirms by typing the duplicate's MRN.
2. The server moves visits, admissions, appointments, related persons, couples and clinical records from the duplicate to the survivor, copies the duplicate's identifiers (MRN, national ID, legacy numbers) to the survivor as historical identifiers, and marks the duplicate `merged` with `mergedIntoPatientId`.
3. A merge record keeps who, when, why and how many records moved. The duplicate is never deleted; opening it shows "merged into" with a link.
4. **Unmerge is not supported** (J-02). A wrong merge is corrected by the backend team from the audit trail.
5. Blocks: a patient cannot be merged into itself, into a merged record, or while either record has an active admission (J-03).

## Stage 2: Related persons and couples

**Who:** receptionist or admission clerk. **Screen:** patient profile, Related persons.

| Relationship      | When it is needed                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------- |
| Spouse            | Delivery, surgery consents for married women where the hospital asks for it, IVF          |
| Guardian          | Patient under 18 or lacking capacity: required before admission and before consent (J-04) |
| Guarantor         | Self-pay admissions that need a guarantor (Module 5 decides; Module 1 stores the person)  |
| Consent signatory | Anyone authorised to sign forms on the patient's behalf                                   |

Each related person has name, national ID (optional, validated when given), phone, relationship and the roles it holds (guarantor, consent signatory). The consent screens list only persons with the signatory role.

**Couples (IVF and delivery).** A couple links two patients: the wife and the husband, each a full patient record with an MRN (the husband needs one for andrology). Module 1 creates the couple; Module 3 attaches IVF cycles to it; Module 2 reads it to show the husband on delivery and consent screens. A woman can have only one active couple record at a time (J-05). Ending a couple keeps the record with an end date.

## Stage 3: Open a visit

Every clinical contact happens inside a **visit**. A visit has: patient, type (outpatient, inpatient, day case), opened at, specialty, attending doctor, contract client, price tier, status (open, closed), and an optional episode (pregnancy or IVF cycle).

- **Outpatient.** Module 8 owns the appointment and the queue. When reception checks a patient in, Module 8 publishes `PatientCheckedIn {appointmentId, patientId, clinicId, doctorId}`. Module 1 consumes it and opens an outpatient visit linked to the appointment. The handler is idempotent: if a visit already exists for that appointment it is returned, so a retried event never opens a second visit. A walk-in gets a queue entry and a visit in the same way. The doctor opening the consultation starts a Module 2 encounter for that visit.
- **Inpatient and day case.** The admission (Stage 4) opens the visit. Day case is an admission with a same-day expected discharge and the same bed rules.
- Contract client and price tier are chosen from Module 5's reference list (read only here). They default to "self-pay / standard" (J-06).

## Stage 4: Admission

**Who:** admission clerk (`admission.manage`). **Screen:** Admissions, New admission (or Admit from the patient profile).

1. Pick the patient (search, or register first).
2. Enter: admission type (inpatient or day case), specialty, attending doctor, reason for admission, expected discharge date, contract client, price tier, and optionally the pregnancy episode.
3. Add companions when applicable (name, phone, ID, relationship). A companion is not a patient and is not a related person; it is a person staying with this admission (J-07).
4. Choose a vacant bed on the bed picker, filtered by ward and room type.
5. Save. In one transaction the server creates: the visit, the admission, the first bed assignment, and sets the bed to occupied. It then publishes `PatientAdmitted` (Module 2 creates the inpatient encounter at that location; Module 5 starts room-night accrual) and `AdmissionPacketRequested` (document service).
6. The admission packet holds the barcoded admission permit, the wristband and the room door card. The document service is not built, so the screen offers a **print view** generated in the browser as the fallback, with the MRN and admission number as barcode text.

Rules: one active admission per patient (J-08); a bed holds one active assignment; a minor needs a guardian on file (J-04, warning with override reason, not a block).

## Stage 5: Rooms and beds

**Who:** admission clerk, ward nurse, housekeeping. **Screen:** Bed board.

Bed statuses: **vacant**, **occupied**, **awaiting exit** (clinically cleared, patient still in bed), **cleaning** (patient left), and **out of service**. Room types: single, suite, shared ward, nursery.

| Event                                                | Bed status change                    |
| ---------------------------------------------------- | ------------------------------------ |
| Admission or transfer into the bed                   | vacant → occupied                    |
| Clinical clearance done                              | occupied → awaiting exit             |
| Patient leaves (any discharge type) or transfers out | occupied or awaiting exit → cleaning |
| Housekeeping marks clean                             | cleaning → vacant                    |

**Transfer.** The clerk or nurse chooses a vacant bed and a reason. The server **closes** the current assignment (end time, ended by) and **creates** a new one (start time, started by, reason). Old assignments are never edited or deleted; Module 5 bills room nights from them, and the admission page shows the full history. The Module 2 encounter's location follows the new bed (`PatientTransferred`).

---

# Part 2: Clinical Care (Module 2)

All of this is built and provisional (see `docs/clinical-care`). This part explains how it sits on top of Module 1.

## Stage 6: Initial clinical assessment

**Who:** doctor. **Screen:** encounter workspace (from My day for outpatients, from the ward list or the admission for inpatients).

The encounter belongs to exactly one visit, and so to one patient. Outpatient encounters are opened by the doctor from the queue entry; inpatient encounters are created from `PatientAdmitted`. Notes, history, problems and orders all carry the encounter id, so they can never be attached to the wrong visit.

The doctor records history (hypertension, diabetes, previous surgery, previous anaesthesia, last oral intake, other), a consultation or progress note (complaint, history, examination, assessment, plan), problems with ICD-10 codes, and the plan. Allergies belong to the **patient** (not the visit) and show in the red banner on every clinical screen; "no allergies recorded" is worded so it is never read as "no known allergies".

## Stage 7: Nursing assessment

**Who:** nurse. **Screen:** Ward list → encounter → Notes and Vitals.

The nurse records nursing notes and vital signs (temperature, pulse, blood pressure, respiratory rate, SpO2, urine output). Each measurement keeps who and when. Previous values show in a table and a trend chart with the normal band. Out-of-range values are flagged in the row, in the chart and on the ward list (C-01 ranges, warnings only). Informing the team: the flag shows on the ward list and the encounter summary for everyone opening the patient. Paging or SMS escalation is not defined (open question J-20).

## Stage 8: Medications

**Who:** doctor orders; nurse administers. **Screen:** encounter → Medications.

Orders hold drug, dose, route, frequency, start, end, due times and instructions. The due list replaces the paper medication ticket. For each due dose the nurse records **given**, **held** or **refused** (reason required for held and refused), time and who; the barcode check is optional and a mismatch blocks that dose (C-33). Allergy matches warn and need an override reason (C-32).

Stock: a given dose that names a stock item creates an item usage record and publishes `ItemUsageRecorded` to Module 4. Module 2 never touches stock levels.

## Stage 9: Laboratory, imaging and blood

**Who:** doctor requests; lab or imaging staff report; doctor acknowledges. **Screens:** encounter → Orders; Results worklist.

Request (patient, encounter, ordering doctor, time, test, indication, priority) → status requested → collected/in progress → resulted → acknowledged. A result holds value or report text, file attachment (simulated upload), result time, performing staff and a critical flag. Critical results stay highlighted on the worklist and the encounter until the doctor acknowledges them. Instrument and PACS integration belong to the later diagnostics service.

## Stage 10: Surgery

**Who:** surgeon books; anaesthetist and theatre nurses document. **Screens:** OR board, surgical case.

The case records patient, encounter, procedure, surgeon, assistant, anaesthetist, OR 1–4, planned time, complexity, anaesthesia type and status, plus the milestones in OR, anaesthesia start, incision, closure and out of OR (strict order). Forms: pre-op checklist, pre-anaesthesia assessment with El-Ganzouri and Mallampati, intra-op anaesthesia record, gauze and instrument counts with two-person sign-off before closure, PACU record with Aldrete and a 15-minute reminder. Everything warns; a clinician may override with a documented reason.

## Stage 11: Obstetrics and newborn

**Who:** obstetrician and midwife. **Screen:** encounter → Obstetrics.

The doctor opens or links the pregnancy episode (also selectable on the admission), records delivery (mode, gestation, presentation, onset, parity, previous caesareans), and each newborn (weight, APGAR 1/5/10, resuscitation, anomalies, footprint scan). The Robson group is calculated from those fields.

**Newborn registration (Module 1).** From the newborn row the clerk or midwife presses **Register newborn**. Module 1 creates a patient (birth date and sex from the delivery record, name "Baby of <mother>" until named, J-09), adds the mother as guardian, and stores `newbornPatientId` on the newborn record so mother and child link both ways. If the baby stays, the clerk admits it to a nursery bed like any patient.

## Stage 12: Consents and forms

Surgical consent, anaesthesia consent, refusal of treatment, hospital rules. Signers: patient, relative or guardian (must be a consent signatory on file), witness, doctor. Finger or stylus signatures. Each signed form keeps the payload, its SHA-256 content hash, every signature's time, name and role, and an audit entry. PDF rendering is a document-service request (`DocumentRenderRequested`); the printed form remains the legal fallback until the hospital accepts tablet signatures (C-60).

## Stage 13: Point-of-care usage

At OR, PACU and the ward, staff pick an item, a kit or scan a barcode. Each usage is an append-only record; a correction is a reversal record pointing at the original. Each record and reversal publishes an event to Module 4.

## Stage 14: Discharge

**Clinical side (Module 2, doctor and nurse):** discharge summary (final diagnosis, treatment summary, instructions, take-home prescriptions, sick leave if needed), then the clinical clearance checklist. Completing clearance records the clinician and time and publishes `ClinicalDischargeCompleted`.

**Administrative side (Module 1):** the admission moves to **discharge pending**; the bed becomes **awaiting exit**; Module 5 receives the request for financial clearance.

**Financial side (Module 5):** deposits, room nights and charges settled, then `FinancialClearanceCompleted`. Billing is not built; the admission screen has a clearly labelled **simulated** financial clearance button for testing.

**Leaving:** the clerk records the patient's exit. The admission closes, the visit closes, the last bed assignment ends, the bed goes to cleaning, Module 2 ends the encounter.

| Situation                        | Outcome                                                                                                                                                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clinical done, financial pending | Status "discharge pending, awaiting financial clearance". Patient stays; bed awaiting exit. Exit is blocked (J-10).                                                                                                                                                                                                            |
| Financial done, clinical pending | Can happen for a deposit settled early. Status stays admitted; exit is blocked until clinical clearance.                                                                                                                                                                                                                       |
| Both done                        | Exit allowed. Admission discharged.                                                                                                                                                                                                                                                                                            |
| Patient leaves early             | The clerk records **left against medical advice** (refusal form strongly expected, reason required) or **absconded** (reason required). The admission closes with that discharge type without clearances; Module 5 still receives the request so charges can be settled later; the clinical record stays open for the summary. |

---

# Part 3: Integration

| #   | Question                                             | Answer                                                                                                                                                                                                                                                                                                         |
| --- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Records created in Module 1                          | Patient, identifier, related person, couple, merge record, duplicate override, visit, admission, companion, bed assignment, discharge (administrative)                                                                                                                                                         |
| 2   | Records created in Module 2                          | Encounter, notes, history, allergy, problem, vital sign, medication order and administration, diagnostic order and result, surgical case, count sheet, PACU assessment, pregnancy episode, delivery, newborn clinical record, form instance with signatures, item usage, discharge summary, clinical clearance |
| 3   | How clinical records reference the patient and visit | Every encounter has `patientId` and `visitId`. Every clinical record has `encounterId` (and `patientId` for patient-level records such as allergies and problems).                                                                                                                                             |
| 4   | Admission ↔ encounter                                | `PatientAdmitted {admissionId, visitId, patientId, bedLabel}` → Module 2 creates the inpatient encounter for that visit and stores `admissionId`. The admission stores `encounterId` when Module 2 answers.                                                                                                    |
| 5   | Bed assignments for Module 5                         | Append-only `BedAssignment {admissionId, bedId, startedAt, endedAt}`; transfers close and create; Module 5 reads them for room nights.                                                                                                                                                                         |
| 6   | Medication and usage → Module 4                      | `ItemUsageRecorded` and `ItemUsageReversed` with item code, quantity, patient, encounter and case. Administrations that consume stock create a usage record first.                                                                                                                                             |
| 7   | Clinical clearance → Module 5                        | `ClinicalDischargeCompleted {encounterId, admissionId}` → Module 1 sets discharge pending; Module 5 starts financial clearance and answers `FinancialClearanceCompleted`.                                                                                                                                      |
| 8   | Module 8 check-in                                    | `PatientCheckedIn` → Module 1 opens the outpatient visit (idempotent per appointment).                                                                                                                                                                                                                         |
| 9   | Documents                                            | `AdmissionPacketRequested` (permit, wristband, door card) and `DocumentRenderRequested` (signed form PDF). The document service is not built; print views are the fallback.                                                                                                                                    |

---

# Part 4: Scenarios

The names are synthetic. "Mock" means the record exists in the simulated server for you to test.

## Scenario A: Outpatient

| #   | Who            | Screen                      | Enters                                | Record                                    | Status                                  | Module |
| --- | -------------- | --------------------------- | ------------------------------------- | ----------------------------------------- | --------------------------------------- | ------ |
| 1   | Receptionist   | Patients, search            | Phone number                          | —                                         | —                                       | 1      |
| 2   | Receptionist   | Patient profile             | Checks ID card, marks verified        | Patient updated                           | verification: verified                  | 1      |
| 3   | Receptionist   | Appointments                | Check in                              | Queue entry; event `PatientCheckedIn`     | appointment: arrived; queue: waiting    | 8      |
| 4   | —              | —                           | —                                     | Visit (outpatient, linked to appointment) | visit: open                             | 1      |
| 5   | Doctor         | My day → Open consultation  | —                                     | Encounter (outpatient)                    | encounter: open; queue: in consultation | 2      |
| 6   | Doctor         | Encounter → Notes, Problems | Complaint, exam, plan; ICD-10 problem | Note, problem                             | note: signed                            | 2      |
| 7   | Doctor         | Medications, Orders         | Prescription; CBC request             | Medication order, diagnostic order        | requested                               | 2      |
| 8   | Lab technician | Results worklist            | Result value, critical flag           | Result                                    | resulted                                | 2      |
| 9   | Doctor         | Results worklist            | Acknowledge                           | Acknowledgement                           | acknowledged                            | 2      |
| 10  | Doctor         | Encounter                   | Complete                              | Encounter completed; event to Module 8    | queue: completed                        | 2 → 8  |

## Scenario B: Inpatient

| #   | Who                  | Screen                      | Enters                                                                                                | Record                                                                                            | Status                                           | Module                     |
| --- | -------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------- |
| 1   | Admission clerk      | Patients, search / register | ID, demographics                                                                                      | Patient                                                                                           | active                                           | 1                          |
| 2   | Admission clerk      | New admission               | Type inpatient, reason, doctor, expected discharge, contract client, price tier, companion, bed 202-A | Visit, admission, companion, bed assignment; events `PatientAdmitted`, `AdmissionPacketRequested` | admission: admitted; bed: occupied               | 1                          |
| 3   | Admission clerk      | Admission → Print packet    | —                                                                                                     | Print view (permit, wristband, door card)                                                         | —                                                | 1 (document service later) |
| 4   | —                    | —                           | —                                                                                                     | Inpatient encounter at bed 202-A                                                                  | open                                             | 2                          |
| 5   | Doctor, nurse        | Ward list → encounter       | History, notes, vitals, orders                                                                        | Clinical records                                                                                  | —                                                | 2                          |
| 6   | Nurse                | Medications                 | Given / held / refused                                                                                | Administrations, usage, event to Module 4                                                         | —                                                | 2 → 4                      |
| 7   | Admission clerk      | Admission → Transfer        | Bed 301-A, reason                                                                                     | Old assignment closed, new assignment; event `PatientTransferred`                                 | old bed: cleaning; new bed: occupied             | 1 → 2, 5                   |
| 8   | Doctor               | Discharge tab               | Summary, final diagnosis, take-home drugs, sick leave                                                 | Discharge summary (signed)                                                                        | —                                                | 2                          |
| 9   | Doctor, nurse        | Discharge tab               | Clearance checklist                                                                                   | Clinical clearance; event `ClinicalDischargeCompleted`                                            | admission: discharge pending; bed: awaiting exit | 2 → 1, 5                   |
| 10  | Billing (simulated)  | Admission                   | Financial clearance (simulated)                                                                       | Financial clearance                                                                               | —                                                | 5                          |
| 11  | Admission clerk      | Admission → Record exit     | Exit time                                                                                             | Admission discharged, assignment closed, visit closed, encounter ended                            | bed: cleaning                                    | 1 → 2                      |
| 12  | Housekeeping / nurse | Bed board                   | Mark clean                                                                                            | —                                                                                                 | bed: vacant                                      | 1                          |

## Scenario C: Surgical

| #   | Who                         | Screen                       | Enters                                                   | Record                                                  | Module  |
| --- | --------------------------- | ---------------------------- | -------------------------------------------------------- | ------------------------------------------------------- | ------- |
| 1   | Admission clerk             | New admission                | As in B, specialty surgery or gynaecology                | Admission, bed                                          | 1       |
| 2   | Surgeon                     | OR board → New case          | Procedure, team, OR, time, complexity, anaesthesia       | Surgical case (scheduled)                               | 2       |
| 3   | Anaesthetist                | Case → Forms                 | Pre-anaesthesia (El-Ganzouri, Mallampati)                | Form instance                                           | 2       |
| 4   | Ward nurse                  | Case → Forms                 | Pre-op checklist                                         | Form instance                                           | 2       |
| 5   | Surgeon, patient, witness   | Case → Forms                 | Surgical and anaesthesia consent, signatures             | Signed forms with hash; event `DocumentRenderRequested` | 2       |
| 6   | Theatre nurse               | Case                         | In OR, anaesthesia start, incision                       | Milestones                                              | 2       |
| 7   | Anaesthetist                | Case → Forms                 | Intra-op anaesthesia record                              | Form instance                                           | 2       |
| 8   | Scrub and circulating nurse | Case → Counts                | Gauze and instruments; two sign-offs                     | Count sheet                                             | 2       |
| 9   | Theatre nurse               | Case                         | Closure, out of OR (closure warns on unreconciled count) | Milestones                                              | 2       |
| 10  | Theatre / PACU nurse        | Case → Usage, PACU           | Items, Aldrete every 15 minutes                          | Usage (→ Module 4), PACU assessments                    | 2 → 4   |
| 11  | Admission clerk             | Admission → Transfer         | Back to ward bed                                         | Bed assignments                                         | 1       |
| 12  | Doctor, nurse               | Ward follow-up and discharge | As in B                                                  | As in B                                                 | 2, 1, 5 |

## Scenario D: Obstetric

| #   | Who              | Screen                           | Enters                                                                                   | Record                                                      | Module  |
| --- | ---------------- | -------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------- |
| 1   | Admission clerk  | Patients, search                 | National ID                                                                              | —                                                           | 1       |
| 2   | Admission clerk  | Profile → Couples                | Links the husband (registers him if needed)                                              | Couple                                                      | 1       |
| 3   | Admission clerk  | New admission                    | Inpatient, obstetrics, pregnancy episode, companion (husband or mother), labour-ward bed | Admission, bed assignment                                   | 1       |
| 4   | Obstetrician     | Encounter → Obstetrics           | Opens or confirms pregnancy episode (G/P, LMP, EDD, risk)                                | Pregnancy episode                                           | 2       |
| 5   | Doctor, midwife  | Encounter                        | History, vitals, consent for caesarean if needed                                         | Clinical records, signed forms                              | 2       |
| 6   | Obstetrician     | Obstetrics → Delivery            | Mode, gestation, presentation, onset, parity, previous CS, newborn data                  | Delivery, newborn records; Robson group                     | 2       |
| 7   | Clerk or midwife | Obstetrics → Register newborn    | —                                                                                        | Newborn patient, mother as guardian, link on newborn record | 1       |
| 8   | Admission clerk  | New admission                    | Newborn into a nursery bed (if staying)                                                  | Admission, bed                                              | 1       |
| 9   | Doctors          | Discharge tabs (mother, newborn) | Summaries and clearance                                                                  | As in B                                                     | 2, 1, 5 |

---

# Assumptions needing sign-off (J-xx)

| ID   | Assumption                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------ |
| J-01 | Merging is limited to a records-supervisor permission (`patient.merge`); provisionally held by the administrator only.   |
| J-02 | No unmerge in the product.                                                                                               |
| J-03 | Neither record may have an active admission during a merge.                                                              |
| J-04 | Patients under 18 need a guardian on file before admission; the screen warns and accepts an override reason.             |
| J-05 | One active couple per patient. A couple needs one female and one male patient.                                           |
| J-06 | Contract client defaults to self-pay and price tier to standard; the lists are provisional mock data owned by Module 5.  |
| J-07 | Companions are recorded on the admission, not as related persons or patients.                                            |
| J-08 | One active admission per patient.                                                                                        |
| J-09 | A newborn is registered as "مولود/ة <mother's name>" ("Baby of <mother>"); sex must be male or female to register.       |
| J-10 | Routine exit needs both clinical and financial clearance; leaving against advice or absconding is recorded without them. |
| J-11 | Bed status flow vacant → occupied → awaiting exit → cleaning → vacant, plus out of service.                              |
| J-12 | Wards, rooms and beds in the mock are invented for testing; the real layout comes from the hospital.                     |
| J-20 | Escalation of abnormal vitals and critical results (who is paged, when) is not defined.                                  |
