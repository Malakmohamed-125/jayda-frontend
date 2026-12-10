import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { publish } from '../atd-db';
import { db } from '../db';
import { clinicalReference, icd10Subset } from '../fixtures/clinical-reference';
import {
  actor,
  authorizeAny,
  bump,
  Checker,
  isRecord,
  encounterById,
  now,
  patientExists,
  writableEncounter,
} from './clinical-helpers';
import { addEvent, bumped } from './outpatient';
import { authorize, json, problem, route, withIdempotency } from './http-helpers';

type S = Schemas;
const P = PERMISSIONS;
const newest = <T>(items: T[], key: (t: T) => string) =>
  [...items].sort((a, b) => key(b).localeCompare(key(a)));

const HISTORY_CONDITIONS = [
  'hypertension',
  'diabetes',
  'heartDisease',
  'liverDisease',
  'chestDisease',
  'kidneyDisease',
  'contactLenses',
  'pacemaker',
  'anemia',
  'bleedingTendency',
  'thrombosis',
  'allergy',
  'dentures',
  'hearingAid',
  'anesthesiaProblem',
] as const;

/** Simulated ConsultationStarted / ConsultationCompleted consumption by outpatient-service. */
function moveQueue(queueEntryId: string | null, to: 'in_consultation' | 'done', byName: string) {
  const entry = db.queue.find((q) => q.id === queueEntryId);
  if (!entry || entry.state === to || entry.state === 'done' || entry.state === 'left') return;
  const at = now();
  publish(db.atd, {
    type: to === 'done' ? 'ConsultationCompleted' : 'ConsultationStarted',
    sourceModule: 'M2',
    targetModules: ['M8'],
    aggregateId: entry.id,
    summaryAr: `${to === 'done' ? 'انتهاء' : 'بدء'} كشف ${entry.patientNameAr}`,
    summaryEn: `Consultation ${to === 'done' ? 'completed' : 'started'} for ${entry.patientMrn}`,
    payload: { queueEntryId: entry.id, visitId: entry.visitId, at },
  });
  Object.assign(entry, {
    state: to,
    ...(to === 'in_consultation' ? { startedAt: entry.startedAt ?? at } : { completedAt: at }),
    rowVersion: entry.rowVersion + 1,
  });
  const appointment = db.appointments.find((a) => a.id === entry.appointmentId);
  if (!appointment) return;
  if (to === 'in_consultation' && appointment.status !== 'in_consultation') {
    bumped(appointment, { status: 'in_consultation' });
    addEvent(appointment.id, 'started', byName);
  } else if (to === 'done') {
    bumped(appointment, { status: 'completed' });
    addEvent(appointment.id, 'completed', byName);
  }
}

