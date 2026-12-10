import * as validators from '@/generated/form-validators/validators';
import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { payloadHash } from '@/lib/clinical/canonical-hash';
import { publish, publishUsage } from '../atd-db';
import { db } from '../db';
import { onClinicalClearance } from './admissions';
import { clinicalReference, formTemplates } from '../fixtures/clinical-reference';
import {
  actor,
  bump,
  Checker,
  encounterById,
  isRecord,
  isTrue,
  now,
  writableEncounter,
} from './clinical-helpers';
import { HttpResponse } from 'msw';
import { fromBase64, renderSignedFormPdf, sha256Hex, toBase64 } from '../document-service';
import { authorize, json, problem, route, withIdempotency } from './http-helpers';

type S = Schemas;
const P = PERMISSIONS;
const id = (prefix: string) => {
  db.clinical.seq += 1;
  return `${prefix}-${String(db.clinical.seq).padStart(5, '0')}`;
};

type Who = { nameAr: string; nameEn: string };

/** Appends to the form's audit record (provisional, 10 Dec). */
function audit(
  form: S['FormInstance'],
  action: S['FormAuditEntry']['action'],
  who: Who,
  detail: string | null = null,
) {
  form.audit = [
    ...(form.audit ?? []),
    { action, at: now(), byNameAr: who.nameAr, byNameEn: who.nameEn, detail },
  ];
}

const DOCUMENT_SERVICE: Who = {
  nameAr: 'خدمة المستندات (محاكاة)',
  nameEn: 'Document service (simulated)',
};

/** SIMULATED document service: renders, hashes and archives the signed form's PDF. */
async function archiveSignedForm(form: S['FormInstance']): Promise<Uint8Array> {
  const patient = db.patients.find((p) => p.id === form.patientId);
  const template = templateFor(form.templateCode, form.templateVersion);
  const existing = db.clinical.formDocuments[form.id];
  if (existing && form.signedDocument) return fromBase64(existing);
  const archivedAt = now();
  // The audit line is part of the archived record, so it is written before rendering.
  audit(form, 'document_archived', DOCUMENT_SERVICE, `${form.templateCode}-${form.id}.pdf`);
  const bytes = await renderSignedFormPdf(form, template, {
    nameAr: patient?.fullNameAr ?? '—',
    mrn: patient?.mrn ?? '—',
    nationalId: patient?.nationalId ?? null,
  });
  const digest = await sha256Hex(bytes);
  db.clinical.formDocuments[form.id] = toBase64(bytes);
  form.signedDocument = {
    fileName: `${form.templateCode}-${form.id}.pdf`,
    mediaType: 'application/pdf',
    sizeBytes: bytes.length,
    sha256: digest,
    payloadHash: form.payloadHash,
    archivedAt,
  };
  const last = form.audit?.at(-1);
  if (last?.action === 'document_archived')
    last.detail = `${form.signedDocument.fileName} · SHA-256 ${digest.slice(0, 16)}…`;
  return bytes;
}

function templateFor(code: string, version: number) {
  return formTemplates.find((t) => t.code === code && t.version === version);
}

