import type { Schemas } from '@/lib/api/schema';
import { addDays, hospitalDate } from '@/lib/dates/format';
import { type ClinicalDb, seedClinical } from './clinical-db';
import { type AtdDb, emptyAtd } from './atd-db';
import { cairoLocalToUtcIso, mockClock, weekdayOf } from './clock';
import { mockFileStore } from './file-store';
import {
  DEMO_APPOINTMENTS,
  DEMO_COUPLE,
  DEMO_PATIENTS,
  DEMO_QUEUE,
  DEMO_RELATED_PERSONS,
  DEMO_SLOT_TIMES,
  DEMO_STAYS,
  demoBeds,
} from './fixtures/demo-dataset';
import { buildPatientFixtures } from './fixtures/patients';
import {
  appointmentTypes,
  clinics,
  doctors,
  scheduleTemplates,
  specialties,
} from './fixtures/reference';

type Patient = Schemas['Patient'];
type Appointment = Schemas['Appointment'];
type QueueEntry = Schemas['QueueEntry'];

export interface StoredOperation {
  key: string;
  status: 'completed' | 'failed';
  httpStatus: number;
  resourceType: string | null;
  resourceId: string | null;
  response: unknown;
}

export type MockSlot = Schemas['Slot'] & {
  maxOverbook: number;
};

export interface MockDb {
  sessionUsername: string | null;
  patients: Patient[];
  relatedPersons: (Schemas['RelatedPerson'] & { patientId: string })[];
  visits: Schemas['Visit'][];
  slots: MockSlot[];
  appointments: Appointment[];
  appointmentEvents: (Schemas['AppointmentEvent'] & { appointmentId: string })[];
  queue: QueueEntry[];
  operations: Record<string, StoredOperation>;
  /** Audit-like record of duplicate overrides (simulated; real audit persistence is deferred). */
  duplicateOverrides: { patientId: string; candidateIds: string[]; at: string; by: string }[];
  counters: { patient: number; appointment: number; visit: number; queue: number; related: number };
  /** clinical-service state (Module 2). */
  clinical: ClinicalDb;
  /** Admissions, beds, couples, merges (Module 1) and the simulated event outbox. */
  atd: AtdDb;
  /**
   * IVF cycle references only (the IVF module is not built), so that a visit can be linked to a
   * cycle (10 Dec). Listed by GET /v1/patients/{id}/episodes.
   */
  ivfCycles: { id: string; patientId: string; label: string; status: 'active' | 'closed' }[];
}

export const SLOT_HORIZON_DAYS = 14;

function generateSlots(fromDate: string): MockSlot[] {
  const slots: MockSlot[] = [];
  for (let offset = 0; offset < SLOT_HORIZON_DAYS; offset += 1) {
    const date = addDays(fromDate, offset);
    const weekday = weekdayOf(date);
    for (const template of scheduleTemplates) {
      if (!template.weekdays.includes(weekday)) continue;
      const startIso = cairoLocalToUtcIso(date, template.start);
      const endIso = cairoLocalToUtcIso(date, template.end);
      for (
        let t = Date.parse(startIso);
        t + template.slotMinutes * 60_000 <= Date.parse(endIso);
        t += template.slotMinutes * 60_000
      ) {
        const startsAt = new Date(t).toISOString();
        slots.push({
          id: `slot-${template.doctorId}-${startsAt}`,
          clinicId: template.clinicId,
          doctorId: template.doctorId,
          startsAt,
          endsAt: new Date(t + template.slotMinutes * 60_000).toISOString(),
          capacity: 1,
          bookedCount: 0,
          status: 'open',
          overbookRemaining: template.maxOverbook,
          maxOverbook: template.maxOverbook,
        });
      }
    }
  }
  return slots;
}

export function clinicById(id: string) {
  return clinics.find((c) => c.id === id);
}
export function doctorById(id: string) {
  return doctors.find((d) => d.id === id);
}

/**
 * Which data the mock API starts from. "demo" (the browser default) is Malak's prototype data;
 * "test" is the larger synthetic dataset the automated tests are written against (deceased,
 * unverified and duplicate-looking records, many pages of results).
 */
