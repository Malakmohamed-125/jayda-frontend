import type { Schemas } from '@/lib/api/schema';
import { addDays, hospitalDate } from '@/lib/dates/format';
import { type ClinicalDb, seedClinical } from './clinical-db';
import { type AtdDb, emptyAtd } from './atd-db';
import { cairoLocalToUtcIso, mockClock, weekdayOf } from './clock';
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

function seed(): MockDb {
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

const STORAGE_KEY = 'jayda.mock.db.v3';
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
export function resetMockDb(): void {
  db = seed();
  saveDb();
}

export const reference = { specialties, clinics, doctors, appointmentTypes };
