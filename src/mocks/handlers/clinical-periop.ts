import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { robsonGroup } from '@/lib/clinical/robson';
import { aldreteTotal, eddFromLmp } from '@/lib/clinical/scores';
import { hospitalDate } from '@/lib/dates/format';
import { db } from '../db';
import { clinicalReference, clinicalStaff } from '../fixtures/clinical-reference';
import { actor, authorizeAny, bump, isTrue, Checker, now, patientExists } from './clinical-helpers';
import { authorize, json, problem, route, withIdempotency } from './http-helpers';

type S = Schemas;
const P = PERMISSIONS;
const id = (prefix: string) => {
  db.clinical.seq += 1;
  return `${prefix}-${String(db.clinical.seq).padStart(5, '0')}`;
};
const ROLES = [
  'surgeon',
  'assistant',
  'anesthetist',
  'anesthesia_assistant',
  'circulating_nurse',
  'scrub_nurse',
  'pediatrician',
];
const MILESTONE_ORDER: S['CaseMilestone'][] = [
  'inOr',
  'anesthesiaStart',
  'incision',
  'closure',
  'outOr',
];
const TIME_KEY = {
  inOr: 'inOrAt',
  anesthesiaStart: 'anesthesiaStartAt',
  incision: 'incisionAt',
  closure: 'closureAt',
  outOr: 'outOrAt',
} as const satisfies Record<S['CaseMilestone'], keyof S['CaseTimes']>;

function caseById(caseId: string) {
  return db.clinical.cases.find((c) => c.id === caseId);
}

function countSheet(caseId: string): S['CountSheet'] {
  const stored = db.clinical.counts[caseId] ?? { lines: [], signOff: null };
  const reconciled =
    stored.lines.length > 0 &&
    stored.lines.every(
      (l) =>
        l.closingCount === l.initialCount + l.addedCount &&
        l.finalCount === l.initialCount + l.addedCount,
    );
  return { caseId, lines: stored.lines, reconciled, signOff: stored.signOff };
}

function lockedCase(record: S['SurgicalCase']): Response | null {
  return record.status === 'done' || record.status === 'cancelled'
    ? problem(409, 'INVALID_TRANSITION')
    : null;
}

type Warning = S['SafetyWarning'];

/** The latest form of a template for this case (or its encounter), ignoring superseded ones. */
function caseFormSigned(record: S['SurgicalCase'], templateCode: string): boolean {
  return db.clinical.forms.some(
    (f) =>
      f.templateCode === templateCode &&
      f.patientId === record.patientId &&
      f.status === 'signed' &&
      (f.caseId === record.id ||
        (f.caseId === null && record.encounterId !== null && f.encounterId === record.encounterId)),
  );
}

/**
 * Safety checks (13 Dec, requirement 9). Warnings, not hard blocks: each can be overridden with
 * a documented reason. Thresholds come from the clinical reference data.
 */
function safetyWarnings(record: S['SurgicalCase'], step: 'in_or' | 'finish'): Warning[] {
  const warnings: Warning[] = [];
  if (step === 'in_or') {
    if (!caseFormSigned(record, 'consent_surgical'))
      warnings.push({ code: 'CONSENT_NOT_SIGNED', detail: 'Surgical consent is not signed' });
    if (!caseFormSigned(record, 'preop_checklist'))
      warnings.push({
        code: 'PREOP_CHECKLIST_INCOMPLETE',
        detail: 'Pre-operative checklist is not completed and signed',
      });
    if (!caseFormSigned(record, 'pre_anesthesia'))
      warnings.push({
        code: 'PRE_ANESTHESIA_INCOMPLETE',
        detail: 'Pre-anesthesia assessment is not completed and signed',
      });
  } else {
    const min = clinicalReference.aldreteDischargeMin;
    if (record.lastAldreteTotal === null)
      warnings.push({ code: 'ALDRETE_NOT_RECORDED', detail: 'No Aldrete score recorded in PACU' });
    else if (record.lastAldreteTotal < min)
      warnings.push({
        code: 'ALDRETE_BELOW_THRESHOLD',
        detail: `Latest Aldrete ${record.lastAldreteTotal} is below the discharge minimum ${min}`,
      });
  }
  return warnings;
}

