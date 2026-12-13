import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { ageInYears } from '@/lib/dates/format';
import {
  admissionReference,
  admit,
  atdId,
  bedLabel,
  encounterForAdmission,
  bedRef,
  newAssignment,
  occupyBed,
  publish,
  releaseBed,
} from '../atd-db';
import { nextId } from '../clinical-db';
import { mockClock } from '../clock';
import { db } from '../db';
import { actor, Checker, isRecord, now } from './clinical-helpers';
import { authorize, json, problem, route, withIdempotency } from './http-helpers';
import { linkableEpisodes } from './outpatient';

type S = Schemas;
const P = PERMISSIONS;

const ACTIVE: S['AdmissionStatus'][] = ['admitted', 'discharge_pending'];

export function activeAdmissionOf(patientId: string): S['Admission'] | undefined {
  return db.atd.admissions.find((a) => a.patientId === patientId && ACTIVE.includes(a.status));
}

function admissionById(id: string) {
  return db.atd.admissions.find((a) => a.id === id);
}

function encounterOf(admission: S['Admission']) {
  return db.clinical.encounters.find((e) => e.id === admission.encounterId);
}

function bump(admission: S['Admission']) {
  admission.rowVersion += 1;
}

/** Writable admission with the expected rowVersion, or an error response. */
function writable(id: string, rowVersion: unknown): S['Admission'] | Response {
  const admission = admissionById(id);
  if (!admission) return problem(404, 'NOT_FOUND');
  if (!ACTIVE.includes(admission.status)) return problem(409, 'INVALID_TRANSITION');
  if (rowVersion !== admission.rowVersion) return problem(409, 'VERSION_CONFLICT');
  return admission;
}

const PHONE = /^01[0125][0-9]{8}$/;
const NATIONAL_ID = /^[23][0-9]{13}$/;

function checkCompanion(c: unknown, field: string, errors: S['FieldError'][]) {
  if (!isRecord(c)) {
    errors.push({ field, code: 'invalid_format' });
    return;
  }
  if (typeof c.fullNameAr !== 'string' || c.fullNameAr.trim().length < 2)
    errors.push({ field: `${field}.fullNameAr`, code: 'required' });
  if (typeof c.phone !== 'string' || !PHONE.test(c.phone))
    errors.push({ field: `${field}.phone`, code: 'invalid_format' });
  if (
    c.nationalId !== null &&
    (typeof c.nationalId !== 'string' || !NATIONAL_ID.test(c.nationalId))
  )
    errors.push({ field: `${field}.nationalId`, code: 'invalid_format' });
  if (typeof c.relationship !== 'string' || c.relationship.trim().length < 2)
    errors.push({ field: `${field}.relationship`, code: 'required' });
}

