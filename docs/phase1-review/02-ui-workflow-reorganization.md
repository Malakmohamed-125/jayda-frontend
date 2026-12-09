# UI workflow reorganization proposal

Version 0.1, 2026-12-09. Answers brief section 14: "users may not understand where to start, what to do next, or which page they should use."

Scope: navigation, page order and guidance only. No clinical or business rule changes. Every screen keeps its current permission checks, and hiding a link is still never treated as security.

## 1. What makes the current screens confusing

Reviewed: the AI Studio prototype (`remix-jayda-his`) and this repository's shell (`src/app/layouts/nav-items.ts`, `home-page.tsx`, patient profile tabs).

| #   | Problem                                                                                                                                                                                                                                           | Where                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| P1  | Navigation follows the **system modules** (Patient Access, Outpatient, Clinical), which is how the architecture is split, not how staff think. A receptionist has to know that "check in" lives under Outpatient but "admit" under Patient Access | Sidebar; prototype's 10 module tabs                             |
| P2  | The home page repeats the sidebar as a grid of tiles. It shows nothing about **today's work**: who is waiting, who is booked, which bed is waiting for exit                                                                                       | `home-page.tsx`; prototype home shows role tasks as static text |
| P3  | **Two front doors** for the same first step: "Patients" (search) and "Register patient" are separate items, so staff can register a duplicate without searching first                                                                             | Sidebar                                                         |
| P4  | The patient file does not say **where the patient is in their journey** (booked, waiting, in consultation, admitted, waiting for clearance) or what the next step is. Actions are spread over six tabs                                            | Patient profile                                                 |
| P5  | After a task finishes, the screen does not offer the **logical next step** (registered → book or admit; checked in → queue; clinically cleared → financial clearance)                                                                             | Registration, booking, check-in, discharge                      |
| P6  | Tools for testers sit next to daily work: "Integration events" is under Patient Access                                                                                                                                                            | Sidebar                                                         |
| P7  | Same action, several entry points with different forms (Admit from profile vs Admissions → New admission; Book from profile vs Book page)                                                                                                         | Admissions, booking                                             |
| P8  | The prototype mixes all roles' tasks in one page with a role dropdown; the real app has proper roles but does not tell a new user which page is "theirs"                                                                                          | Prototype `App.tsx` role switcher                               |

## 2. The hospital workflow the UI should follow

From FAP B2/B3 and the Master Workflow Document (8 phases), limited to the Phase 1 modules:

```
                ┌───────────── Outpatient ─────────────┐
Find patient ─► │ Book ─► Arrive/Check in ─► Queue ─►   │ ─► Consultation (doctor) ─► Done / Follow-up
   │  (or       └───────────────────────────────────────┘
   │  register)
   │            ┌───────────── In-patient ─────────────────────────────────────────────────────────┐
   └──────────► │ Admit + bed ─► Ward care / OR (clinical) ─► Clinical clearance ─► Financial       │
                │                                              (doctor)              clearance ─► Exit│
                └──────────────────────────────────────────────────────────────────────────────────┘
```

