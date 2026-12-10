import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { addDays, hospitalDate } from '@/lib/dates/format';
import { mockClock } from '../clock';
import { contractClients, priceTiers, publish } from '../atd-db';
import {
  bookIntoSlot,
  clinicById,
  db,
  doctorById,
  reference,
  releaseSlot,
  type VisitBilling,
} from '../db';
import { checkClinicEligibility } from '@/features/outpatient/utils/clinic-eligibility';
import { authorize, json, paginate, problem, route, withIdempotency } from './http-helpers';

/** CL-07: 422 CLINIC_NOT_ELIGIBLE when the clinic does not accept this patient. */
function eligibilityProblem(clinicId: string, patient: Schemas['Patient']): Response | null {
  const clinic = clinicById(clinicId);
  if (!clinic) return null;
  const result = checkClinicEligibility(clinic.eligibility, patient, mockClock.today());
  if (result.ok) return null;
  return problem(422, 'CLINIC_NOT_ELIGIBLE', {
    errors: [{ field: result.reason, code: 'out_of_range' }],
  });
}

type Appointment = Schemas['Appointment'];
type QueueEntry = Schemas['QueueEntry'];
type QueueState = Schemas['QueueState'];

/** Request bodies are untrusted: re-check literal `true` at runtime. */
const isTrue = (value: unknown): boolean => value === true;

const dateOf = (iso: string) => hospitalDate(new Date(iso));

/** PROVISIONAL queue state machine (A-06). */
export const QUEUE_TRANSITIONS: Record<QueueState, QueueState[]> = {
  waiting: ['called', 'left'],
  called: ['in_consultation', 'waiting', 'left'],
  in_consultation: ['done'],
  done: [],
  left: [],
};

export function addEvent(
  appointmentId: string,
  event: Schemas['AppointmentEvent']['event'],
  byName: string,
  details: string | null = null,
) {
  db.appointmentEvents.push({
    appointmentId,
    event,
    at: mockClock.now().toISOString(),
    byName,
    details,
  });
}

/**
 * PROVISIONAL (10 Dec): payer, price tier, company name and episode link of an outpatient visit.
 * Returns the billing to store, or a 400 with field errors.
 */
function readBilling(
  body: {
    contractClientId?: string | null;
    priceTierId?: string | null;
    payerName?: string | null;
    episode?: Schemas['EpisodeRef'] | null;
  },
  patientId: string,
): VisitBilling | Response {
  const errors: Schemas['FieldError'][] = [];
  const client = body.contractClientId
    ? contractClients.find((c) => c.id === body.contractClientId)
    : undefined;
  if (body.contractClientId && !client) errors.push({ field: 'contractClientId', code: 'invalid' });
  if (body.priceTierId && !priceTiers.some((p) => p.id === body.priceTierId))
    errors.push({ field: 'priceTierId', code: 'invalid' });
  const payerName = body.payerName?.trim() ? body.payerName.trim() : null;
  if (client && client.kind !== 'self_pay' && !payerName)
    errors.push({ field: 'payerName', code: 'required' });
  const episode = body.episode ?? null;
  if (
    episode &&
    !linkableEpisodes(patientId).some((e) => e.type === episode.type && e.id === episode.id)
  )
    errors.push({ field: 'episode', code: 'invalid' });
  if (errors.length) return problem(400, 'VALIDATION_FAILED', { errors });
  return {
    contractClientId: client?.id ?? null,
    priceTierId: body.priceTierId ?? null,
    payerName: client && client.kind !== 'self_pay' ? payerName : null,
    episode,
  };
}

/** Active pregnancy episodes and IVF cycles of a patient, as visit links. */
export function linkableEpisodes(patientId: string): Schemas['EpisodeRef'][] {
  return [
    ...db.clinical.pregnancies
      .filter((p) => p.patientId === patientId && p.status === 'active')
      .map((p) => ({
        type: 'pregnancy' as const,
        id: p.id,
        label: p.lmp ?? '—',
      })),
    ...db.ivfCycles
      .filter((c) => c.patientId === patientId && c.status === 'active')
      .map((c) => ({ type: 'ivf_cycle' as const, id: c.id, label: c.label })),
  ];
}