function overrideEntry(
  auth: Parameters<typeof actor>[0],
  step: S['SafetyOverride']['step'],
  warnings: Warning[],
  reason: string,
): S['SafetyOverride'] {
  const who = actor(auth);
  return {
    id: id('ovr'),
    step,
    warnings,
    reason,
    at: now(),
    byNameAr: who.nameAr,
    byNameEn: who.nameEn,
  };
}

export const clinicalPeriopHandlers = [
  route<{ caseId: string }>(
    'get',
    '/v1/clinical/surgical-cases/:caseId/safety-check',
    ({ request, params }) => {
      const auth = authorize(P.clinicalRead);
      if (auth instanceof Response) return auth;
      const record = caseById(params.caseId);
      if (!record) return problem(404, 'NOT_FOUND');
      const step = new URL(request.url).searchParams.get('step');
      if (step !== 'in_or' && step !== 'finish')
        return problem(400, 'VALIDATION_FAILED', { errors: [{ field: 'step', code: 'invalid' }] });
      return json({ caseId: record.id, step, warnings: safetyWarnings(record, step) });
    },
  ),

  route('get', '/v1/clinical/surgical-cases', ({ request }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const date = url.searchParams.get('date');
    const room = url.searchParams.get('orRoom');
    const patientId = url.searchParams.get('patientId');
    const status = url.searchParams.get('status');
    const items = db.clinical.cases
      .filter(
        (c) =>
          (!date || hospitalDate(new Date(c.plannedStart)) === date) &&
          (!room || c.orRoom === Number(room)) &&
          (!patientId || c.patientId === patientId) &&
          (!status || c.status === status),
      )
      .sort((a, b) => a.orRoom - b.orRoom || a.plannedStart.localeCompare(b.plannedStart));
    return json({ items });
  }),

  route('post', '/v1/clinical/surgical-cases', async ({ request }) => {
    const auth = authorize(P.surgeryManage);
    if (auth instanceof Response) return auth;
    return withIdempotency(request, 'surgical_case', async () => {
      const body = (await request.json()) as S['CaseCreate'];
      const check = new Checker(body)
        .text('procedureText', { min: 3, max: 300, required: true })
        .oneOf('orRoom', [1, 2, 3, 4])
        .dateTime('plannedStart', { required: true })
        .oneOf('complexity', ['minor', 'intermediate', 'major'], { required: false })
        .oneOf(
          'anesthesiaType',
          ['general', 'spinal', 'epidural', 'regional', 'local', 'sedation'],
          { required: false },
        )
        .number('asaClass', { min: 1, max: 6, integer: true });
      const team = Array.isArray(body.team) ? body.team : [];
      team.forEach((m, i) => {
        if (!clinicalStaff.some((s) => s.id === m.staffId))
          check.errors.push({ field: `team.${i}.staffId`, code: 'invalid' });
        if (!ROLES.includes(m.role))
          check.errors.push({ field: `team.${i}.role`, code: 'invalid' });
      });
      if (!team.some((m) => m.role === 'surgeon'))
        check.errors.push({ field: 'team', code: 'required' });
      const patient = db.patients.find((p) => p.id === body.patientId);
      if (!patient) check.errors.push({ field: 'patientId', code: 'invalid' });
      const invalid = check.response();
      if (invalid || !patient) return invalid ?? problem(404, 'NOT_FOUND');
      const record: S['SurgicalCase'] = {
        id: id('case'),
        patientId: patient.id,
        patientNameAr: patient.fullNameAr,
        patientNameEn: patient.fullNameEn ?? null,
        patientMrn: patient.mrn,
        encounterId: body.encounterId ?? null,
        procedureText: body.procedureText.trim(),
        orRoom: body.orRoom,
        plannedStart: body.plannedStart,
        status: 'planned',
        source: 'manual',
        times: {
          inOrAt: null,
          anesthesiaStartAt: null,
          incisionAt: null,
          closureAt: null,
          outOrAt: null,
        },
        complexity: body.complexity ?? null,
        anesthesiaType: body.anesthesiaType ?? null,
        asaClass: body.asaClass ?? null,
        team: team.map((m) => {
          const staff = clinicalStaff.find((s) => s.id === m.staffId);
          return {
            staffId: m.staffId,
            role: m.role,
            nameAr: staff?.nameAr ?? '',
            nameEn: staff?.nameEn ?? '',
          };
        }),
        closureOverrideReason: null,
        lastPacuAssessedAt: null,
        lastAldreteTotal: null,
        safetyOverrides: [],
        cancelReason: null,
        rowVersion: 1,
      };
      db.clinical.cases.push(record);
      return json(record, 201);
    });
  }),

  route<{ caseId: string }>('get', '/v1/clinical/surgical-cases/:caseId', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const record = caseById(params.caseId);
    return record ? json(record) : problem(404, 'NOT_FOUND');
  }),

  route<{ caseId: string }>(
    'post',
    '/v1/clinical/surgical-cases/:caseId/milestones',
    async ({ request, params }) => {
      const auth = authorize(P.periopWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'surgical_case', async () => {
        const body = (await request.json()) as S['CaseMilestoneRecord'];
        const record = caseById(params.caseId);
        if (!record) return problem(404, 'NOT_FOUND');
        const check = new Checker(body)
          .oneOf('milestone', MILESTONE_ORDER)
          .dateTime('at', { required: true, notFuture: true })
          .text('overrideReason', { max: 500 });
        const invalid = check.response();
        if (invalid) return invalid;
        if (body.rowVersion !== record.rowVersion) return problem(409, 'VERSION_CONFLICT');
        const locked = lockedCase(record);
        if (locked) return locked;
        const index = MILESTONE_ORDER.indexOf(body.milestone);
        const previous = MILESTONE_ORDER.slice(0, index).map((m) => record.times[TIME_KEY[m]]);
        // Anesthesia start may be skipped (local anesthesia); every other earlier milestone is required.
        const missing = MILESTONE_ORDER.slice(0, index).some(
          (m, i) => m !== 'anesthesiaStart' && previous[i] === null,
        );
        if (missing || record.times[TIME_KEY[body.milestone]] !== null)
          return problem(409, 'INVALID_TRANSITION');
        const lastTime = previous
          .filter((t): t is string => t !== null)
          .sort()
          .at(-1);
        if (lastTime && body.at < lastTime)
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'at', code: 'out_of_range' }],
          });
        const changes: Partial<S['SurgicalCase']> = {
          times: { ...record.times, [TIME_KEY[body.milestone]]: body.at },
        };
        const override = body.overrideReason?.trim() ?? '';
        if (body.milestone === 'inOr') {
          // Safety checks before entering the OR (13 Dec): warn, allow a documented override.
          const warnings = safetyWarnings(record, 'in_or');
          if (warnings.length && override.length < 3)
            return problem(409, 'SAFETY_CHECK_FAILED', { warnings });
          if (warnings.length)
            changes.safetyOverrides = [
              ...record.safetyOverrides,
              overrideEntry(auth, 'in_or', warnings, override),
            ];
        }
        if (body.milestone === 'closure') {
          const sheet = countSheet(record.id);
          if (!(sheet.reconciled && sheet.signOff) && override.length < 3)
            return problem(409, 'COUNT_NOT_RECONCILED');
          changes.closureOverrideReason = sheet.reconciled && sheet.signOff ? null : override;
          if (changes.closureOverrideReason)
            changes.safetyOverrides = [
              ...record.safetyOverrides,
              overrideEntry(
                auth,
                'closure',
                [
                  {
                    code: 'COUNT_NOT_RECONCILED',
                    detail: 'Count not reconciled or not signed off at closure',
                  },
                ],
                override,
              ),
            ];
        }
        if (body.milestone === 'inOr') changes.status = 'in_or';
        if (body.milestone === 'outOr') changes.status = 'in_pacu';
        return json(bump(record, changes));
      });
    },
  ),

  route<{ caseId: string }>(
    'post',
    '/v1/clinical/surgical-cases/:caseId/status',
    async ({ request, params }) => {
      const auth = authorize(P.surgeryManage);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'surgical_case', async () => {
        const body = (await request.json()) as S['CaseStatusChange'];
        const record = caseById(params.caseId);
        if (!record) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .oneOf('to', ['done', 'cancelled'])
          .text('reason', { min: 3, max: 500, required: body.to === 'cancelled' })
          .text('overrideReason', { max: 500 })
          .response();
        if (invalid) return invalid;
        if (body.rowVersion !== record.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (body.to === 'done' && record.status !== 'in_pacu')
          return problem(409, 'INVALID_TRANSITION');
        if (body.to === 'cancelled' && record.status !== 'planned')
          return problem(409, 'INVALID_TRANSITION');
        let safetyOverrides = record.safetyOverrides;
        if (body.to === 'done') {
          // Aldrete below the configured discharge minimum (13 Dec): warn, allow an override.
          const warnings = safetyWarnings(record, 'finish');
          const override = body.overrideReason?.trim() ?? '';
          if (warnings.length && override.length < 3)
            return problem(409, 'SAFETY_CHECK_FAILED', { warnings });
          if (warnings.length)
            safetyOverrides = [
              ...safetyOverrides,
              overrideEntry(auth, 'finish', warnings, override),
            ];
        }
        return json(
          bump(record, {
            status: body.to,
            cancelReason: body.to === 'cancelled' ? (body.reason?.trim() ?? null) : null,
            safetyOverrides,
          }),
        );
      });
    },
  ),

  route<{ caseId: string }>('get', '/v1/clinical/surgical-cases/:caseId/counts', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    if (!caseById(params.caseId)) return problem(404, 'NOT_FOUND');
    return json(countSheet(params.caseId));
  }),

  route<{ caseId: string }>(
    'post',
    '/v1/clinical/surgical-cases/:caseId/counts/lines',
    async ({ request, params }) => {
      const auth = authorize(P.periopWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'count_sheet', async () => {
        const body = (await request.json()) as S['CountLineCreate'];
        const record = caseById(params.caseId);
        if (!record) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .text('itemType', { min: 2, max: 60, required: true })
          .number('initialCount', { min: 0, max: 1000, integer: true, required: true })
          .response();
        if (invalid) return invalid;
        const locked = lockedCase(record);
        if (locked) return locked;
        const sheet = (db.clinical.counts[record.id] ??= { lines: [], signOff: null });
        if (sheet.signOff) return problem(409, 'INVALID_TRANSITION');
        sheet.lines.push({
          id: id('cnt'),
          itemType: body.itemType.trim(),
          initialCount: body.initialCount,
          addedCount: 0,
          closingCount: null,
          finalCount: null,
          rowVersion: 1,
        });
        return json(countSheet(record.id), 201);
      });
    },
  ),

  route<{ caseId: string; lineId: string }>(
    'post',
    '/v1/clinical/surgical-cases/:caseId/counts/lines/:lineId',
    async ({ request, params }) => {
      const auth = authorize(P.periopWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'count_sheet', async () => {
        const body = (await request.json()) as S['CountLineUpdate'];
        const sheet = db.clinical.counts[params.caseId];
        const line = sheet?.lines.find((l) => l.id === params.lineId);
        if (!sheet || !line) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .number('addedCount', { min: 0, max: 1000, integer: true, required: true })
          .number('closingCount', { min: 0, max: 1000, integer: true })
          .number('finalCount', { min: 0, max: 1000, integer: true })
          .response();
        if (invalid) return invalid;
        if (body.rowVersion !== line.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (sheet.signOff) return problem(409, 'INVALID_TRANSITION');
        bump(line, {
          addedCount: body.addedCount,
          closingCount: body.closingCount ?? null,
          finalCount: body.finalCount ?? null,
        });
        return json(countSheet(params.caseId));
      });
    },
  ),

  route<{ caseId: string }>(
    'post',
    '/v1/clinical/surgical-cases/:caseId/counts/sign-off',
    async ({ request, params }) => {
      const auth = authorize(P.periopWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'count_sheet', async () => {
        const body = (await request.json()) as S['CountSignOff'];
        const sheet = db.clinical.counts[params.caseId];
        if (!caseById(params.caseId) || !sheet) return problem(404, 'NOT_FOUND');
        const verifier = clinicalStaff.find((s) => s.id === body.verifiedByStaffId);
        const check = new Checker(body).text('overrideReason', { max: 500 });
        if (!verifier) check.errors.push({ field: 'verifiedByStaffId', code: 'invalid' });
        else if (verifier.id === auth.user.id)
          check.errors.push({ field: 'verifiedByStaffId', code: 'mismatch' });
        const invalid = check.response();
        if (invalid || !verifier) return invalid ?? problem(400, 'VALIDATION_FAILED');
        if (sheet.signOff) return problem(409, 'INVALID_TRANSITION');
        const current = countSheet(params.caseId);
        if (current.lines.some((l) => l.closingCount === null || l.finalCount === null))
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'lines', code: 'required' }],
          });
        const override = body.overrideReason?.trim() ?? '';
        if (!current.reconciled && override.length < 3) return problem(409, 'COUNT_NOT_RECONCILED');
        const who = actor(auth);
        sheet.signOff = {
          countedByNameAr: who.nameAr,
          countedByNameEn: who.nameEn,
          verifiedByNameAr: verifier.nameAr,
          verifiedByNameEn: verifier.nameEn,
          signedAt: now(),
          discrepancy: !current.reconciled,
          overrideReason: current.reconciled ? null : override,
        };
        return json(countSheet(params.caseId));
      });
    },
  ),

  route<{ caseId: string }>('get', '/v1/clinical/surgical-cases/:caseId/pacu', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    if (!caseById(params.caseId)) return problem(404, 'NOT_FOUND');
    return json({
      items: db.clinical.pacu
        .filter((p) => p.caseId === params.caseId)
        .sort((a, b) => a.assessedAt.localeCompare(b.assessedAt)),
    });
  }),

  route<{ caseId: string }>(
    'post',
    '/v1/clinical/surgical-cases/:caseId/pacu',
    async ({ request, params }) => {
      const auth = authorize(P.periopWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'pacu_assessment', async () => {
        const body = (await request.json()) as S['PacuAssessmentCreate'];
        const record = caseById(params.caseId);
        if (!record) return problem(404, 'NOT_FOUND');
        const check = new Checker(body).dateTime('assessedAt', {
          required: true,
          notFuture: true,
        });
        (
          ['activity', 'respiration', 'circulation', 'consciousness', 'oxygenSaturation'] as const
        ).forEach((k) => check.number(k, { min: 0, max: 2, integer: true, required: true }));
        check
          .number('pulse', { min: 0, max: 300, integer: true })
          .number('bpSys', { min: 0, max: 300, integer: true })
          .number('bpDia', { min: 0, max: 250, integer: true })
          .number('spo2', { min: 0, max: 100, integer: true })
          .number('rr', { min: 0, max: 100, integer: true })
          .number('painScore', { min: 0, max: 10, integer: true });
        const invalid = check.response();
        if (invalid) return invalid;
        if (record.status !== 'in_pacu') return problem(409, 'INVALID_TRANSITION');
        const who = actor(auth);
        const assessment: S['PacuAssessment'] = {
          id: id('pacu'),
          caseId: record.id,
          assessedAt: body.assessedAt,
          activity: body.activity,
          respiration: body.respiration,
          circulation: body.circulation,
          consciousness: body.consciousness,
          oxygenSaturation: body.oxygenSaturation,
          total: aldreteTotal(body),
          pulse: body.pulse ?? null,
          bpSys: body.bpSys ?? null,
          bpDia: body.bpDia ?? null,
          spo2: body.spo2 ?? null,
          rr: body.rr ?? null,
          painScore: body.painScore ?? null,
          assessedByNameAr: who.nameAr,
          assessedByNameEn: who.nameEn,
        };
        db.clinical.pacu.push(assessment);
        // The case carries the latest assessment, so the OR board and home page can show the
        // 15-minute reminder without loading every PACU record (13 Dec, requirement 8).
        if (!record.lastPacuAssessedAt || assessment.assessedAt >= record.lastPacuAssessedAt)
          bump(record, {
            lastPacuAssessedAt: assessment.assessedAt,
            lastAldreteTotal: assessment.total,
          });
        return json(assessment, 201);
      });
    },
  ),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/pregnancies', ({ params }) => {
    // J-13: the admission office reads episodes to link them to an admission.
    const auth = authorizeAny(P.clinicalRead, P.admissionRead);
    if (auth instanceof Response) return auth;
    if (!patientExists(params.patientId)) return problem(404, 'NOT_FOUND');
    const items = db.clinical.pregnancies
      .filter((p) => p.patientId === params.patientId)
      .sort((a, b) => (b.lmp ?? '').localeCompare(a.lmp ?? ''))
      .map((episode) => ({
        episode,
        deliveries: db.clinical.deliveries.filter((d) => d.episodeId === episode.id),
      }));
    return json({ items });
  }),

  route<{ patientId: string }>(
    'post',
    '/v1/patients/:patientId/pregnancies',
    async ({ request, params }) => {
      const auth = authorize(P.obstetricsWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'pregnancy', async () => {
        const body = (await request.json()) as S['PregnancyCreate'];
        const patient = db.patients.find((p) => p.id === params.patientId);
        if (!patient) return problem(404, 'NOT_FOUND');
        const check = new Checker(body)
          .number('gravida', { min: 1, max: 30, integer: true, required: true })
          .number('para', { min: 0, max: 30, integer: true, required: true })
          .number('previousCsCount', { min: 0, max: 10, integer: true, required: true });
        if (body.para >= body.gravida) check.errors.push({ field: 'para', code: 'out_of_range' });
        if (body.previousCsCount > body.para)
          check.errors.push({ field: 'previousCsCount', code: 'out_of_range' });
        if (body.lmp && body.lmp > now().slice(0, 10))
          check.errors.push({ field: 'lmp', code: 'out_of_range' });
        if (!body.lmp && !body.edd) check.errors.push({ field: 'lmp', code: 'required' });
        const invalid = check.response();
        if (invalid) return invalid;
        if (patient.sex !== 'female') return problem(422, 'VALIDATION_FAILED');
        if (
          db.clinical.pregnancies.some((p) => p.patientId === patient.id && p.status === 'active')
        )
          return problem(409, 'INVALID_TRANSITION');
        const episode: S['PregnancyEpisode'] = {
          id: id('preg'),
          patientId: patient.id,
          lmp: body.lmp ?? null,
          edd: body.edd ?? (body.lmp ? eddFromLmp(body.lmp) : null),
          gravida: body.gravida,
          para: body.para,
          previousCsCount: body.previousCsCount,
          status: 'active',
          outcome: null,
          rowVersion: 1,
        };
        db.clinical.pregnancies.push(episode);
        return json(episode, 201);
      });
    },
  ),

  route<{ episodeId: string }>(
    'post',
    '/v1/clinical/pregnancies/:episodeId/deliveries',
    async ({ request, params }) => {
      const auth = authorize(P.obstetricsWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'delivery', async () => {
        const body = (await request.json()) as S['DeliveryCreate'];
        const episode = db.clinical.pregnancies.find((p) => p.id === params.episodeId);
        if (!episode) return problem(404, 'NOT_FOUND');
        const check = new Checker(body)
          .dateTime('deliveredAt', { required: true, notFuture: true })
          .oneOf('mode', ['svd', 'assisted_vaginal', 'cs_elective', 'cs_emergency'])
          .number('gestationalWeeks', { min: 20, max: 45, integer: true, required: true })
          .oneOf('presentation', ['cephalic', 'breech', 'transverse_oblique'])
          .oneOf('laborOnset', ['spontaneous', 'induced', 'pre_labor_cs'])
          .number('fetusCount', { min: 1, max: 6, integer: true, required: true });
        const newborns = Array.isArray(body.newborns) ? body.newborns : [];
        if (newborns.length < 1) check.errors.push({ field: 'newborns', code: 'required' });
        if (newborns.length > body.fetusCount)
          check.errors.push({ field: 'newborns', code: 'out_of_range' });
        if (
          body.laborOnset === 'pre_labor_cs' &&
          !['cs_elective', 'cs_emergency'].includes(body.mode)
        )
          check.errors.push({ field: 'mode', code: 'mismatch' });
        const usedFileIds = new Set<string>();
        newborns.forEach((n, i) => {
          const nb = new Checker(n)
            .oneOf('sex', ['male', 'female', 'undetermined'])
            .number('weightG', { min: 200, max: 7000, integer: true, required: true })
            .number('apgar1', { min: 0, max: 10, integer: true, required: true })
            .number('apgar5', { min: 0, max: 10, integer: true, required: true })
            .number('apgar10', { min: 0, max: 10, integer: true })
            .dateTime('bornAt', { required: true, notFuture: true })
            .text('anomalies', { max: 500 });
          nb.errors.forEach((e) => check.errors.push({ ...e, field: `newborns.${i}.${e.field}` }));
          // Footprint images (13 Dec): the mother's uploads, not yet attached to another baby,
          // and each image used for one foot of one baby only.
          (['footprintRightFileId', 'footprintLeftFileId'] as const).forEach((k) => {
            const fileId = n[k];
            if (!fileId) return;
            if (!footprintFile(fileId, episode.patientId) || usedFileIds.has(fileId))
              check.errors.push({ field: `newborns.${i}.${k}`, code: 'invalid' });
            usedFileIds.add(fileId);
          });
        });
        const invalid = check.response();
        if (invalid) return invalid;
        if (episode.status !== 'active') return problem(409, 'INVALID_TRANSITION');
        const who = actor(auth);
        const deliveryId = id('del');
        const delivery: S['Delivery'] = {
          id: deliveryId,
          episodeId: episode.id,
          patientId: episode.patientId,
          caseId: body.caseId ?? null,
          robsonGroup: robsonGroup({
            parity: episode.para,
            previousCsCount: episode.previousCsCount ?? 0,
            fetusCount: body.fetusCount,
            presentation: body.presentation,
            gestationalWeeks: body.gestationalWeeks,
            laborOnset: body.laborOnset,
          }),
          deliveredAt: body.deliveredAt,
          mode: body.mode,
          gestationalWeeks: body.gestationalWeeks,
          presentation: body.presentation,
          laborOnset: body.laborOnset,
          fetusCount: body.fetusCount,
          parity: episode.para,
          previousCsCount: episode.previousCsCount ?? 0,
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
          recordedAt: now(),
          newborns: newborns.map((n) => {
            const pediatrician = clinicalStaff.find((s) => s.id === n.pediatricianStaffId);
            return {
              id: id('nb'),
              deliveryId,
              motherPatientId: episode.patientId,
              newbornPatientId: null,
              bornAt: n.bornAt,
              sex: n.sex,
              weightG: n.weightG,
              apgar1: n.apgar1,
              apgar5: n.apgar5,
              apgar10: n.apgar10 ?? null,
              resuscitation: {
                tactile: isTrue(n.resuscitation.tactile),
                ambu: isTrue(n.resuscitation.ambu),
                intubation: isTrue(n.resuscitation.intubation),
              },
              anomalies: n.anomalies?.trim() || null,
              footprintFileName: n.footprintFileName?.trim() || null,
              footprintRight: null,
              footprintLeft: null,
              pediatricianNameAr: pediatrician?.nameAr ?? null,
              pediatricianNameEn: pediatrician?.nameEn ?? null,
            };
          }),
        };
        newborns.forEach((n, i) => {
          const baby = delivery.newborns[i];
          if (!baby) return;
          baby.footprintRight = attachFootprint(n.footprintRightFileId, baby.id);
          baby.footprintLeft = attachFootprint(n.footprintLeftFileId, baby.id);
        });
        db.clinical.deliveries.push(delivery);
        bump(episode, { status: 'delivered', outcome: 'delivered' });
        return json(delivery, 201);
      });
    },
  ),

  route<{ newbornId: string }>(
    'post',
    '/v1/clinical/newborns/:newbornId/footprints',
    async ({ request, params }) => {
      const auth = authorize(P.obstetricsWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'delivery', async () => {
        const body = (await request.json()) as { side?: unknown; fileId?: unknown };
        const delivery = db.clinical.deliveries.find((d) =>
          d.newborns.some((n) => n.id === params.newbornId),
        );
        const baby = delivery?.newborns.find((n) => n.id === params.newbornId);
        if (!delivery || !baby) return problem(404, 'NOT_FOUND');
        const side = body.side === 'right' || body.side === 'left' ? body.side : null;
        const fileId = typeof body.fileId === 'string' ? body.fileId : '';
        if (!side || !footprintFile(fileId, delivery.patientId))
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: side ? 'fileId' : 'side', code: 'invalid' }],
          });
        const key = side === 'right' ? 'footprintRight' : 'footprintLeft';
        if (baby[key]) return problem(409, 'INVALID_TRANSITION');
        baby[key] = attachFootprint(fileId, baby.id);
        return json(delivery);
      });
    },
  ),
];

/** An uploaded footprint image of this mother that no baby uses yet. */
function footprintFile(fileId: string, motherId: string): S['ClinicalFile'] | undefined {
  return db.clinical.files.find(
    (f) =>
      f.id === fileId &&
      f.purpose === 'newborn_footprint' &&
      f.patientId === motherId &&
      f.newbornId === null,
  );
}

/** Ties the file to the newborn, so it can never be reused for another baby. */
function attachFootprint(
  fileId: string | null | undefined,
  newbornId: string,
): S['ClinicalFile'] | null {
  const file = fileId ? db.clinical.files.find((f) => f.id === fileId) : undefined;
  if (!file) return null;
  file.newbornId = newbornId;
  return { ...file };
}