Every staff task starts from one of two things: **a patient** (find them first) or **a work list** (today's queue, ward, beds, results).

## 3. Proposed structure

### UX-01 Role-based "Today" start page

Replace the tile grid with a start page per role. Each shows the role's live work list and at most three primary actions. Data comes from existing endpoints only.

| Role (demo user)         | Today page shows                                                                 | Primary actions                           |
| ------------------------ | -------------------------------------------------------------------------------- | ----------------------------------------- |
| Reception (`reception1`) | Today's appointments by status (booked, arrived, waiting), counts, late arrivals | Find or register patient · Book · Walk-in |
| Admission desk           | Beds: vacant, awaiting exit, cleaning; admissions waiting for exit               | Find patient · New admission · Bed board  |
| Doctor (`doctor1`)       | My day list (queue) and my in-patients; unacknowledged critical results          | Open next patient · Results               |
| Ward nurse (`nurse1`)    | Ward list with due medications and out-of-range vitals                           | Open ward · Record vitals                 |
| Billing (simulated)      | Admissions waiting for financial clearance                                       | Clear (simulated)                         |
| Admin                    | Counts per area; links to admin tools                                            | Deleted files · Integration events        |

A user with several roles sees the sections of each role, in the order above.

### UX-02 One front door: "Find or register patient"

- A single search box at the top of the shell (national ID, phone, file number, name), available on every page for users with `patient.read`.
- No match → "Register new patient" opens the registration form **with the typed national ID, phone or name already filled in**. The separate "Register patient" sidebar item is removed (the route stays).
- Booking, walk-in and admission use the same picker (already shared through `patient-access/public.ts`).

### UX-03 Patient file as the hub, with a journey bar and one "Next step"

At the top of the patient file, under the identity banner:

- A **journey bar** for the current episode: `Registered → Booked → Arrived → In consultation → Completed` for outpatients, or `Admitted → Clinically cleared → Financially cleared → Departed` for in-patients. It is derived from data the file already loads (appointments today, open admission, clearances).
- One **Next step** button that matches the state and the user's permissions (Book appointment / Check in / Open consultation / Admit / Clinical clearance / Exit). Other actions stay in a "More actions" menu.
- Tabs regrouped from six to four: **Summary** (identity, contacts, next step, alerts), **Visits and appointments**, **Stays and beds**, **Family and contacts** (related persons + couple).

### UX-04 Sidebar by work area, not by service

```
Today                         (UX-01)
Patients                      search · deleted files (admin)
Front desk                    appointments · book · queue
In-patients                   admissions · bed board
Clinical                      my day · ward · results · OR
Administration                integration events (admin, mock mode)
```

Each group shows only the items the user may open, and an empty group is hidden. Labels use staff wording from the prototype (Arabic first).

### UX-05 "What next" after every completed task

| After              | Offer                                                                               |
| ------------------ | ----------------------------------------------------------------------------------- |
| Registration       | Open file · Book appointment · Admit · Register another                             |
| Booking            | Back to today's list · Book another for this patient                                |
| Check-in / walk-in | Go to queue (with the new queue number highlighted)                                 |
| Admission          | Print admission packet · Open admission                                             |
| Clinical clearance | Shows "waiting for financial clearance" on the admission and the billing Today page |
| Exit               | Bed board (old bed now "cleaning")                                                  |

### UX-06 One way to do each task

- "Admit" from the patient file and "New admission" both open `/admissions/new?patientId=…`, the same form.
- "Book" from the patient file and from the Book page both open `/outpatient/book?patientId=…`.

### UX-07 Consistent page frame

Every page: title, one-line purpose ("Use this page to …"), breadcrumbs (Patients › Name › Admission), primary action in the same corner (inline-end in RTL), and an empty state that tells the user what to do next instead of only "no data".

### UX-08 Mapping of prototype screens

| Prototype tab / screen                                              | New place                                                          | Phase 1?            |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------- |
| Home with role tasks                                                | Today page (UX-01)                                                 | Yes                 |
| Patient Access: search, register, file                              | Patients + front door (UX-02) + patient file hub (UX-03)           | Yes                 |
| Patient Access: rooms grid, stays                                   | In-patients → Bed board, Admissions                                | Yes                 |
| Outpatient Clinics: booking, queue, doctor list                     | Front desk → Appointments, Book, Queue; Clinical → My day          | Yes                 |
| Outpatient: clinic and doctor admin                                 | Administration (not built, OP-22 CONF)                             | No                  |
| Clinical Care, Medical Records Viewer                               | Clinical → Ward, encounter pages; patient file links to encounters | Provisional (built) |
| Fertility, Inventory, Financial, Analytics, Platform, OR Scheduling | Not shown in Phase 1                                               | No                  |

## 4. Build order

1. UX-04 sidebar regroup and UX-01 Today page (shell only, no API change).
2. UX-02 front door search with prefilled registration.
3. UX-03 journey bar and Next step on the patient file; UX-06 single entry points.
4. UX-05 next-step panels; UX-07 page frame.

Each step ships with component tests, an updated Playwright journey and axe checks in Arabic and English, desktop and tablet.

## 5. What needs Malak's review

- Role list on the Today page (the hospital's real role list is still open).
- Tab regrouping on the patient file.
- Whether "Integration events" should be visible outside mock mode at all (proposal: mock and test builds only).