export const admissionHandlers = [
  route('get', '/v1/admissions/reference', () => {
    const auth = authorize(P.admissionRead);
    return auth instanceof Response ? auth : json(admissionReference());
  }),

  route('get', '/v1/admissions', ({ request }) => {
    const auth = authorize(P.admissionRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const items = db.atd.admissions
      .filter((a) => !status || a.status === status)
      .filter(
        (a) =>
          !q ||
          a.patientNameAr.includes(q) ||
          (a.patientNameEn ?? '').toLowerCase().includes(q) ||
          a.patientMrn.toLowerCase().includes(q) ||
          a.admissionNo.toLowerCase().includes(q),
      )
      .sort((a, b) => b.admittedAt.localeCompare(a.admittedAt));
    return json({ items });
  }),

  route('post', '/v1/admissions', async ({ request }) => {
    const auth = authorize(P.admissionManage);
    if (auth instanceof Response) return auth;
    const body = (await request.json()) as S['AdmissionInput'];
    return withIdempotency(request, 'admission', () => {
      const check = new Checker(body)
        .text('patientId', { required: true })
        .oneOf('admissionType', ['inpatient', 'day_case'])
        .text('attendingDoctorId', { required: true })
        .text('reason', { required: true, min: 3, max: 1000 })
        .text('expectedDischargeDate', { required: true })
        .text('contractClientId', { required: true })
        .text('priceTierId', { required: true })
        .text('bedId', { required: true });
      const errors = check.errors;
      const ref = admissionReference();
      if (body.attendingDoctorId && !ref.doctors.some((d) => d.id === body.attendingDoctorId))
        errors.push({ field: 'attendingDoctorId', code: 'invalid' });
      if (body.contractClientId && !ref.contractClients.some((c) => c.id === body.contractClientId))
        errors.push({ field: 'contractClientId', code: 'invalid' });
      const chosenClient = ref.contractClients.find((c) => c.id === body.contractClientId);
      const payerName = typeof body.payerName === 'string' ? body.payerName.trim() : '';
      if (chosenClient && chosenClient.kind !== 'self_pay') {
        if (!payerName) errors.push({ field: 'payerName', code: 'required' });
        else if (payerName.length > 120) errors.push({ field: 'payerName', code: 'too_long' });
      }
      if (body.priceTierId && !ref.priceTiers.some((t) => t.id === body.priceTierId))
        errors.push({ field: 'priceTierId', code: 'invalid' });
      const today = mockClock.today();
      if (typeof body.expectedDischargeDate === 'string') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(body.expectedDischargeDate))
          errors.push({ field: 'expectedDischargeDate', code: 'invalid_format' });
        else if (body.expectedDischargeDate < today)
          errors.push({ field: 'expectedDischargeDate', code: 'out_of_range' });
        else if (body.admissionType === 'day_case' && body.expectedDischargeDate !== today)
          errors.push({ field: 'expectedDischargeDate', code: 'out_of_range' });
      }
      const companions: unknown[] = Array.isArray(body.companions) ? body.companions : [];
      if (companions.length > 3) errors.push({ field: 'companions', code: 'out_of_range' });
      companions.forEach((c, i) => {
        checkCompanion(c, `companions.${String(i)}`, errors);
      });
      if (errors.length) return problem(400, 'VALIDATION_FAILED', { errors });

      const patient = db.patients.find((p) => p.id === body.patientId);
      if (!patient) return problem(404, 'NOT_FOUND');
      if (patient.status !== 'active') return problem(409, 'PATIENT_NOT_ACTIVE');
      if (activeAdmissionOf(patient.id)) return problem(409, 'ACTIVE_ADMISSION_EXISTS');
      // J-04: a minor needs a guardian on file, or a documented override.
      const isMinor = ageInYears(patient.birthDate, today) < 18;
      const hasGuardian = db.relatedPersons.some(
        (r) => r.patientId === patient.id && r.relation === 'guardian',
      );
      const override =
        typeof body.guardianOverrideReason === 'string' ? body.guardianOverrideReason.trim() : '';
      if (isMinor && !hasGuardian && override.length < 5)
        return problem(422, 'VALIDATION_FAILED', {
          errors: [{ field: 'guardianOverrideReason', code: 'required' }],
        });
      const bed = db.atd.beds.find((b) => b.id === body.bedId);
      if (!bed) return problem(404, 'NOT_FOUND');
      if (bed.status !== 'vacant') return problem(409, 'BED_NOT_AVAILABLE');
      if (bed.roomType === 'nursery' && ageInYears(patient.birthDate, today) >= 1)
        return problem(422, 'VALIDATION_FAILED', {
          errors: [{ field: 'bedId', code: 'invalid' }],
        });
      // Optional link to the patient's active pregnancy or IVF cycle (10 Dec: IVF added).
      const episode = body.episode
        ? linkableEpisodes(patient.id).find(
            (e) => e.type === body.episode?.type && e.id === body.episode.id,
          )
        : null;
      if (body.episode && !episode)
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'episode', code: 'invalid' }],
        });
      const at = now();
      const admission = admit({
        atd: db.atd,
        visits: db.visits,
        nextVisitNo: () => {
          db.counters.visit += 1;
          return db.counters.visit;
        },
        patient,
        bed,
        admissionType: body.admissionType,
        doctorId: body.attendingDoctorId,
        reason: body.reason.trim(),
        expectedDischargeDate: body.expectedDischargeDate,
        contractClientId: body.contractClientId,
        priceTierId: body.priceTierId,
        payerName: payerName || null,
        episode: episode ?? null,
        companions: companions as S['CompanionInput'][],
        guardianOverrideReason: override || null,
        at,
        by: actor(auth),
      });
      // Simulated clinical-service consumer of PatientAdmitted.
      const encounter = encounterForAdmission(admission, nextId(db.clinical, 'enc'));
      db.clinical.encounters.push(encounter);
      admission.encounterId = encounter.id;
      return json(admission, 201);
    });
  }),

  route<{ admissionId: string }>('get', '/v1/admissions/:admissionId', ({ params }) => {
    const auth = authorize(P.admissionRead);
    if (auth instanceof Response) return auth;
    const admission = admissionById(params.admissionId);
    return admission ? json(admission) : problem(404, 'NOT_FOUND');
  }),

  route<{ admissionId: string }>(
    'post',
    '/v1/admissions/:admissionId/transfer',
    async ({ request, params }) => {
      const auth = authorize(P.admissionManage);
      if (auth instanceof Response) return auth;
      const body = (await request.json()) as S['TransferInput'];
      return withIdempotency(request, 'admission', () => {
        const bad = new Checker(body)
          .text('toBedId', { required: true })
          .text('reason', { required: true, min: 3, max: 500 })
          .text('requestedByName', { required: true, min: 2, max: 120 })
          .response();
        if (bad) return bad;
        const admission = writable(params.admissionId, body.rowVersion);
        if (admission instanceof Response) return admission;
        if (admission.status !== 'admitted') return problem(409, 'INVALID_TRANSITION');
        const target = db.atd.beds.find((b) => b.id === body.toBedId);
        if (!target) return problem(404, 'NOT_FOUND');
        if (target.status !== 'vacant' || target.id === admission.currentBed?.bedId)
          return problem(409, 'BED_NOT_AVAILABLE');
        const at = now();
        const who = actor(auth);
        const previous = admission.bedAssignments.find((a) => a.endedAt === null);
        const previousBed = previous ? db.atd.beds.find((b) => b.id === previous.bedId) : undefined;
        // The room reference is taken before the old bed is released.
        const fromRef = previous && previousBed ? bedRef(previousBed, previous.id) : null;
        if (previous) {
          Object.assign(previous, {
            endedAt: at,
            endedByNameAr: who.nameAr,
            endedByNameEn: who.nameEn,
          });
          const oldBed = db.atd.beds.find((b) => b.id === previous.bedId);
          if (oldBed) releaseBed(oldBed, 'cleaning', at);
        }
        const next = newAssignment(
          db.atd,
          target,
          at,
          who,
          body.reason.trim(),
          body.requestedByName.trim(),
        );
        admission.bedAssignments.push(next);
        admission.currentBed = next;
        occupyBed(target, admission, at);
        bump(admission);
        const encounter = encounterOf(admission);
        if (encounter)
          Object.assign(encounter, {
            location: bedLabel(target),
            rowVersion: encounter.rowVersion + 1,
          });
        publish(db.atd, {
          type: 'PatientTransferred',
          sourceModule: 'M1',
          targetModules: ['M2', 'M5'],
          aggregateId: admission.id,
          summaryAr: `نقل ${admission.patientNameAr} من ${previous?.bedCode ?? '-'} إلى ${target.code}`,
          summaryEn: `${admission.patientMrn} moved from bed ${previous?.bedCode ?? '-'} to ${target.code}`,
          payload: {
            admissionId: admission.id,
            patientId: admission.patientId,
            transferredAt: at,
            reason: body.reason.trim(),
            priceTierId: admission.priceTierId,
            from: fromRef,
            to: bedRef(target, next.id),
          } satisfies S['PatientTransferredPayload'],
        });
        return json(admission);
      });
    },
  ),

  route<{ admissionId: string }>(
    'post',
    '/v1/admissions/:admissionId/companions',
    async ({ request, params }) => {
      const auth = authorize(P.admissionManage);
      if (auth instanceof Response) return auth;
      const body = (await request.json()) as S['CompanionInput'] & { rowVersion?: number };
      return withIdempotency(request, 'admission', () => {
        const admission = admissionById(params.admissionId);
        if (!admission) return problem(404, 'NOT_FOUND');
        if (!ACTIVE.includes(admission.status)) return problem(409, 'INVALID_TRANSITION');
        const errors: S['FieldError'][] = [];
        checkCompanion(body, 'companion', errors);
        if (errors.length)
          return problem(400, 'VALIDATION_FAILED', {
            errors: errors.map((e) => ({ ...e, field: e.field.replace('companion.', '') })),
          });
        if (admission.companions.filter((c) => !c.endedAt).length >= 3)
          return problem(422, 'VALIDATION_FAILED', {
            errors: [{ field: 'companions', code: 'out_of_range' }],
          });
        const who = actor(auth);
        admission.companions.push({
          fullNameAr: body.fullNameAr.trim(),
          nationalId: body.nationalId,
          phone: body.phone,
          relationship: body.relationship.trim(),
          id: `cmp-${String(Date.now())}-${String(admission.companions.length)}`,
          registeredAt: now(),
          registeredByNameAr: who.nameAr,
          registeredByNameEn: who.nameEn,
          endedAt: null,
        });
        bump(admission);
        return json(admission);
      });
    },
  ),

  route<{ admissionId: string; companionId: string }>(
    'post',
    '/v1/admissions/:admissionId/companions/:companionId/end',
    async ({ request, params }) => {
      const auth = authorize(P.admissionManage);
      if (auth instanceof Response) return auth;
      const body = (await request.json()) as S['RowVersionInput'];
      return withIdempotency(request, 'admission', () => {
        const admission = writable(params.admissionId, body.rowVersion);
        if (admission instanceof Response) return admission;
        const companion = admission.companions.find((c) => c.id === params.companionId);
        if (!companion) return problem(404, 'NOT_FOUND');
        if (companion.endedAt) return problem(409, 'INVALID_TRANSITION');
        companion.endedAt = now();
        bump(admission);
        return json(admission);
      });
    },
  ),

  route<{ admissionId: string }>(
    'post',
    '/v1/admissions/:admissionId/packet',
    async ({ request, params }) => {
      const auth = authorize(P.admissionManage);
      if (auth instanceof Response) return auth;
      const body = (await request.json()) as S['RowVersionInput'];
      return withIdempotency(request, 'admission', () => {
        const admission = writable(params.admissionId, body.rowVersion);
        if (admission instanceof Response) return admission;
        admission.packetRequestedAt = now();
        bump(admission);
        publish(db.atd, {
          type: 'AdmissionPacketRequested',
          sourceModule: 'M1',
          targetModules: ['DOCS'],
          aggregateId: admission.id,
          summaryAr: 'إعادة طلب مستندات الدخول',
          summaryEn: 'Admission packet requested again',
          payload: { admissionId: admission.id, documents: admission.packet.map((d) => d.kind) },
        });
        return json(admission);
      });
    },
  ),

  route<{ admissionId: string }>(
    'post',
    '/v1/admissions/:admissionId/packet/prints',
    async ({ request, params }) => {
      const auth = authorize(P.admissionRead);
      if (auth instanceof Response) return auth;
      const body = (await request.json()) as S['PacketPrintInput'];
      return withIdempotency(request, 'admission', () => {
        const kinds = ['admission_permit', 'wristband', 'door_card'];
        const documents = Array.isArray(body.documents) ? body.documents : [];
        const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
        if (!documents.length || documents.some((d) => !kinds.includes(d)) || reason.length > 300)
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: documents.length ? 'reason' : 'documents', code: 'invalid' }],
          });
        const admission = admissionById(params.admissionId);
        if (!admission) return problem(404, 'NOT_FOUND');
        const who = actor(auth);
        // A print-request record only: the browser printed the page; nothing is rendered or stored.
        const record: S['PacketPrintRecord'] = {
          id: atdId(db.atd, 'prt'),
          at: now(),
          byNameAr: who.nameAr,
          byNameEn: who.nameEn,
          documents,
          isReprint: admission.packetPrints.length > 0,
          reason: reason || null,
          barcodes: admission.packet
            .filter((d) => documents.includes(d.kind))
            .map((d) => d.barcode),
          storedDocumentId: null,
        };
        admission.packetPrints.push(record);
        bump(admission);
        return json(record, 201);
      });
    },
  ),

  route<{ admissionId: string }>(
    'post',
    '/v1/admissions/:admissionId/financial-clearance',
    async ({ request, params }) => {
      const auth = authorize(P.financialClearanceSimulate);
      if (auth instanceof Response) return auth;
      const body = (await request.json()) as S['RowVersionInput'];
      return withIdempotency(request, 'admission', () => {
        const admission = writable(params.admissionId, body.rowVersion);
        if (admission instanceof Response) return admission;
        if (admission.financialClearance) return problem(409, 'INVALID_TRANSITION');
        const who = actor(auth);
        // SIMULATION of billing (Module 5 is not built): publish the AccountCleared event that
        // billing would send, then apply it through the same consumer a real event will use.
        const event: S['AccountClearedEvent'] = {
          eventId: atdId(db.atd, 'evt-sim'),
          admissionId: admission.id,
          accountId: null,
          clearedAt: now(),
          clearedByNameAr: who.nameAr,
          clearedByNameEn: who.nameEn,
        };
        publish(db.atd, {
          occurredAt: event.clearedAt,
          type: 'AccountCleared',
          sourceModule: 'M5',
          targetModules: ['M1'],
          aggregateId: admission.id,
          summaryAr: 'إخلاء طرف مالي (محاكاة، نظام الحسابات غير مبني)',
          summaryEn: 'Financial clearance (SIMULATED; billing is not built)',
          payload: { ...event, simulated: true },
        });
        applyAccountCleared(event, 'simulation');
        return json(admission);
      });
    },
  ),

  route<{ admissionId: string }>(
    'post',
    '/v1/admissions/:admissionId/exit',
    async ({ request, params }) => {
      const auth = authorize(P.admissionManage);
      if (auth instanceof Response) return auth;
      const body = (await request.json()) as S['ExitInput'];
      return withIdempotency(request, 'admission', () => {
        const bad = new Checker(body)
          .oneOf('dischargeType', ['routine', 'against_medical_advice', 'absconded'])
          .response();
        if (bad) return bad;
        const admission = writable(params.admissionId, body.rowVersion);
        if (admission instanceof Response) return admission;
        const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
        if (body.dischargeType === 'routine') {
          if (!admission.clinicalClearance || !admission.financialClearance)
            return problem(422, 'CLEARANCE_REQUIRED');
        } else if (reason.length < 5) {
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'reason', code: 'required' }],
          });
        }
        // Condition at discharge (10 Dec, provisional): routine defaults to the doctor's signed
        // summary; against medical advice needs it; absconded has none. No "deceased" here.
        const given = body.conditionAtDischarge ?? null;
        if (given !== null && !['improved', 'stable', 'referred', 'against_advice'].includes(given))
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'conditionAtDischarge', code: 'invalid' }],
          });
        if (body.dischargeType === 'against_medical_advice' && given === null)
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'conditionAtDischarge', code: 'required' }],
          });
        const signed = admission.encounterId
          ? db.clinical.discharge[admission.encounterId]?.summary
          : null;
        const dischargeCondition =
          body.dischargeType === 'absconded'
            ? null
            : (given ?? (signed?.status === 'signed' ? signed.dischargeCondition : null));
        const at = now();
        const who = actor(auth);
        const current = admission.bedAssignments.find((a) => a.endedAt === null);
        const currentBed = current ? db.atd.beds.find((b) => b.id === current.bedId) : undefined;
        const departedRef = current && currentBed ? bedRef(currentBed, current.id) : null;
        if (current) {
          Object.assign(current, {
            endedAt: at,
            endedByNameAr: who.nameAr,
            endedByNameEn: who.nameEn,
          });
          const bed = db.atd.beds.find((b) => b.id === current.bedId);
          if (bed) releaseBed(bed, 'cleaning', at);
        }
        Object.assign(admission, {
          status: 'discharged',
          currentBed: null,
          dischargedAt: at,
          dischargeType: body.dischargeType,
          dischargeReason: reason || null,
          dischargeCondition,
        });
        bump(admission);
        const visit = db.visits.find((v) => v.id === admission.visitId);
        if (visit) Object.assign(visit, { status: 'closed', closedAt: at });
        // Simulated clinical-service consumer: the encounter ends; records stay readable.
        const encounter = encounterOf(admission);
        if (encounter && encounter.status === 'open')
          Object.assign(encounter, {
            status: 'completed',
            endedAt: at,
            rowVersion: encounter.rowVersion + 1,
          });
        publish(db.atd, {
          type: 'PatientDischarged',
          sourceModule: 'M1',
          targetModules: ['M2', 'M5'],
          aggregateId: admission.id,
          summaryAr: `خروج ${admission.patientNameAr}`,
          summaryEn: `${admission.patientMrn} left the hospital (${body.dischargeType})`,
          payload: {
            admissionId: admission.id,
            patientId: admission.patientId,
            dischargeType: body.dischargeType,
            at,
            bed: departedRef,
          } satisfies S['PatientDischargedPayload'],
        });
        return json(admission);
      });
    },
  ),

  route('get', '/v1/beds', () => {
    const auth = authorize(P.admissionRead);
    return auth instanceof Response ? auth : json({ items: db.atd.beds });
  }),

  route<{ bedId: string }>('post', '/v1/beds/:bedId/status', async ({ request, params }) => {
    const auth = authorize(P.bedStatusManage);
    if (auth instanceof Response) return auth;
    const body = (await request.json()) as S['BedStatusInput'];
    return withIdempotency(request, 'bed', () => {
      const bad = new Checker(body)
        .oneOf('status', ['vacant', 'cleaning', 'out_of_service'])
        .response();
      if (bad) return bad;
      const bed = db.atd.beds.find((b) => b.id === params.bedId);
      if (!bed) return problem(404, 'NOT_FOUND');
      if (body.rowVersion !== bed.rowVersion) return problem(409, 'VERSION_CONFLICT');
      // J-11: occupied and awaiting-exit beds change only through admission, transfer and exit.
      const allowed: Partial<Record<S['BedStatus'], S['BedStatus'][]>> = {
        cleaning: ['vacant', 'out_of_service'],
        vacant: ['out_of_service'],
        out_of_service: ['vacant'],
      };
      if (!allowed[bed.status]?.includes(body.status)) return problem(409, 'INVALID_TRANSITION');
      if (body.status === 'out_of_service' && (body.reason ?? '').trim().length < 3)
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'reason', code: 'required' }],
        });
      releaseBed(bed, body.status, now());
      return json(bed);
    });
  }),

  route('get', '/v1/integration/events', ({ request }) => {
    const auth = authorize(P.integrationEventsRead);
    if (auth instanceof Response) return auth;
    const type = new URL(request.url).searchParams.get('type');
    return json({ items: db.atd.events.filter((e) => !type || e.type === type) });
  }),
];