export type MockDataset = 'demo' | 'test';
let dataset: MockDataset = 'demo';

export function setMockDataset(next: MockDataset): void {
  dataset = next;
}

function seed(): MockDb {
  return dataset === 'demo' ? seedDemo() : seedTest();
}

function seedDemo(): MockDb {
  const today = mockClock.today();
  const patients = DEMO_PATIENTS.map((p) => structuredClone(p));
  const byId = (id: string) => patients.find((p) => p.id === id);
  const visits: Schemas['Visit'][] = [];
  let visitCounter = 0;
  const atd = emptyAtd();
  atd.beds = demoBeds(mockClock.now().toISOString());
  const clinical = seedClinical({
    atd,
    patients,
    visits,
    nextVisitNo: () => {
      visitCounter += 1;
      return visitCounter;
    },
    demoStays: DEMO_STAYS.flatMap((s) => {
      const patient = byId(s.patientId);
      return patient
        ? [
            {
              patient,
              bedId: s.bedId,
              reason: s.reason,
              doctorId: s.doctorId,
              since: cairoLocalToUtcIso(addDays(today, -s.daysAgo), s.time),
              expectedDischargeDate: addDays(today, s.expectedInDays),
              contractClientId: s.payer.contractClientId,
              payerName: s.payer.payerName,
              companions: s.companions.map((c) => ({ ...c })),
            },
          ]
        : [];
    }),
  });
  // The prototype's admission numbers and discharge progress.
  for (const stay of DEMO_STAYS) {
    const admission = atd.admissions.find((a) => a.patientId === stay.patientId);
    if (!admission) continue;
    admission.admissionNo = stay.admissionCode;
    admission.packet = admission.packet.map((d) => ({
      ...d,
      barcode: d.barcode.replace(/^ADM-[\d-]+?-(?=[PWD]$)/, `${stay.admissionCode}-`),
    }));
    const staff = {
      byNameAr: 'د/ أسامه القاضي',
      byNameEn: 'Dr. Osama El-Kady',
      simulated: false,
      source: 'clinical_service' as const,
      sourceEventId: null,
    };
    if (stay.clinicallyClearedAt) {
      const at = cairoLocalToUtcIso(today, stay.clinicallyClearedAt);
      admission.clinicalClearance = { at, ...staff };
      admission.status = 'discharge_pending';
      const encounter = clinical.encounters.find((e) => e.id === admission.encounterId);
      if (encounter) {
        encounter.clinicallyDischargedAt = at;
        clinical.discharge[encounter.id] = { summary: null, done: {}, clinicallyClearedAt: at };
      }
    }
    if (stay.financiallyClearedAt) {
      admission.financialClearance = {
        at: cairoLocalToUtcIso(today, stay.financiallyClearedAt),
        byNameAr: 'ندى محمد',
        byNameEn: 'Nada Mohamed',
        // The prototype's clearance: shown as a simulation, since billing (Module 5) is not built.
        simulated: true,
        source: 'simulation',
        sourceEventId: null,
      };
      // Both clearances done: the bed waits for the patient to leave (prototype bed 105).
      const bed = atd.beds.find((b) => b.id === stay.bedId);
      if (bed) bed.status = 'awaiting_exit';
    }
  }
  const wife = byId(DEMO_COUPLE.wifeId);
  const husband = byId(DEMO_COUPLE.husbandId);
  if (wife && husband) {
    atd.couples.push({
      id: DEMO_COUPLE.id,
      wifePatientId: wife.id,
      wifeNameAr: wife.fullNameAr,
      wifeMrn: wife.mrn,
      husbandPatientId: husband.id,
      husbandNameAr: husband.fullNameAr,
      husbandMrn: husband.mrn,
      status: 'active',
      linkedAt: wife.createdAt,
      linkedByNameAr: 'نورا حلمي',
      linkedByNameEn: 'Noura Helmy',
      endedAt: null,
      endReason: null,
      rowVersion: 1,
    });
  }
  const db: MockDb = {
    sessionUsername: null,
    patients,
    relatedPersons: DEMO_RELATED_PERSONS.map((r) => structuredClone(r)),
    visits,
    slots: demoSlots(today),
    appointments: [],
    appointmentEvents: [],
    queue: [],
    operations: {},
    duplicateOverrides: [],
    // The prototype's IVF cycle IVF-2026-01 (INITIAL_IVF_CYCLES), as a reference only.
    ivfCycles: [
      {
        id: 'IVF-2026-01',
        patientId: 'pat-49629',
        label: 'دورة حقن مجهري 1 · Antagonist Protocol',
        status: 'active',
      },
    ],
    counters: {
      patient: patients.length,
      appointment: 0,
      visit: visitCounter,
      queue: 0,
      related: DEMO_RELATED_PERSONS.length,
    },
    clinical,
    atd,
  };
  const queueIds = new Map(DEMO_QUEUE.map((q) => [q.id, seedQueueEntry(db, q)]));
  for (const a of DEMO_APPOINTMENTS) {
    const patient = byId(a.patientId);
    if (!patient) continue;
    const slot = slotAt(db, a.doctorId, a.clinicId, today, a.time);
    const appointment = bookIntoSlot(db, {
      patient,
      slot,
      typeId: a.typeId,
      source: 'phone',
      byName: 'نورا حلمي',
      overbook: false,
      notes: a.notes,
    });
    const entryId = a.queueId ? queueIds.get(a.queueId) : undefined;
    const entry = db.queue.find((e) => e.id === entryId);
    if (entry) {
      // APT-1001 is checked in: it is the queue's entry Q-02.
      entry.appointmentId = appointment.id;
      Object.assign(appointment, {
        status: 'arrived',
        queueEntryId: entry.id,
        queueNo: entry.queueNo,
        visitId: entry.visitId,
      });
      const visit = db.visits.find((v) => v.id === entry.visitId);
      if (visit) visit.appointmentId = appointment.id;
    }
  }
  return db;
}