function validatePayload(code: string, version: number, payload: unknown): S['FieldError'][] {
  const validator = (validators as Record<string, validators.FormValidator | undefined>)[
    `${code}_v${String(version)}`
  ];
  if (!validator) return [{ field: 'templateCode', code: 'invalid' }];
  if (validator(payload)) return [];
  return (validator.errors ?? []).map((e) => ({
    field:
      e.keyword === 'required'
        ? String(e.params.missingProperty)
        : e.instancePath.replace(/^\//, '').replace(/\//g, '.') || 'payload',
    code: e.keyword === 'required' ? 'required' : 'invalid',
  }));
}

/**
 * Required signer roles (C-60): a "patient" signature may be given by the patient or, when the
 * form records that someone else signs on their behalf, by a relative.
 */
function missingSigners(form: S['FormInstance'], template: S['FormTemplate']): S['SignerRole'][] {
  return template.requiredSigners.filter(
    (role) =>
      !form.signatures.some(
        (s) => s.signerRole === role || (role === 'patient' && s.signerRole === 'relative'),
      ),
  );
}

function discharge(encounterId: string) {
  return (db.clinical.discharge[encounterId] ??= {
    summary: null,
    done: {},
    clinicallyClearedAt: null,
  });
}

function dischargeState(encounterId: string): S['DischargeState'] {
  const state = discharge(encounterId);
  return {
    encounterId,
    summary: state.summary,
    clearance: clinicalReference.clearanceItems.map((item) => {
      const done = state.done[item.code];
      return {
        code: item.code,
        labelAr: item.labelAr,
        labelEn: item.labelEn,
        done: Boolean(done),
        doneAt: done?.at ?? null,
        doneByNameAr: done?.nameAr ?? null,
        doneByNameEn: done?.nameEn ?? null,
      };
    }),
    clinicallyClearedAt: state.clinicallyClearedAt,
    financialClearanceReleased: state.clinicallyClearedAt !== null,
  };
}

function inpatientEncounter(encounterId: string): S['Encounter'] | Response {
  const encounter = encounterById(encounterId);
  if (!encounter) return problem(404, 'NOT_FOUND');
  if (encounter.encounterType === 'outpatient') return problem(409, 'INVALID_TRANSITION');
  return encounter;
}

export const clinicalFormHandlers = [
  route('get', '/v1/clinical/form-templates', () => {
    const auth = authorize(P.clinicalRead);
    return auth instanceof Response ? auth : json({ items: formTemplates });
  }),

  route('get', '/v1/clinical/forms', ({ request }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const patientId = url.searchParams.get('patientId');
    const encounterId = url.searchParams.get('encounterId');
    const caseId = url.searchParams.get('caseId');
    if (!patientId && !encounterId && !caseId)
      return problem(400, 'VALIDATION_FAILED', {
        errors: [{ field: 'patientId', code: 'required' }],
      });
    const items = db.clinical.forms
      .filter(
        (f) =>
          (!patientId || f.patientId === patientId) &&
          (!encounterId || f.encounterId === encounterId) &&
          (!caseId || f.caseId === caseId),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return json({ items });
  }),

  route('post', '/v1/clinical/forms', async ({ request }) => {
    const auth = authorize(P.formWrite);
    if (auth instanceof Response) return auth;
    return withIdempotency(request, 'form', async () => {
      const body = (await request.json()) as S['FormCreate'];
      const template = templateFor(body.templateCode, body.templateVersion);
      if (!template)
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'templateCode', code: 'invalid' }],
        });
      if (!db.patients.some((p) => p.id === body.patientId)) return problem(404, 'NOT_FOUND');
      if (template.context === 'case' && !body.caseId)
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'caseId', code: 'required' }],
        });
      if (template.context === 'encounter') {
        if (!body.encounterId)
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'encounterId', code: 'required' }],
          });
        const encounter = writableEncounter(body.encounterId);
        if (encounter instanceof Response) return encounter;
      }
      if (body.caseId && !db.clinical.cases.some((c) => c.id === body.caseId))
        return problem(404, 'NOT_FOUND');
      const amended = body.amendsFormId
        ? db.clinical.forms.find((f) => f.id === body.amendsFormId)
        : undefined;
      if (body.amendsFormId && (!amended || amended.status !== 'signed'))
        return problem(409, 'INVALID_TRANSITION');
      const who = actor(auth);
      if (!isRecord(body.payload))
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'payload', code: 'required' }],
        });
      const payload = body.payload;
      const form: S['FormInstance'] = {
        id: id('form'),
        templateCode: template.code,
        templateVersion: template.version,
        titleAr: template.titleAr,
        titleEn: template.titleEn,
        patientId: body.patientId,
        encounterId: body.encounterId ?? null,
        caseId: body.caseId ?? null,
        payload,
        status: 'draft',
        payloadHash: await payloadHash(payload),
        createdByNameAr: who.nameAr,
        createdByNameEn: who.nameEn,
        createdAt: now(),
        updatedAt: now(),
        signedAt: null,
        signatures: [],
        amendsFormId: amended?.id ?? null,
        audit: [],
        signedDocument: null,
        rowVersion: 1,
      };
      audit(form, 'created', who, amended ? `amends ${amended.id}` : null);
      db.clinical.forms.push(form);
      return json(form, 201);
    });
  }),

  route<{ formId: string }>('get', '/v1/clinical/forms/:formId', ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const form = db.clinical.forms.find((f) => f.id === params.formId);
    return form ? json(form) : problem(404, 'NOT_FOUND');
  }),

  route<{ formId: string }>('get', '/v1/clinical/forms/:formId/document', async ({ params }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const form = db.clinical.forms.find((f) => f.id === params.formId);
    if (!form) return problem(404, 'NOT_FOUND');
    if (form.status !== 'signed' && form.status !== 'superseded')
      return problem(409, 'INVALID_TRANSITION');
    const bytes = await archiveSignedForm(form);
    return new HttpResponse(bytes as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${form.signedDocument?.fileName ?? 'form.pdf'}"`,
      },
    });
  }),

  route<{ formId: string }>(
    'post',
    '/v1/clinical/forms/:formId/draft',
    async ({ request, params }) => {
      const auth = authorize(P.formWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'form', async () => {
        const body = (await request.json()) as S['FormDraftSave'];
        const form = db.clinical.forms.find((f) => f.id === params.formId);
        if (!form) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== form.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (form.status !== 'draft') return problem(409, 'FORM_LOCKED');
        if (!isRecord(body.payload))
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'payload', code: 'required' }],
          });
        const payload = body.payload;
        audit(form, 'draft_saved', actor(auth));
        return json(
          bump(form, { payload, payloadHash: await payloadHash(payload), updatedAt: now() }),
        );
      });
    },
  ),

  route<{ formId: string }>(
    'post',
    '/v1/clinical/forms/:formId/signatures',
    async ({ request, params }) => {
      const auth = authorize(P.formWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'form', async () => {
        const body = (await request.json()) as S['FormSign'];
        const form = db.clinical.forms.find((f) => f.id === params.formId);
        if (!form) return problem(404, 'NOT_FOUND');
        const template = templateFor(form.templateCode, form.templateVersion);
        if (!template) return problem(404, 'NOT_FOUND');
        const check = new Checker(body)
          .oneOf('signerRole', ['patient', 'relative', 'witness', 'doctor', 'nurse', 'anesthetist'])
          .text('signerName', { min: 2, max: 120, required: true })
          .text('signerRelation', { max: 60, required: body.signerRole === 'relative' });
        if (
          typeof body.signatureImage !== 'string' ||
          !body.signatureImage.startsWith('data:image/png;base64,')
        )
          check.errors.push({ field: 'signatureImage', code: 'invalid_format' });
        const invalid = check.response();
        if (invalid) return invalid;
        if (body.rowVersion !== form.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (form.status === 'signed' || form.status === 'superseded')
          return problem(409, 'FORM_LOCKED');
        if (body.payloadHash !== (await payloadHash(form.payload)))
          return problem(409, 'FORM_HASH_MISMATCH');
        const payloadErrors = validatePayload(
          form.templateCode,
          form.templateVersion,
          form.payload,
        );
        if (payloadErrors.length) return problem(422, 'FORM_INCOMPLETE', { errors: payloadErrors });
        if (form.signatures.some((s) => s.signerRole === body.signerRole))
          return problem(409, 'INVALID_TRANSITION');
        const who = actor(auth);
        form.signatures.push({
          id: id('sig'),
          signerRole: body.signerRole,
          signerName: body.signerName.trim(),
          signerRelation: body.signerRelation?.trim() || null,
          signedAt: now(),
          signatureImage: body.signatureImage,
          payloadHash: body.payloadHash,
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
        });
        audit(
          form,
          'signed',
          who,
          `${body.signerRole}: ${body.signerName.trim()}${body.signerRelation?.trim() ? ` (${body.signerRelation.trim()})` : ''}`,
        );
        const complete = missingSigners(form, template).length === 0;
        bump(form, {
          status: complete ? 'signed' : 'partially_signed',
          signedAt: complete ? now() : null,
          updatedAt: now(),
        });
        if (complete) {
          publish(db.atd, {
            type: 'DocumentRenderRequested',
            sourceModule: 'M2',
            targetModules: ['DOCS'],
            aggregateId: form.id,
            summaryAr: `طلب إصدار PDF للنموذج الموقّع ${form.templateCode}`,
            summaryEn: `PDF requested for signed form ${form.templateCode}`,
            payload: {
              formId: form.id,
              templateCode: form.templateCode,
              payloadHash: form.payloadHash,
            },
          });
        }
        if (complete && form.amendsFormId) {
          const previous = db.clinical.forms.find((f) => f.id === form.amendsFormId);
          if (previous) {
            audit(previous, 'superseded', who, `by ${form.id}`);
            bump(previous, { status: 'superseded' });
          }
        }
        if (complete) await archiveSignedForm(form);
        return json(form, 201);
      });
    },
  ),

  route('get', '/v1/clinical/usage', ({ request }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const encounterId = url.searchParams.get('encounterId');
    const caseId = url.searchParams.get('caseId');
    if (!encounterId && !caseId)
      return problem(400, 'VALIDATION_FAILED', {
        errors: [{ field: 'encounterId', code: 'required' }],
      });
    const items = db.clinical.usage
      .filter(
        (u) => (!encounterId || u.encounterId === encounterId) && (!caseId || u.caseId === caseId),
      )
      .sort((a, b) => b.eventAt.localeCompare(a.eventAt));
    return json({ items });
  }),

  route('post', '/v1/clinical/usage', async ({ request }) => {
    const auth = authorize(P.usageWrite);
    if (auth instanceof Response) return auth;
    return withIdempotency(request, 'item_usage', async () => {
      const body = (await request.json()) as S['UsageCreate'];
      const check = new Checker(body).oneOf('context', [
        'or',
        'anesthesia',
        'pacu',
        'ward',
        'nursery',
      ]);
      const entries = Array.isArray(body.entries) ? body.entries : [];
      if (!entries.length) check.errors.push({ field: 'entries', code: 'required' });
      entries.forEach((e, i) => {
        if (!clinicalReference.usageItems.some((item) => item.code === e.itemCode))
          check.errors.push({ field: `entries.${i}.itemCode`, code: 'invalid' });
        if (!Number.isInteger(e.qty) || e.qty < 1 || e.qty > 500)
          check.errors.push({ field: `entries.${i}.qty`, code: 'out_of_range' });
      });
      if (!body.encounterId && !body.caseId)
        check.errors.push({ field: 'encounterId', code: 'required' });
      if (body.kitCode && !clinicalReference.kits.some((k) => k.code === body.kitCode))
        check.errors.push({ field: 'kitCode', code: 'invalid' });
      const invalid = check.response();
      if (invalid) return invalid;
      if (!db.patients.some((p) => p.id === body.patientId)) return problem(404, 'NOT_FOUND');
      if (body.encounterId) {
        const encounter = writableEncounter(body.encounterId);
        if (encounter instanceof Response) return encounter;
      }
      const who = actor(auth);
      const at = now();
      const created = entries.map((e) => {
        const item = clinicalReference.usageItems.find((i) => i.code === e.itemCode);
        const usage: S['ItemUsage'] = {
          id: id('use'),
          patientId: body.patientId,
          encounterId: body.encounterId ?? null,
          caseId: body.caseId ?? null,
          itemCode: e.itemCode,
          itemNameAr: item?.nameAr ?? e.itemCode,
          itemNameEn: item?.nameEn ?? e.itemCode,
          sizeSpec: e.sizeSpec?.trim() || null,
          qty: e.qty,
          context: body.context,
          kitCode: body.kitCode ?? null,
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
          eventAt: at,
          status: 'active',
          reversalOf: null,
          reversedById: null,
          reason: null,
        };
        db.clinical.usage.push(usage);
        publishUsage(db.atd, usage);
        return usage;
      });
      return json({ items: created }, 201);
    });
  }),

  route<{ usageId: string }>(
    'post',
    '/v1/clinical/usage/:usageId/reverse',
    async ({ request, params }) => {
      const auth = authorize(P.usageWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'item_usage', async () => {
        const body = (await request.json()) as S['UsageReverse'];
        const original = db.clinical.usage.find((u) => u.id === params.usageId);
        if (!original) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .text('reason', { min: 3, max: 300, required: true })
          .response();
        if (invalid) return invalid;
        if (original.status !== 'active') return problem(409, 'INVALID_TRANSITION');
        const who = actor(auth);
        const reversal: S['ItemUsage'] = {
          ...original,
          id: id('use'),
          qty: -original.qty,
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
          eventAt: now(),
          status: 'reversal',
          reversalOf: original.id,
          reversedById: null,
          reason: body.reason.trim(),
        };
        Object.assign(original, { status: 'reversed', reversedById: reversal.id });
        db.clinical.usage.push(reversal);
        publishUsage(db.atd, reversal);
        return json(reversal, 201);
      });
    },
  ),

  route<{ encounterId: string }>(
    'get',
    '/v1/clinical/encounters/:encounterId/discharge',
    ({ params }) => {
      const auth = authorize(P.clinicalRead);
      if (auth instanceof Response) return auth;
      const encounter = inpatientEncounter(params.encounterId);
      return encounter instanceof Response ? encounter : json(dischargeState(encounter.id));
    },
  ),

  route<{ encounterId: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/discharge/summary',
    async ({ request, params }) => {
      const auth = authorize(P.dischargeWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'discharge', async () => {
        const body = (await request.json()) as S['DischargeSummaryInput'];
        const encounter = inpatientEncounter(params.encounterId);
        if (encounter instanceof Response) return encounter;
        const invalid = new Checker(body)
          .text('diagnosis', { min: 2, max: 1000, required: true })
          .text('procedures', { max: 1000 })
          .text('instructions', { max: 4000 })
          .text('prescriptions', { max: 4000 })
          .text('followUp', { max: 500 })
          .number('sickLeaveDays', { min: 0, max: 90, integer: true })
          .oneOf('dischargeCondition', [
            'improved',
            'stable',
            'referred',
            'against_advice',
            'deceased',
          ])
          .response();
        if (invalid) return invalid;
        if (encounter.status !== 'open') return problem(409, 'ENCOUNTER_CLOSED');
        const state = discharge(encounter.id);
        const fields = {
          diagnosis: body.diagnosis.trim(),
          procedures: body.procedures?.trim() || null,
          instructions: body.instructions?.trim() || null,
          prescriptions: body.prescriptions?.trim() || null,
          sickLeaveDays: body.sickLeaveDays ?? null,
          dischargeCondition: body.dischargeCondition,
          consultantInformed: isTrue(body.consultantInformed),
          followUp: body.followUp?.trim() || null,
        };
        if (!state.summary) {
          state.summary = {
            id: id('dis'),
            encounterId: encounter.id,
            status: 'draft',
            signedAt: null,
            signedByNameAr: null,
            signedByNameEn: null,
            rowVersion: 1,
            ...fields,
          };
        } else {
          if (body.rowVersion !== state.summary.rowVersion) return problem(409, 'VERSION_CONFLICT');
          if (state.summary.status === 'signed') return problem(409, 'FORM_LOCKED');
          bump(state.summary, fields);
        }
        return json(dischargeState(encounter.id));
      });
    },
  ),

  route<{ encounterId: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/discharge/summary/sign',
    async ({ request, params }) => {
      const auth = authorize(P.dischargeWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'discharge', async () => {
        const body = (await request.json()) as S['RowVersionOnly'];
        const encounter = inpatientEncounter(params.encounterId);
        if (encounter instanceof Response) return encounter;
        const state = discharge(encounter.id);
        if (!state.summary) return problem(422, 'DISCHARGE_INCOMPLETE');
        if (body.rowVersion !== state.summary.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (state.summary.status === 'signed') return problem(409, 'INVALID_TRANSITION');
        const who = actor(auth);
        bump(state.summary, {
          status: 'signed',
          signedAt: now(),
          signedByNameAr: who.nameAr,
          signedByNameEn: who.nameEn,
        });
        state.done.summary_signed = { at: now(), nameAr: who.nameAr, nameEn: who.nameEn };
        return json(dischargeState(encounter.id));
      });
    },
  ),

  route<{ encounterId: string; itemCode: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/discharge/clearance/:itemCode',
    async ({ request, params }) => {
      const auth = authorize(P.clearanceWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'discharge', () => {
        const encounter = inpatientEncounter(params.encounterId);
        if (encounter instanceof Response) return encounter;
        if (!clinicalReference.clearanceItems.some((i) => i.code === params.itemCode))
          return problem(404, 'NOT_FOUND');
        const state = discharge(encounter.id);
        if (state.clinicallyClearedAt) return problem(409, 'INVALID_TRANSITION');
        // The summary item is ticked by signing the summary, never by hand.
        if (params.itemCode === 'summary_signed') return problem(409, 'INVALID_TRANSITION');
        if (state.done[params.itemCode]) return problem(409, 'INVALID_TRANSITION');
        const who = actor(auth);
        state.done[params.itemCode] = { at: now(), nameAr: who.nameAr, nameEn: who.nameEn };
        return json(dischargeState(encounter.id));
      });
    },
  ),

  route<{ encounterId: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/discharge/complete',
    async ({ request, params }) => {
      const auth = authorize(P.clearanceWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'discharge', () => {
        const encounter = inpatientEncounter(params.encounterId);
        if (encounter instanceof Response) return encounter;
        const state = dischargeState(encounter.id);
        if (state.clinicallyClearedAt) return problem(409, 'INVALID_TRANSITION');
        if (state.clearance.some((i) => !i.done)) return problem(422, 'DISCHARGE_INCOMPLETE');
        const at = now();
        discharge(encounter.id).clinicallyClearedAt = at;
        bump(encounter, { clinicallyDischargedAt: at });
        onClinicalClearance(encounter, actor(auth), at);
        return json(dischargeState(encounter.id));
      });
    },
  ),
];