function openVisitAndQueue(input: {
  patient: Schemas['Patient'];
  clinicId: string;
  doctorId: string;
  appointment: Appointment | null;
  billing?: VisitBilling;
}): { visit: Schemas['Visit']; entry: QueueEntry } {
  const now = mockClock.now().toISOString();
  const today = mockClock.today();
  const clinic = clinicById(input.clinicId);
  const doctor = doctorById(input.doctorId);
  const specialty = reference.specialties.find((s) => s.id === clinic?.specialtyId);
  const billing: VisitBilling | null =
    input.billing ??
    (input.appointment
      ? {
          contractClientId: input.appointment.contractClientId ?? null,
          priceTierId: input.appointment.priceTierId ?? null,
          payerName: input.appointment.payerName ?? null,
          episode: input.appointment.episode ?? null,
        }
      : null);
  const client = contractClients.find((c) => c.id === (billing?.contractClientId ?? 'cc-self'));
  const tier = priceTiers.find((p) => p.id === (billing?.priceTierId ?? 'pt-std'));
  db.counters.visit += 1;
  const visit: Schemas['Visit'] = {
    id: `vis-${String(db.counters.visit).padStart(5, '0')}`,
    patientId: input.patient.id,
    visitType: 'outpatient',
    specialtyNameAr: specialty?.nameAr ?? null,
    specialtyNameEn: specialty?.nameEn ?? null,
    attendingDoctorNameAr: doctor?.displayNameAr ?? null,
    attendingDoctorNameEn: doctor?.displayNameEn ?? null,
    appointmentId: input.appointment?.id ?? null,
    // Every visit records who pays and the price tier (defaults: self-pay, standard).
    contractClientNameAr: client?.nameAr ?? null,
    contractClientNameEn: client?.nameEn ?? null,
    priceTierNameAr: tier?.nameAr ?? null,
    priceTierNameEn: tier?.nameEn ?? null,
    payerName: billing?.payerName ?? null,
    episode: billing?.episode ?? null,
    status: 'open',
    openedAt: now,
    closedAt: null,
  };
  db.visits.push(visit);
  publish(db.atd, {
    occurredAt: now,
    type: 'PatientCheckedIn',
    sourceModule: 'M8',
    targetModules: ['M1'],
    aggregateId: input.appointment?.id ?? visit.id,
    summaryAr: `حضور ${input.patient.fullNameAr} وفتح زيارة عيادات خارجية`,
    summaryEn: `${input.patient.mrn} checked in; outpatient visit ${visit.id} opened`,
    payload: {
      appointmentId: input.appointment?.id ?? null,
      patientId: input.patient.id,
      clinicId: input.clinicId,
      doctorId: input.doctorId,
      visitId: visit.id,
    },
  });
  const sameQueue = db.queue.filter(
    (q) => q.queueDate === today && q.doctorId === input.doctorId && q.clinicId === input.clinicId,
  );
  db.counters.queue += 1;
  const entry: QueueEntry = {
    id: `q-${String(db.counters.queue).padStart(5, '0')}`,
    appointmentId: input.appointment?.id ?? null,
    visitId: visit.id,
    patientId: input.patient.id,
    patientNameAr: input.patient.fullNameAr,
    patientNameEn: input.patient.fullNameEn ?? null,
    patientMrn: input.patient.mrn,
    clinicId: input.clinicId,
    clinicNameAr: clinic?.nameAr ?? '',
    clinicNameEn: clinic?.nameEn ?? '',
    doctorId: input.doctorId,
    doctorNameAr: doctor?.displayNameAr ?? '',
    doctorNameEn: doctor?.displayNameEn ?? '',
    queueDate: today,
    queueNo: sameQueue.length + 1,
    scheduledAt: input.appointment?.startsAt ?? null,
    state: 'waiting',
    isWalkIn: input.appointment === null,
    checkedInAt: now,
    calledAt: null,
    startedAt: null,
    completedAt: null,
    rowVersion: 1,
  };
  db.queue.push(entry);
  return { visit, entry };
}