/**
 * The slot at a given local time, created if the doctor's synthetic schedule has none then:
 * the prototype's appointments keep their own times.
 */
function slotAt(db: MockDb, doctorId: string, clinicId: string, date: string, time: string) {
  const startsAt = cairoLocalToUtcIso(date, time);
  const existing = db.slots.find((s) => s.doctorId === doctorId && s.startsAt === startsAt);
  if (existing) return existing;
  const slot: MockSlot = {
    id: `slot-${doctorId}-${startsAt}`,
    clinicId,
    doctorId,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 20 * 60_000).toISOString(),
    capacity: 1,
    bookedCount: 0,
    status: 'open',
    overbookRemaining: 0,
    maxOverbook: 0,
  };
  db.slots.push(slot);
  return slot;
}

/** The prototype's booking grid: every doctor at their clinic, around the clock, every 30 minutes. */
function demoSlots(fromDate: string): MockSlot[] {
  const slots: MockSlot[] = [];
  for (let offset = 0; offset < SLOT_HORIZON_DAYS; offset += 1) {
    const date = addDays(fromDate, offset);
    for (const doctor of doctors) {
      const clinicId = doctor.clinicIds[0];
      if (!clinicId) continue;
      for (const time of DEMO_SLOT_TIMES) {
        const startsAt = cairoLocalToUtcIso(date, time);
        slots.push({
          id: `slot-${doctor.id}-${startsAt}`,
          clinicId,
          doctorId: doctor.id,
          startsAt,
          endsAt: new Date(Date.parse(startsAt) + 30 * 60_000).toISOString(),
          capacity: 1,
          bookedCount: 0,
          status: 'open',
          overbookRemaining: 0,
          maxOverbook: 0,
        });
      }
    }
  }
  return slots;
}