/**
 * Simulated Module 1 consumer of ClinicalDischargeCompleted: the admission waits for financial
 * clearance and the bed shows "awaiting exit". Called by the clinical-service mock.
 */
export function onClinicalClearance(
  encounter: S['Encounter'],
  who: { nameAr: string; nameEn: string },
  at: string,
) {
  const admission = db.atd.admissions.find((a) => a.encounterId === encounter.id);
  publish(db.atd, {
    type: 'ClinicalDischargeCompleted',
    sourceModule: 'M2',
    targetModules: ['M1', 'M5'],
    aggregateId: encounter.id,
    summaryAr: `إخلاء طرف طبي ${encounter.patientNameAr}`,
    summaryEn: `Clinical clearance completed for ${encounter.patientMrn}`,
    payload: { encounterId: encounter.id, admissionId: admission?.id ?? null, at },
  });
  if (!admission || admission.status !== 'admitted') return;
  admission.clinicalClearance = {
    at,
    byNameAr: who.nameAr,
    byNameEn: who.nameEn,
    simulated: false,
    source: 'clinical_service',
    sourceEventId: db.atd.events[0]?.id ?? null,
  };
  admission.status = 'discharge_pending';
  bump(admission);
  const bed = db.atd.beds.find((b) => b.id === admission.currentBed?.bedId);
  if (bed) releaseBed(bed, 'awaiting_exit', at);
}

/**
 * Module 1 consumer of billing's AccountCleared event (13 Dec). The real billing-service will
 * deliver the event (source `billing_event`); until then the simulate endpoint calls this with
 * source `simulation`. Financial clearance never touches the clinical clearance.
 */
export function applyAccountCleared(
  event: S['AccountClearedEvent'],
  source: 'billing_event' | 'simulation',
): S['Admission'] | null {
  const admission = db.atd.admissions.find((a) => a.id === event.admissionId);
  if (!admission || !ACTIVE.includes(admission.status) || admission.financialClearance) return null;
  admission.financialClearance = {
    at: event.clearedAt,
    byNameAr: event.clearedByNameAr,
    byNameEn: event.clearedByNameEn,
    simulated: source === 'simulation',
    source,
    sourceEventId: event.eventId,
  };
  bump(admission);
  return admission;
}