export const clinicalRecordHandlers = [
  route('get', '/v1/clinical/reference', () => {
    const auth = authorize(P.clinicalRead);
    return auth instanceof Response ? auth : json(clinicalReference);
  }),

  route('get', '/v1/clinical/icd10', ({ request }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const q = (new URL(request.url).searchParams.get('q') ?? '').trim().toLowerCase();
    if (q.length < 2)
      return problem(400, 'VALIDATION_FAILED', { errors: [{ field: 'q', code: 'too_short' }] });
    const items = icd10Subset.filter(
      (c) =>
        c.code.toLowerCase().startsWith(q) ||
        c.descriptionEn.toLowerCase().includes(q) ||
        c.descriptionAr.includes(q),
    );
    return json({ items: items.slice(0, 20) });
  }),

  route('get', '/v1/clinical/encounters', ({ request }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const patientId = url.searchParams.get('patientId');
    const status = url.searchParams.get('status');
    const type = url.searchParams.get('type');
    const items = newest(db.clinical.encounters, (e) => e.startedAt).filter(
      (e) =>
        (!patientId || e.patientId === patientId) &&
        (!status || e.status === status) &&
        (!type || e.encounterType === type),
    );
    return json({ items });
  }),

  route('post', '/v1/clinical/encounters', async ({ request }) => {
    const auth = authorize(P.encounterManage);
    if (auth instanceof Response) return auth;
    return withIdempotency(request, 'encounter', async () => {
      const body = (await request.json()) as S['EncounterStart'];
      const entry = db.queue.find((q) => q.id === body.queueEntryId);
      if (!entry) return problem(404, 'NOT_FOUND');
      if (entry.state === 'done' || entry.state === 'left')
        return problem(409, 'INVALID_TRANSITION');
      if (auth.user.doctorId && entry.doctorId !== auth.user.doctorId)
        return problem(403, 'FORBIDDEN');
      const existing = db.clinical.encounters.find((e) => e.queueEntryId === entry.id);
      const byName = auth.user.displayNameAr;
      if (existing) {
        moveQueue(entry.id, 'in_consultation', byName);
        return json(existing, 201);
      }
      const patient = db.patients.find((p) => p.id === entry.patientId);
      if (!patient || !entry.visitId) return problem(404, 'NOT_FOUND');
      db.clinical.seq += 1;
      const encounter: S['Encounter'] = {
        id: `enc-${String(db.clinical.seq).padStart(5, '0')}`,
        patientId: patient.id,
        patientNameAr: patient.fullNameAr,
        patientNameEn: patient.fullNameEn ?? null,
        patientMrn: patient.mrn,
        patientSex: patient.sex,
        patientBirthDate: patient.birthDate,
        visitId: entry.visitId,
        encounterType: 'outpatient',
        status: 'open',
        attendingNameAr: entry.doctorNameAr,
        attendingNameEn: entry.doctorNameEn,
        location: entry.clinicNameAr,
        startedAt: now(),
        endedAt: null,
        queueEntryId: entry.id,
        clinicallyDischargedAt: null,
        rowVersion: 1,
      };
      db.clinical.encounters.push(encounter);
      moveQueue(entry.id, 'in_consultation', byName);
      return json(encounter, 201);
    });
  }),

  route<{ encounterId: string }>('get', '/v1/clinical/encounters/:encounterId', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const encounter = encounterById(params.encounterId);
    return encounter ? json(encounter) : problem(404, 'NOT_FOUND');
  }),

  route<{ encounterId: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/complete',
    async ({ request, params }) => {
      const auth = authorize(P.encounterManage);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'encounter', async () => {
        const body = (await request.json()) as S['RowVersionOnly'];
        const encounter = encounterById(params.encounterId);
        if (!encounter) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== encounter.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (encounter.status !== 'open' || encounter.encounterType !== 'outpatient')
          return problem(409, 'INVALID_TRANSITION');
        bump(encounter, { status: 'completed', endedAt: now() });
        moveQueue(encounter.queueEntryId, 'done', auth.user.displayNameAr);
        return json(encounter);
      });
    },
  ),

  route<{ encounterId: string }>(
    'get',
    '/v1/clinical/encounters/:encounterId/notes',
    ({ request, params }) => {
      const auth = authorize(P.clinicalRead);
      if (auth instanceof Response) return auth;
      if (!encounterById(params.encounterId)) return problem(404, 'NOT_FOUND');
      const noteType = new URL(request.url).searchParams.get('noteType');
      const items = newest(
        db.clinical.notes.filter(
          (n) => n.encounterId === params.encounterId && (!noteType || n.noteType === noteType),
        ),
        (n) => n.notedAt,
      );
      return json({ items });
    },
  ),

  route<{ encounterId: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/notes',
    async ({ request, params }) => {
      const auth = authorizeAny(P.doctorNoteWrite, P.nursingWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'clinical_note', async () => {
        const body = (await request.json()) as S['NoteCreate'];
        const invalid = new Checker(body)
          .oneOf('noteType', ['doctor', 'nursing', 'preop', 'discharge', 'consult'])
          .text('body', { min: 1, max: 8000, required: true })
          .text('remarks', { max: 500 })
          .response();
        if (invalid) return invalid;
        const needed = body.noteType === 'nursing' ? P.nursingWrite : P.doctorNoteWrite;
        if (!auth.permissions.includes(needed)) return problem(403, 'FORBIDDEN');
        const encounter = writableEncounter(params.encounterId);
        if (encounter instanceof Response) return encounter;
        const who = actor(auth);
        db.clinical.seq += 1;
        const note: S['ClinicalNote'] = {
          id: `note-${String(db.clinical.seq).padStart(5, '0')}`,
          encounterId: encounter.id,
          patientId: encounter.patientId,
          noteType: body.noteType,
          body: body.body.trim(),
          remarks: body.remarks?.trim() || null,
          authorNameAr: who.nameAr,
          authorNameEn: who.nameEn,
          notedAt: now(),
          status: 'current',
          amendsNoteId: null,
          amendedByNoteId: null,
          correctionReason: null,
        };
        db.clinical.notes.push(note);
        return json(note, 201);
      });
    },
  ),

  route<{ noteId: string }>(
    'post',
    '/v1/clinical/notes/:noteId/amend',
    async ({ request, params }) => {
      const auth = authorizeAny(P.doctorNoteWrite, P.nursingWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'clinical_note', async () => {
        const body = (await request.json()) as S['NoteAmend'];
        const invalid = new Checker(body)
          .text('body', { min: 1, max: 8000, required: true })
          .text('reason', { min: 3, max: 500, required: true })
          .response();
        if (invalid) return invalid;
        const original = db.clinical.notes.find((n) => n.id === params.noteId);
        if (!original) return problem(404, 'NOT_FOUND');
        if (original.authorNameAr !== auth.user.displayNameAr) return problem(403, 'FORBIDDEN');
        if (original.status !== 'current') return problem(409, 'INVALID_TRANSITION');
        const encounter = writableEncounter(original.encounterId);
        if (encounter instanceof Response) return encounter;
        db.clinical.seq += 1;
        const amendment: S['ClinicalNote'] = {
          ...original,
          id: `note-${String(db.clinical.seq).padStart(5, '0')}`,
          body: body.body.trim(),
          notedAt: now(),
          status: 'current',
          amendsNoteId: original.id,
          amendedByNoteId: null,
          correctionReason: body.reason.trim(),
        };
        Object.assign(original, { status: 'amended', amendedByNoteId: amendment.id });
        db.clinical.notes.push(amendment);
        return json(amendment, 201);
      });
    },
  ),

  route<{ noteId: string }>(
    'post',
    '/v1/clinical/notes/:noteId/entered-in-error',
    async ({ request, params }) => {
      const auth = authorizeAny(P.doctorNoteWrite, P.nursingWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'clinical_note', async () => {
        const body = (await request.json()) as S['NoteErrorMark'];
        const invalid = new Checker(body)
          .text('reason', { min: 3, max: 500, required: true })
          .response();
        if (invalid) return invalid;
        const note = db.clinical.notes.find((n) => n.id === params.noteId);
        if (!note) return problem(404, 'NOT_FOUND');
        if (note.authorNameAr !== auth.user.displayNameAr) return problem(403, 'FORBIDDEN');
        if (note.status !== 'current') return problem(409, 'INVALID_TRANSITION');
        Object.assign(note, { status: 'entered_in_error', correctionReason: body.reason.trim() });
        return json(note);
      });
    },
  ),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/clinical-summary', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
    const mine = <T extends { patientId: string }>(items: T[]) =>
      items.filter((i) => i.patientId === params.patientId);
    const summary: S['ClinicalSummary'] = {
      patientId: params.patientId,
      allergies: mine(db.clinical.allergies).filter((a) => a.status === 'active'),
      problems: mine(db.clinical.problems).filter((p) => p.status === 'active'),
      latestVitals: newest(mine(db.clinical.vitals), (v) => v.takenAt)[0] ?? null,
      latestHistory: newest(mine(db.clinical.history), (h) => h.recordedAt)[0] ?? null,
      activePregnancy: mine(db.clinical.pregnancies).find((p) => p.status === 'active') ?? null,
    };
    return json(summary);
  }),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/history', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
    return json({
      items: newest(
        db.clinical.history.filter((h) => h.patientId === params.patientId),
        (h) => h.recordedAt,
      ),
    });
  }),

  route<{ patientId: string }>(
    'post',
    '/v1/patients/:patientId/history',
    async ({ request, params }) => {
      const auth = authorize(P.historyWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'history', async () => {
        const body = (await request.json()) as S['HistoryCreate'];
        if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
        const check = new Checker(body)
          .oneOf('answeredBy', ['patient', 'relative'])
          .text('answeredByName', { min: 2, max: 120, required: true })
          .text('reasonForVisit', { max: 300 })
          .text('regularMedication', { max: 500 })
          .text('allergyDetails', { max: 300 })
          .text('previousSurgeries', { max: 500 })
          .dateTime('lastOralIntakeAt', { notFuture: true });
        const conditions: Record<string, unknown> = isRecord(body.conditions)
          ? body.conditions
          : {};
        HISTORY_CONDITIONS.forEach((c) => {
          if (typeof conditions[c] !== 'boolean')
            check.errors.push({ field: `conditions.${c}`, code: 'required' });
        });
        // 10 Dec: an allergy answered "yes" needs the allergen and reaction.
        if (conditions.allergy === true && (body.allergyDetails?.trim().length ?? 0) < 2)
          check.errors.push({ field: 'allergyDetails', code: 'required' });
        const invalid = check.response();
        if (invalid) return invalid;
        const who = actor(auth);
        db.clinical.seq += 1;
        const record: S['HistoryQuestionnaire'] = {
          id: `hist-${String(db.clinical.seq).padStart(5, '0')}`,
          patientId: params.patientId,
          encounterId: body.encounterId ?? null,
          reasonForVisit: body.reasonForVisit ?? null,
          conditions: body.conditions,
          regularMedication: body.regularMedication ?? null,
          allergyDetails: body.conditions.allergy ? body.allergyDetails?.trim() || null : null,
          previousSurgeries: body.previousSurgeries ?? null,
          previousGeneralAnesthesia: body.previousGeneralAnesthesia ?? null,
          smoker: body.smoker ?? null,
          lastOralIntakeAt: body.lastOralIntakeAt ?? null,
          answeredBy: body.answeredBy,
          answeredByName: body.answeredByName.trim(),
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
          recordedAt: now(),
        };
        db.clinical.history.push(record);
        return json(record, 201);
      });
    },
  ),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/allergies', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
    return json({
      items: newest(
        db.clinical.allergies.filter((a) => a.patientId === params.patientId),
        (a) => a.recordedAt,
      ),
    });
  }),

  route<{ patientId: string }>(
    'post',
    '/v1/patients/:patientId/allergies',
    async ({ request, params }) => {
      const auth = authorize(P.allergyWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'allergy', async () => {
        const body = (await request.json()) as S['AllergyCreate'];
        if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .text('substance', { min: 2, max: 120, required: true })
          .text('reaction', { max: 300 })
          .oneOf('severity', ['mild', 'moderate', 'severe', 'unknown'])
          .response();
        if (invalid) return invalid;
        const duplicate = db.clinical.allergies.some(
          (a) =>
            a.patientId === params.patientId &&
            a.status === 'active' &&
            a.substance.trim().toLowerCase() === body.substance.trim().toLowerCase(),
        );
        if (duplicate)
          return problem(409, 'VALIDATION_FAILED', {
            errors: [{ field: 'substance', code: 'not_unique' }],
          });
        const who = actor(auth);
        db.clinical.seq += 1;
        const allergy: S['Allergy'] = {
          id: `alg-${String(db.clinical.seq).padStart(5, '0')}`,
          patientId: params.patientId,
          substance: body.substance.trim(),
          reaction: body.reaction?.trim() || null,
          severity: body.severity,
          status: 'active',
          recordedAt: now(),
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
          rowVersion: 1,
        };
        db.clinical.allergies.push(allergy);
        return json(allergy, 201);
      });
    },
  ),

  route<{ allergyId: string }>(
    'post',
    '/v1/clinical/allergies/:allergyId/status',
    async ({ request, params }) => {
      const auth = authorize(P.allergyWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'allergy', async () => {
        const body = (await request.json()) as S['StatusChange'];
        const allergy = db.clinical.allergies.find((a) => a.id === params.allergyId);
        if (!allergy) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .oneOf('status', ['inactive', 'entered_in_error'])
          .text('reason', { min: 3, max: 500, required: body.status === 'entered_in_error' })
          .response();
        if (invalid) return invalid;
        if (body.rowVersion !== allergy.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (allergy.status !== 'active') return problem(409, 'INVALID_TRANSITION');
        return json(bump(allergy, { status: body.status as S['Allergy']['status'] }));
      });
    },
  ),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/problems', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
    return json({
      items: newest(
        db.clinical.problems.filter((p) => p.patientId === params.patientId),
        (p) => p.recordedAt,
      ),
    });
  }),

  route<{ patientId: string }>(
    'post',
    '/v1/patients/:patientId/problems',
    async ({ request, params }) => {
      const auth = authorize(P.problemWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'problem', async () => {
        const body = (await request.json()) as S['ProblemCreate'];
        if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
        const check = new Checker(body)
          .text('icd10Code', { min: 3, max: 10, required: true })
          .text('description', { min: 2, max: 300, required: true });
        if (
          typeof body.icd10Code === 'string' &&
          !/^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/.test(body.icd10Code)
        )
          check.errors.push({ field: 'icd10Code', code: 'invalid_format' });
        if (body.onset && body.onset > now().slice(0, 10))
          check.errors.push({ field: 'onset', code: 'out_of_range' });
        const invalid = check.response();
        if (invalid) return invalid;
        const who = actor(auth);
        db.clinical.seq += 1;
        const record: S['ClinicalProblem'] = {
          id: `prb-${String(db.clinical.seq).padStart(5, '0')}`,
          patientId: params.patientId,
          icd10Code: body.icd10Code,
          description: body.description.trim(),
          onset: body.onset ?? null,
          status: 'active',
          recordedAt: now(),
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
          rowVersion: 1,
        };
        db.clinical.problems.push(record);
        return json(record, 201);
      });
    },
  ),

  route<{ problemId: string }>(
    'post',
    '/v1/clinical/problems/:problemId/status',
    async ({ request, params }) => {
      const auth = authorize(P.problemWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'problem', async () => {
        const body = (await request.json()) as S['StatusChange'];
        const record = db.clinical.problems.find((p) => p.id === params.problemId);
        if (!record) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .oneOf('status', ['resolved', 'entered_in_error'])
          .text('reason', { min: 3, max: 500, required: body.status === 'entered_in_error' })
          .response();
        if (invalid) return invalid;
        if (body.rowVersion !== record.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (record.status !== 'active') return problem(409, 'INVALID_TRANSITION');
        return json(bump(record, { status: body.status as S['ClinicalProblem']['status'] }));
      });
    },
  ),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/vitals', ({ request, params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
    const encounterId = new URL(request.url).searchParams.get('encounterId');
    return json({
      items: newest(
        db.clinical.vitals.filter(
          (v) =>
            v.patientId === params.patientId && (!encounterId || v.encounterId === encounterId),
        ),
        (v) => v.takenAt,
      ),
    });
  }),

  route<{ encounterId: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/vitals',
    async ({ request, params }) => {
      const auth = authorize(P.nursingWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'vital_sign', async () => {
        const body = (await request.json()) as S['VitalCreate'];
        const check = new Checker(body)
          .dateTime('takenAt', { required: true, notFuture: true })
          .oneOf('context', ['clinic', 'ward', 'or', 'pacu'])
          .number('tempC', { min: 25, max: 45 })
          .number('pulse', { min: 0, max: 300, integer: true })
          .number('bpSys', { min: 0, max: 300, integer: true })
          .number('bpDia', { min: 0, max: 250, integer: true })
          .number('rr', { min: 0, max: 100, integer: true })
          .number('spo2', { min: 0, max: 100, integer: true })
          .number('urineMl', { min: 0, max: 10000, integer: true });
        const measures = ['tempC', 'pulse', 'bpSys', 'bpDia', 'rr', 'spo2', 'urineMl'] as const;
        if (measures.every((m) => body[m] === null || body[m] === undefined))
          check.errors.push({ field: 'tempC', code: 'required' });
        if ((body.bpSys == null) !== (body.bpDia == null))
          check.errors.push({ field: body.bpSys == null ? 'bpSys' : 'bpDia', code: 'required' });
        if (body.bpSys != null && body.bpDia != null && body.bpDia >= body.bpSys)
          check.errors.push({ field: 'bpDia', code: 'mismatch' });
        const invalid = check.response();
        if (invalid) return invalid;
        const encounter = writableEncounter(params.encounterId);
        if (encounter instanceof Response) return encounter;
        const who = actor(auth);
        db.clinical.seq += 1;
        const vital: S['VitalSign'] = {
          id: `vit-${String(db.clinical.seq).padStart(5, '0')}`,
          patientId: encounter.patientId,
          encounterId: encounter.id,
          takenAt: body.takenAt,
          context: body.context,
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
          tempC: body.tempC ?? null,
          pulse: body.pulse ?? null,
          bpSys: body.bpSys ?? null,
          bpDia: body.bpDia ?? null,
          rr: body.rr ?? null,
          spo2: body.spo2 ?? null,
          urineMl: body.urineMl ?? null,
        };
        db.clinical.vitals.push(vital);
        return json(vital, 201);
      });
    },
  ),
];
