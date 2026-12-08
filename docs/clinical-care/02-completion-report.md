# Module 2, Clinical Care: completion report

Date: 2026-12-08. Branch `feat/clinical-care`, stacked on `docs/handover`.

**This is not clinical production readiness.** Every screen runs against provisional contracts and a stateful mock in the browser. Medication, allergy, consent, scoring and alert rules are provisional (C-xx) and must be approved by the hospital's clinical lead, and signatures by legal, before any real patient use. Authentication is simulated and is blocked from the clinical production build.

## What was built

See the build status table in [01-requirements-and-slice-plan.md](01-requirements-and-slice-plan.md#build-status-2026-12-08). In short: encounter workspace (summary, notes, vitals with trend, history, allergies and problems, orders, medications, obstetrics, forms, consumables, discharge), ward list, results worklist, operating-room board and surgical case page, and the entry point from the doctor's day.

- **Contract**: 60 clinical operations added to `src/contracts/openapi.provisional.yaml`, typed with `openapi-typescript`. Seven form templates as versioned JSON Schema plus uiSchema, compiled ahead of time by `npm run forms:generate` (no `eval`, so the strict CSP stays).
- **Writes**: every clinical write uses the critical-write path from Phase 1: idempotency key, no automatic retry, outcome verification after a lost response, `rowVersion` conflicts refresh the screen.
- **Safety cues**: sticky patient banner with allergies on every clinical screen ("no allergies recorded" is worded so it is not read as "no allergies"), out-of-range vitals flagged but never blocked, allergy warning with documented override, barcode mismatch blocks a dose, overdue doses highlighted, count reconciliation before closure, critical results stay highlighted until acknowledged, no deletion anywhere (amend, entered in error, reverse, supersede).
- **Roles**: doctors, nurses, anaesthetist and lab technician demo users with provisional permissions (C-05). The administrator can read clinical records but not write them.

## Checks run on 2026-12-08 (all passed)

| Check                                            | Result                                                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                              | passed                                                                                                                |
| `npm run lint` (`--max-warnings=0`)              | passed                                                                                                                |
| `npm run format:check`                           | passed                                                                                                                |
| `npm run forms:check`                            | passed (7 validators up to date)                                                                                      |
| `npm run test:coverage`                          | 191 tests in 25 files passed; statements 86.7%, branches 79.7%, functions 82.0%, lines 89.0% (thresholds 80/75/80/80) |
| `npm run test:e2e`                               | 46 passed (desktop and tablet), including 10 Clinical Care runs with axe (WCAG 2.2 AA tags)                           |
| `npm run build` and `npm run verify:prod-bundle` | passed; no mock artefacts in the production bundle                                                                    |

## Not done, and why

| Item                                             | Why                                                                          | What unblocks it                             |
| ------------------------------------------------ | ---------------------------------------------------------------------------- | -------------------------------------------- |
| CC-91 offline capture on tablets                 | Needs Dexie and a PWA; the brief allows them only for approved offline needs | Your approval                                |
| Real consent wording                             | No legal text was invented; templates show a placeholder                     | Approved wording from the hospital           |
| Legal acceptance of drawn signatures             | Signatures are simulated (C-60)                                              | Legal decision (FAP question 7)              |
| PDF rendering of signed forms                    | The browser print view is the fallback                                       | Backend document service                     |
| Newborn registration as a patient                | Needs a Module 1 change                                                      | Hospital decision on newborn MRNs            |
| Admissions, bed management                       | Module not built; in-patient stays are seeded in the mock                    | Admissions module                            |
| Stock deduction for consumables and doses        | Inventory module not built                                                   | Module 4                                     |
| Billing release after clinical discharge         | Billing not built; the event is simulated                                    | Billing module                               |
| Drug interactions and cross-reactivity           | Allergy screen is a text match only (C-32)                                   | Drug knowledge source chosen by the hospital |
| Critical-result escalation (who is called, when) | Not documented                                                               | Clinical lead                                |
| Real file upload for results                     | Result attachments record a file name only                                   | Backend file storage                         |

## Approvals needed before real use

C-01 vital ranges, C-02 allergy values, C-03 ICD-10 source, C-05 permissions, C-31 dose timing, C-32 allergy screen, C-33 barcode policy, C-41 Robson derivation, C-50 count override, C-51 Aldrete threshold and interval, C-60 consent text and signatures, C-70 discharge checklist.