export function bumped(appointment: Appointment, changes: Partial<Appointment>): Appointment {
  Object.assign(appointment, changes, { rowVersion: appointment.rowVersion + 1 });
  return appointment;
}

export const outpatientHandlers = [
  route('get', '/v1/outpatient/specialties', () => {
    const auth = authorize();
    return auth instanceof Response ? auth : json(reference.specialties);
  }),
  route('get', '/v1/outpatient/clinics', ({ request }) => {
    const auth = authorize();
    if (auth instanceof Response) return auth;
    const specialtyId = new URL(request.url).searchParams.get('specialtyId');
    return json(reference.clinics.filter((c) => !specialtyId || c.specialtyId === specialtyId));
  }),
  route('get', '/v1/outpatient/doctors', ({ request }) => {
    const auth = authorize();
    if (auth instanceof Response) return auth;
    const clinicId = new URL(request.url).searchParams.get('clinicId');
    return json(reference.doctors.filter((d) => !clinicId || d.clinicIds.includes(clinicId)));
  }),
  route('get', '/v1/outpatient/appointment-types', () => {
    const auth = authorize();
    return auth instanceof Response ? auth : json(reference.appointmentTypes);
  }),

  route('get', '/v1/outpatient/slots', ({ request }) => {
    const auth = authorize(PERMISSIONS.appointmentRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const clinicId = url.searchParams.get('clinicId');
    const doctorId = url.searchParams.get('doctorId');
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    if (!clinicId || !from || !to) {
      return problem(400, 'VALIDATION_FAILED', {
        errors: [{ field: clinicId ? 'from' : 'clinicId', code: 'required' }],
      });
    }
    if (to < from || to > addDays(from, 7)) {
      return problem(400, 'VALIDATION_FAILED', { errors: [{ field: 'to', code: 'out_of_range' }] });
    }
    const now = mockClock.now().toISOString();
    const slots = db.slots
      .filter((s) => s.clinicId === clinicId && (!doctorId || s.doctorId === doctorId))
      .filter((s) => dateOf(s.startsAt) >= from && dateOf(s.startsAt) <= to)
      .map(({ maxOverbook: _m, ...s }) =>
        s.startsAt < now ? { ...s, status: 'blocked' as const, overbookRemaining: 0 } : s,
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return json(slots);
  }),

  route('get', '/v1/outpatient/appointments', ({ request }) => {
    const auth = authorize(PERMISSIONS.appointmentRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const date = url.searchParams.get('date');
    if (!date)
      return problem(400, 'VALIDATION_FAILED', { errors: [{ field: 'date', code: 'required' }] });
    const clinicId = url.searchParams.get('clinicId');
    const doctorId = url.searchParams.get('doctorId');
    const status = url.searchParams.get('status');
    const rows = db.appointments
      .filter((a) => dateOf(a.startsAt) === date)
      .filter(
        (a) => (!clinicId || a.clinicId === clinicId) && (!doctorId || a.doctorId === doctorId),
      )
      .filter((a) => !status || a.status === status)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
    return json(paginate(rows, url));
  }),

  route('get', '/v1/outpatient/payers', () => {
    const auth = authorize(PERMISSIONS.appointmentRead);
    if (auth instanceof Response) return auth;
    return json({
      contractClients,
      priceTiers,
      defaultContractClientId: 'cc-self',
      defaultPriceTierId: 'pt-std',
    });
  }),

  route('post', '/v1/outpatient/appointments', async ({ request }) => {
    const auth = authorize(PERMISSIONS.appointmentBook);
    if (auth instanceof Response) return auth;
    return withIdempotency(request, 'appointment', async () => {
      const body = (await request.json()) as Schemas['AppointmentCreate'];
      const patient = db.patients.find((p) => p.id === body.patientId);
      if (!patient) return problem(404, 'NOT_FOUND');
      if (patient.status !== 'active') return problem(422, 'PATIENT_NOT_ACTIVE');
      if (!reference.appointmentTypes.some((t) => t.id === body.typeId)) {
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'typeId', code: 'invalid' }],
        });
      }
      const slot = db.slots.find((s) => s.id === body.slotId);
      if (!slot) return problem(404, 'NOT_FOUND');
      const notEligible = eligibilityProblem(slot.clinicId, patient);
      if (notEligible) return notEligible;
      if (slot.startsAt < mockClock.now().toISOString()) return problem(409, 'SLOT_UNAVAILABLE');
      let overbook = false;
      if (slot.bookedCount >= slot.capacity) {
        if (!body.overbook) return problem(409, 'SLOT_UNAVAILABLE');
        if (!auth.permissions.includes(PERMISSIONS.appointmentOverbook))
          return problem(403, 'FORBIDDEN');
        if (slot.overbookRemaining <= 0) return problem(409, 'SLOT_UNAVAILABLE');
        overbook = true;
      }
      const image = body.attachmentImage ?? null;
      if (
        image &&
        (!/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > 1_500_000)
      )
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'attachmentImage', code: 'invalid' }],
        });
      const billing = readBilling(body, patient.id);
      if (billing instanceof Response) return billing;
      const appointment = bookIntoSlot(db, {
        billing,
        patient,
        slot,
        typeId: body.typeId,
        source: body.source,
        byName: auth.user.displayNameAr,
        overbook,
        notes: body.notes ?? null,
        attachmentImage: image,
      });
      return json(appointment, 201);
    });
  }),

  route<{ appointmentId: string }>(
    'get',
    '/v1/outpatient/appointments/:appointmentId',
    ({ params }) => {
      const auth = authorize(PERMISSIONS.appointmentRead);
      if (auth instanceof Response) return auth;
      const appointment = db.appointments.find((a) => a.id === params.appointmentId);
      if (!appointment) return problem(404, 'NOT_FOUND');
      const events = db.appointmentEvents
        .filter((e) => e.appointmentId === appointment.id)
        .map(({ appointmentId: _a, ...e }) => e);
      return json({ ...appointment, events });
    },
  ),

  route<{ appointmentId: string }>(
    'post',
    '/v1/outpatient/appointments/:appointmentId/reschedule',
    async ({ request, params }) => {
      const auth = authorize(PERMISSIONS.appointmentReschedule);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'appointment', async () => {
        const body = (await request.json()) as Schemas['RescheduleRequest'];
        const old = db.appointments.find((a) => a.id === params.appointmentId);
        if (!old) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== old.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (old.status !== 'booked') return problem(409, 'INVALID_TRANSITION');
        const slot = db.slots.find((s) => s.id === body.newSlotId);
        const patient = db.patients.find((p) => p.id === old.patientId);
        if (!slot || !patient) return problem(404, 'NOT_FOUND');
        const notEligible = eligibilityProblem(slot.clinicId, patient);
        if (notEligible) return notEligible;
        if (slot.id === old.slotId || slot.startsAt < mockClock.now().toISOString())
          return problem(409, 'SLOT_UNAVAILABLE');
        let overbook = false;
        if (slot.bookedCount >= slot.capacity) {
          if (
            !body.overbook ||
            !auth.permissions.includes(PERMISSIONS.appointmentOverbook) ||
            slot.overbookRemaining <= 0
          ) {
            return problem(409, 'SLOT_UNAVAILABLE');
          }
          overbook = true;
        }
        releaseSlot(db, old);
        const next = bookIntoSlot(db, {
          patient,
          slot,
          typeId: old.typeId,
          source: old.source,
          byName: auth.user.displayNameAr,
          overbook,
          notes: old.notes ?? null,
        });
        next.rescheduledFromId = old.id;
        bumped(old, {
          status: 'cancelled',
          cancelReasonCode: null,
          cancelReason: body.reason ?? null,
          rescheduledToId: next.id,
        });
        addEvent(old.id, 'rescheduled', auth.user.displayNameAr, next.id);
        return json(next);
      });
    },
  ),

  route<{ appointmentId: string }>(
    'post',
    '/v1/outpatient/appointments/:appointmentId/cancel',
    async ({ request, params }) => {
      const auth = authorize(PERMISSIONS.appointmentCancel);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'appointment', async () => {
        const body = (await request.json()) as Schemas['CancelRequest'];
        const appointment = db.appointments.find((a) => a.id === params.appointmentId);
        if (!appointment) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== appointment.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (appointment.status !== 'booked') return problem(409, 'INVALID_TRANSITION');
        if (!body.reason || body.reason.trim().length < 3) {
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'reason', code: 'too_short' }],
          });
        }
        releaseSlot(db, appointment);
        bumped(appointment, {
          status: 'cancelled',
          cancelReasonCode: body.reasonCode,
          cancelReason: body.reason,
        });
        addEvent(appointment.id, 'cancelled', auth.user.displayNameAr, body.reasonCode);
        return json(appointment);
      });
    },
  ),

  route<{ appointmentId: string }>(
    'post',
    '/v1/outpatient/appointments/:appointmentId/no-show',
    async ({ request, params }) => {
      const auth = authorize(PERMISSIONS.appointmentCancel);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'appointment', async () => {
        const body = (await request.json()) as Schemas['RowVersionRequest'];
        const appointment = db.appointments.find((a) => a.id === params.appointmentId);
        if (!appointment) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== appointment.rowVersion) return problem(409, 'VERSION_CONFLICT');
        // PROVISIONAL: only a booked appointment whose start time has passed can be a no-show.
        if (
          appointment.status !== 'booked' ||
          appointment.startsAt > mockClock.now().toISOString()
        ) {
          return problem(409, 'INVALID_TRANSITION');
        }
        bumped(appointment, { status: 'no_show' });
        addEvent(appointment.id, 'no_show', auth.user.displayNameAr);
        return json(appointment);
      });
    },
  ),

  route<{ appointmentId: string }>(
    'post',
    '/v1/outpatient/appointments/:appointmentId/check-in',
    async ({ request, params }) => {
      const auth = authorize(PERMISSIONS.queueCheckIn);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'queue_entry', async () => {
        const body = (await request.json()) as Schemas['CheckInRequest'];
        const appointment = db.appointments.find((a) => a.id === params.appointmentId);
        if (!appointment) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== appointment.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (!isTrue(body.identityVerified)) return problem(422, 'IDENTITY_NOT_VERIFIED');
        if (appointment.status !== 'booked' || dateOf(appointment.startsAt) !== mockClock.today()) {
          return problem(409, 'INVALID_TRANSITION');
        }
        const patient = db.patients.find((p) => p.id === appointment.patientId);
        if (!patient) return problem(404, 'NOT_FOUND');
        if (patient.status !== 'active') return problem(422, 'PATIENT_NOT_ACTIVE');
        // FAP B3 fallback: quick-registered (unverified) patients complete registration at check-in.
        if (patient.verificationStatus !== 'verified') return problem(422, 'IDENTITY_NOT_VERIFIED');
        const { visit, entry } = openVisitAndQueue({
          patient,
          clinicId: appointment.clinicId,
          doctorId: appointment.doctorId,
          appointment,
        });
        bumped(appointment, {
          status: 'arrived',
          queueEntryId: entry.id,
          queueNo: entry.queueNo,
          visitId: visit.id,
        });
        addEvent(
          appointment.id,
          'checked_in',
          auth.user.displayNameAr,
          `#${String(entry.queueNo)}`,
        );
        return json({ appointment, queueEntry: entry, visit });
      });
    },
  ),

  route('get', '/v1/outpatient/queue', ({ request }) => {
    const auth = authorize(PERMISSIONS.queueRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const date = url.searchParams.get('date');
    if (!date)
      return problem(400, 'VALIDATION_FAILED', { errors: [{ field: 'date', code: 'required' }] });
    const clinicId = url.searchParams.get('clinicId');
    const doctorId = url.searchParams.get('doctorId');
    const state = url.searchParams.get('state');
    const items = db.queue
      .filter((q) => q.queueDate === date)
      .filter(
        (q) => (!clinicId || q.clinicId === clinicId) && (!doctorId || q.doctorId === doctorId),
      )
      .filter((q) => !state || q.state === state)
      .sort((a, b) => a.doctorId.localeCompare(b.doctorId) || a.queueNo - b.queueNo);
    return json({ items, generatedAt: mockClock.now().toISOString() });
  }),

  route('post', '/v1/outpatient/queue/walk-ins', async ({ request }) => {
    const auth = authorize(PERMISSIONS.queueCheckIn);
    if (auth instanceof Response) return auth;
    return withIdempotency(request, 'queue_entry', async () => {
      const body = (await request.json()) as Schemas['WalkInRequest'];
      if (!isTrue(body.identityVerified)) return problem(422, 'IDENTITY_NOT_VERIFIED');
      const patient = db.patients.find((p) => p.id === body.patientId);
      const doctor = doctorById(body.doctorId);
      if (!patient || !doctor || !clinicById(body.clinicId)) return problem(404, 'NOT_FOUND');
      if (!doctor.clinicIds.includes(body.clinicId)) {
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'doctorId', code: 'invalid' }],
        });
      }
      if (patient.status !== 'active') return problem(422, 'PATIENT_NOT_ACTIVE');
      if (patient.verificationStatus !== 'verified') return problem(422, 'IDENTITY_NOT_VERIFIED');
      const notEligible = eligibilityProblem(body.clinicId, patient);
      if (notEligible) return notEligible;
      const billing = readBilling(body, patient.id);
      if (billing instanceof Response) return billing;
      const { visit, entry } = openVisitAndQueue({
        patient,
        clinicId: body.clinicId,
        doctorId: body.doctorId,
        appointment: null,
        billing,
      });
      return json({ appointment: null, queueEntry: entry, visit }, 201);
    });
  }),

  route<{ queueEntryId: string }>(
    'post',
    '/v1/outpatient/queue/:queueEntryId/transitions',
    async ({ request, params }) => {
      const auth = authorize(PERMISSIONS.queueTransition);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'queue_entry', async () => {
        const body = (await request.json()) as Schemas['QueueTransitionRequest'];
        const entry = db.queue.find((q) => q.id === params.queueEntryId);
        if (!entry) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== entry.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (!QUEUE_TRANSITIONS[entry.state].includes(body.to))
          return problem(409, 'INVALID_TRANSITION');
        const now = mockClock.now().toISOString();
        const changes: Partial<QueueEntry> = { state: body.to };
        if (body.to === 'called') changes.calledAt = now;
        if (body.to === 'in_consultation') changes.startedAt = now;
        if (body.to === 'done' || body.to === 'left') changes.completedAt = now;
        Object.assign(entry, changes, { rowVersion: entry.rowVersion + 1 });
        const appointment = entry.appointmentId
          ? db.appointments.find((a) => a.id === entry.appointmentId)
          : undefined;
        if (appointment) {
          if (body.to === 'in_consultation') {
            bumped(appointment, { status: 'in_consultation' });
            addEvent(appointment.id, 'started', auth.user.displayNameAr);
          } else if (body.to === 'done') {
            bumped(appointment, { status: 'completed' });
            addEvent(appointment.id, 'completed', auth.user.displayNameAr);
          }
        }
        return json(entry);
      });
    },
  ),

  route('get', '/v1/outpatient/doctors/me/day', ({ request }) => {
    const auth = authorize(PERMISSIONS.doctorDayRead);
    if (auth instanceof Response) return auth;
    const doctorId = auth.user.doctorId;
    if (!doctorId) return problem(403, 'FORBIDDEN');
    const date = new URL(request.url).searchParams.get('date') ?? mockClock.today();
    return json({
      date,
      doctorId,
      appointments: db.appointments
        .filter((a) => a.doctorId === doctorId && dateOf(a.startsAt) === date)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      queue: db.queue
        .filter((q) => q.doctorId === doctorId && q.queueDate === date)
        .sort((a, b) => a.queueNo - b.queueNo),
      generatedAt: mockClock.now().toISOString(),
    });
  }),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/appointments', ({ params }) => {
    const auth = authorize(PERMISSIONS.appointmentRead);
    if (auth instanceof Response) return auth;
    if (!db.patients.some((p) => p.id === params.patientId)) return problem(404, 'NOT_FOUND');
    return json(
      db.appointments
        .filter((a) => a.patientId === params.patientId)
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    );
  }),
];