/** One entry of the prototype's queue, with its visit, as it stands today. */
function seedQueueEntry(db: MockDb, q: (typeof DEMO_QUEUE)[number]): string | undefined {
  const patient = db.patients.find((p) => p.id === q.patientId);
  const clinic = clinicById(q.clinicId);
  const doctor = doctorById(q.doctorId);
  if (!patient || !clinic || !doctor) return undefined;
  const specialty = specialties.find((s) => s.id === clinic.specialtyId);
  const today = mockClock.today();
  const arrivedAt = cairoLocalToUtcIso(today, q.arrived);
  db.counters.visit += 1;
  const visit: Schemas['Visit'] = {
    id: `vis-${String(db.counters.visit).padStart(5, '0')}`,
    patientId: patient.id,
    visitType: 'outpatient',
    specialtyNameAr: specialty?.nameAr ?? null,
    specialtyNameEn: specialty?.nameEn ?? null,
    attendingDoctorNameAr: doctor.displayNameAr,
    attendingDoctorNameEn: doctor.displayNameEn,
    appointmentId: null,
    status: q.state === 'done' ? 'closed' : 'open',
    openedAt: arrivedAt,
    closedAt: q.state === 'done' ? arrivedAt : null,
  };
  db.visits.push(visit);
  db.counters.queue += 1;
  const id = `q-${String(db.counters.queue).padStart(5, '0')}`;
  db.queue.push({
    id,
    appointmentId: null,
    visitId: visit.id,
    patientId: patient.id,
    patientNameAr: q.patientNameAr,
    patientNameEn: null,
    patientMrn: patient.mrn,
    clinicId: clinic.id,
    clinicNameAr: clinic.nameAr,
    clinicNameEn: clinic.nameEn,
    doctorId: doctor.id,
    doctorNameAr: doctor.displayNameAr,
    doctorNameEn: doctor.displayNameEn,
    queueDate: today,
    queueNo: q.queueNo,
    scheduledAt: cairoLocalToUtcIso(today, q.scheduled),
    state: q.state,
    isWalkIn: false,
    checkedInAt: arrivedAt,
    calledAt: q.state === 'waiting' ? null : arrivedAt,
    startedAt: q.state === 'in_consultation' || q.state === 'done' ? arrivedAt : null,
    completedAt: q.state === 'done' ? arrivedAt : null,
    rowVersion: 1,
  });
  return id;
}

function seedTest(): MockDb {
  const today = mockClock.today();
  const patients = buildPatientFixtures();
  const visits: Schemas['Visit'][] = [];
  let visitCounter = 0;
  const atd = emptyAtd();
  const clinical = seedClinical({
    atd,
    patients,
    visits,
    nextVisitNo: () => {
      visitCounter += 1;
      return visitCounter;
    },
  });
  const db: MockDb = {
    sessionUsername: null,
    patients,
    relatedPersons: [
      {
        id: 'rp-0001',
        patientId: 'pat-0001',
        relation: 'spouse',
        fullName: 'محمد أحمد عبد الرحمن',
        nationalId: null,
        phone: '01000000001',
        isGuarantor: true,
        isConsentSignatory: true,
        linkedPatientId: null,
        rowVersion: 1,
      },
    ],
    visits,
    slots: generateSlots(today),
    appointments: [],
    appointmentEvents: [],
    queue: [],
    operations: {},
    duplicateOverrides: [],
    ivfCycles: [],
    counters: {
      patient: patients.length,
      appointment: 0,
      visit: visitCounter,
      queue: 0,
      related: 1,
    },
    clinical,
    atd,
  };
  // A few appointments today for doc-1 so the day list and queue are not empty.
  const todaysDoc1 = db.slots.filter(
    (s) => s.doctorId === 'doc-1' && hospitalDate(new Date(s.startsAt)) === today,
  );
  const seeds = [patients[1], patients[2], patients[4], patients[5]];
  seeds.forEach((patient, index) => {
    const slot = todaysDoc1[index * 2];
    if (!patient || !slot) return;
    bookIntoSlot(db, {
      patient,
      slot,
      typeId: 'type-new',
      source: 'phone',
      byName: 'نورا حلمي (تجريبي)',
      overbook: false,
      notes: null,
    });
  });
  return db;
}

