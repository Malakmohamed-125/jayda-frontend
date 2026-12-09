# Module 2 = Clinical Care: scope and acceptance gaps

Version 0.1, 2026-12-09. Decision by Malak on 2026-12-09: **for Phase 1 acceptance, Module 2 means Clinical Care (FAP Module 2)**, not Outpatient.

## 1. What this changes

| Area                      | Before (RTM v0.2, DoD 2026-12-08)                                                        | Now                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 1 acceptance scope  | Patient Access (M1) + Outpatient (M8)                                                    | Patient Access (M1) + **Clinical Care (M2)**                                                                                                                                |
| Outpatient (M8)           | Accepted module                                                                          | Stays in the build. It is the front door to clinical care (consultation is opened from the doctor's day) and is in FAP phase P1, but it is no longer measured as "Module 2" |
| Clinical requirement rows | `docs/clinical-care/01-requirements-and-slice-plan.md` (CC-01 to CC-91), outside the RTM | Part of the Phase 1 RTM and Definition of Done                                                                                                                              |
| Cross-module tests        | Register → book → check in → queue → complete                                            | Also: register → admit → clinical care → clinical clearance → financial clearance (simulated) → exit; and outpatient consultation notes                                     |

## 2. Where Clinical Care stands against FAP Module 2

All FAP Module 2 functions have provisional screens (PR 7, PR 8). The table lists what still stands between them and the Phase 1 Definition of Done.

| FAP Module 2 function                                          | Built                                                                    | Gap for Phase 1 acceptance                                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Consultations and notes, history, ICD-10 problems, allergies   | Encounter workspace; amend and entered-in-error; allergy banner          | E2E for the outpatient consultation (open from My day → note → complete) exists only as part of the journey; add notes assertions |
| Nursing notes and vital signs with out-of-range highlighting   | Vitals tab with live flags and trend                                     | Nursing note E2E missing                                                                                                          |
| Medication orders and electronic chart                         | Prescribing with allergy override, chart, held, refused, missed, barcode | E2E for give, hold and overdue missing (only the allergy override is covered)                                                     |
| Orders and results, critical acknowledgement                   | Orders tab, results worklist                                             | Result entry E2E; real file upload is simulated (file name only)                                                                  |
| Surgical case register                                         | OR board, case page, milestones, team                                    | E2E for a full case (in OR → closure → PACU → done) missing                                                                       |
| Perioperative forms, counts, PACU Aldrete with 15-min reminder | Forms engine, count sheet with override, PACU panel                      | Count override and PACU reminder E2E missing                                                                                      |
| Obstetrics, delivery, newborn, Robson                          | Obstetrics tab, newborn registration link                                | E2E for delivery → newborn → register newborn missing                                                                             |
| Consents and forms engine with signatures                      | 7 templates, canvas signatures, content hash, print view                 | Consent wording is a placeholder; legal acceptance open; PDF needs the document service                                           |
| Point-of-care item usage                                       | Quick list, kit, barcode, reversals                                      | E2E missing                                                                                                                       |
| Discharge and clinical clearance                               | Discharge tab, checklist, releases financial clearance                   | Covered in admissions E2E only partly; add the clearance → exit chain                                                             |
| Tablet offline capture (FAP B5)                                | **Not built** (CC-91)                                                    | Needs approval: Dexie + vite-plugin-pwa, encryption, shared-tablet policy                                                         |

UI workflow (from `02-ui-workflow-reorganization.md`) also applies here: the encounter page has up to 11 tabs in one row. Proposal UX-09: order the tabs by role (doctor: summary, notes, orders, medications, discharge; nurse: summary, vitals, medications, consumables) and keep the rest under "More", with the allergy banner always visible.

## 3. Approvals still needed before any real use

Unchanged from the clinical completion report: C-01 vital ranges, C-02 allergy values, C-03 ICD-10 source, C-05 permissions, C-31 dose timing, C-32 allergy screen, C-33 barcode policy, C-41 Robson derivation, C-50 count override, C-51 Aldrete threshold and interval, C-60 consent text and signatures, C-70 discharge checklist. These are clinical rules and are not changed by the frontend.

## 4. Added tasks

| #   | Task                                                                                    | Tests                                  |
| --- | --------------------------------------------------------------------------------------- | -------------------------------------- |
| T15 | Merge CC-01 to CC-91 into the Phase 1 RTM; Definition of Done re-measured for M1 + M2   | —                                      |
| T16 | Clinical E2E: nursing note and vitals; medication give, hold, overdue; result entry     | Playwright + axe                       |
| T17 | Clinical E2E: full surgical case with count override and PACU; consumables and reversal | Playwright + axe                       |
| T18 | Clinical E2E: delivery → newborn → register newborn; discharge → clearances → exit      | Playwright + axe                       |
| T19 | UX-09 role-ordered encounter tabs                                                       | Component, E2E                         |
| T20 | CC-91 offline capture, only if approved                                                 | Unit (queue), integration, E2E offline |