/** Shared booking routine used by seed and handlers. Caller has already validated availability. */
/** Who pays for an outpatient visit and what it is linked to (PROVISIONAL, 10 Dec). */
export interface VisitBilling {
  contractClientId: string | null;
  priceTierId: string | null;
  payerName: string | null;
  episode: Schemas['EpisodeRef'] | null;
}

export function bookIntoSlot(
  db: MockDb,
  input: {
    patient: Patient;
    slot: MockSlot;
    typeId: string;
    source: Appointment['source'];
    byName: string;
    overbook: boolean;
    notes: string | null;
    attachmentImage?: string | null;
    billing?: VisitBilling;
  },
): Appointment {
  const { patient, slot } = input;
  const clinic = clinicById(slot.clinicId);
  const doctor = doctorById(slot.doctorId);
  db.counters.appointment += 1;
  const now = mockClock.now().toISOString();
  const appointment: Appointment = {
    id: `apt-${String(db.counters.appointment).padStart(5, '0')}`,
    patientId: patient.id,
    patientNameAr: patient.fullNameAr,
    patientNameEn: patient.fullNameEn ?? null,
    patientMrn: patient.mrn,
    patientPhone: patient.phone,
    patientVerificationStatus: patient.verificationStatus,
    clinicId: slot.clinicId,
    clinicNameAr: clinic?.nameAr ?? '',
    clinicNameEn: clinic?.nameEn ?? '',
    doctorId: slot.doctorId,
    doctorNameAr: doctor?.displayNameAr ?? '',
    doctorNameEn: doctor?.displayNameEn ?? '',
    typeId: input.typeId,
    slotId: slot.id,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    status: 'booked',
    source: input.source,
    isOverbook: input.overbook,
    cancelReasonCode: null,
    cancelReason: null,
    rescheduledFromId: null,
    rescheduledToId: null,
    queueEntryId: null,
    queueNo: null,
    visitId: null,
    notes: input.notes,
    attachmentImage: input.attachmentImage ?? null,
    contractClientId: input.billing?.contractClientId ?? null,
    priceTierId: input.billing?.priceTierId ?? null,
    payerName: input.billing?.payerName ?? null,
    episode: input.billing?.episode ?? null,
    bookedAt: now,
    bookedByName: input.byName,
    rowVersion: 1,
  };
  if (input.overbook) slot.overbookRemaining -= 1;
  slot.bookedCount += 1;
  slot.status = slot.bookedCount >= slot.capacity ? 'booked' : 'open';
  db.appointments.push(appointment);
  db.appointmentEvents.push({
    appointmentId: appointment.id,
    event: 'booked',
    at: now,
    byName: input.byName,
    details: null,
  });
  return appointment;
}

export function releaseSlot(db: MockDb, appointment: Appointment): void {
  const slot = db.slots.find((s) => s.id === appointment.slotId);
  if (!slot) return;
  slot.bookedCount = Math.max(0, slot.bookedCount - 1);
  if (appointment.isOverbook)
    slot.overbookRemaining = Math.min(slot.maxOverbook, slot.overbookRemaining + 1);
  slot.status = slot.bookedCount >= slot.capacity ? 'booked' : 'open';
}

// v9 (13 Dec): adds clinical files, print records, safety overrides and the PACU summary on
// cases; older saved state is ignored.
const STORAGE_KEY = 'jayda.mock.db.v9';
let persist = false;

export let db: MockDb = seed();

/** Browser mode keeps synthetic mock state across reloads (sessionStorage, synthetic data only). */
export function enableMockPersistence(): void {
  persist = true;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) db = JSON.parse(raw) as MockDb;
  } catch {
    // ignore corrupt mock state
  }
}

export function saveDb(): void {
  if (!persist) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors in mock mode
  }
}

/** Deterministic reset between tests / from the dev toolbar (CHK 06). */
export function resetMockDb(next?: MockDataset): void {
  if (next) dataset = next;
  mockFileStore.clear();
  db = seed();
  saveDb();
}

export const reference = { specialties, clinics, doctors, appointmentTypes };
