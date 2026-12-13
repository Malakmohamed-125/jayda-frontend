import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hospitalDate } from '@/lib/dates/format';
import { cairoLocalToUtcIso, mockClock } from '../clock';
import { publishUsage } from '../atd-db';
import { db } from '../db';
import { clinicalReference } from '../fixtures/clinical-reference';
import {
  actor,
  bump,
  isTrue,
  Checker,
  encounterById,
  now,
  writableEncounter,
} from './clinical-helpers';
import { authorize, json, problem, route, withIdempotency } from './http-helpers';

type S = Schemas;
const P = PERMISSIONS;
const ref = clinicalReference;
const id = (prefix: string) => {
  db.clinical.seq += 1;
  return `${prefix}-${String(db.clinical.seq).padStart(5, '0')}`;
};

/** PROVISIONAL (C-31): a scheduled dose may be recorded as given from 60 minutes before it is due. */
const EARLY_WINDOW_MS = 60 * 60_000;

function catalogueFlags(test: S['TestCatalogItem'] | undefined, value: number | null) {
  if (!test || value === null) return { abnormal: false, critical: false };
  const below = (limit: number | null) => limit !== null && value < limit;
  const above = (limit: number | null) => limit !== null && value > limit;
  return {
    abnormal: below(test.refLow) || above(test.refHigh),
    critical: below(test.criticalLow) || above(test.criticalHigh),
  };
}

/** Materialise the due doses of an order for one hospital date (idempotent). */
function ensureDoses(order: S['MedicationOrder'], date: string) {
  if (order.prn) return;
  const frequency = ref.frequencies.find((f) => f.code === order.frequencyCode);
  if (!frequency) return;
  const times =
    frequency.code === 'STAT'
      ? hospitalDate(new Date(order.startsAt)) === date
        ? [order.startsAt]
        : []
      : frequency.times.map((t) => cairoLocalToUtcIso(date, t));
  times.forEach((scheduledAt) => {
    if (scheduledAt < order.startsAt) return;
    if (order.stopsAt && scheduledAt >= order.stopsAt) return;
    const doseId = `adm-${order.id}-${scheduledAt}`;
    if (db.clinical.administrations.some((a) => a.id === doseId)) return;
    if (order.status === 'stopped') return;
    db.clinical.administrations.push({
      id: doseId,
      orderId: order.id,
      scheduledAt,
      status: 'due',
      givenAt: null,
      recordedByNameAr: null,
      recordedByNameEn: null,
      reason: null,
      batchRef: null,
      barcodeConfirmed: false,
      usageId: null,
      rowVersion: 1,
    });
  });
}

/** Simulated point-of-care usage record for a given dose (inventory deduction is DEP). */
function usageForDose(order: S['MedicationOrder'], user: ReturnType<typeof actor>): string {
  const usageId = id('use');
  db.clinical.usage.push({
    id: usageId,
    patientId: order.patientId,
    encounterId: order.encounterId,
    caseId: null,
    itemCode: order.itemCode,
    itemNameAr: order.itemNameAr,
    itemNameEn: order.itemNameEn,
    sizeSpec: null,
    qty: 1,
    context: 'ward',
    kitCode: null,
    recordedByNameAr: user.nameAr,
    recordedByNameEn: user.nameEn,
    eventAt: now(),
    status: 'active',
    reversalOf: null,
    reversedById: null,
    reason: null,
  });
  const usage = db.clinical.usage.at(-1);
  if (usage) publishUsage(db.atd, usage);
  return usageId;
}

/**
 * PROVISIONAL allergy screen (C-32): text match of the patient's active allergy substances
 * against the drug name and its allergy groups. It is NOT a drug-interaction or cross-reactivity
 * engine; the clinical lead must decide the real rules and data source.
 */
function allergyMatches(patientId: string, item: S['MedicationItem']) {
  const names = [item.nameEn, item.nameAr, ...(item.allergyGroups ?? [])].map((n) =>
    n.toLowerCase(),
  );
  return db.clinical.allergies.filter((a) => {
    if (a.patientId !== patientId || a.status !== 'active') return false;
    const substance = a.substance.trim().toLowerCase();
    return names.some((n) => n.includes(substance) || substance.includes(n));
  });
}

export const clinicalOrderHandlers = [
  route<{ encounterId: string }>(
    'get',
    '/v1/clinical/encounters/:encounterId/orders',
    ({ params }) => {
      const auth = authorize(P.clinicalRead);
      if (auth instanceof Response) return auth;
      if (!encounterById(params.encounterId)) return problem(404, 'NOT_FOUND');
      return json({
        items: db.clinical.orders
          .filter((o) => o.encounterId === params.encounterId)
          .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
      });
    },
  ),

  route<{ encounterId: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/orders',
    async ({ request, params }) => {
      const auth = authorize(P.orderWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'clinical_order', async () => {
        const body = (await request.json()) as S['OrderCreate'];
        const test = ref.tests.find((t) => t.code === body.testCode);
        const check = new Checker(body)
          .oneOf('priority', ['routine', 'urgent'])
          .text('clinicalNote', { max: 500 });
        if (!test) check.errors.push({ field: 'testCode', code: 'invalid' });
        const invalid = check.response();
        if (invalid || !test) return invalid ?? problem(400, 'VALIDATION_FAILED');
        const encounter = writableEncounter(params.encounterId);
        if (encounter instanceof Response) return encounter;
        const who = actor(auth);
        const order: S['ClinicalOrder'] = {
          id: id('ord'),
          encounterId: encounter.id,
          patientId: encounter.patientId,
          patientNameAr: encounter.patientNameAr,
          patientNameEn: encounter.patientNameEn,
          patientMrn: encounter.patientMrn,
          orderType: test.orderType,
          testCode: test.code,
          testNameAr: test.nameAr,
          testNameEn: test.nameEn,
          priority: body.priority,
          clinicalNote: body.clinicalNote?.trim() || null,
          requestedByNameAr: who.nameAr,
          requestedByNameEn: who.nameEn,
          requestedAt: now(),
          status: 'requested',
          result: null,
          cancelReason: null,
          rowVersion: 1,
        };
        db.clinical.orders.push(order);
        return json(order, 201);
      });
    },
  ),

  route('get', '/v1/clinical/orders', ({ request }) => {
    const auth = authorize(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const orderType = url.searchParams.get('orderType');
    const critical = url.searchParams.get('criticalUnacknowledged') === 'true';
    const items = db.clinical.orders
      .filter(
        (o) =>
          (!status || o.status === status) &&
          (!orderType || o.orderType === orderType) &&
          (!critical || Boolean(o.result?.critical && !o.result.acknowledgedAt)),
      )
      .sort(
        (a, b) =>
          (a.priority === 'urgent' ? 0 : 1) - (b.priority === 'urgent' ? 0 : 1) ||
          a.requestedAt.localeCompare(b.requestedAt),
      );
    return json({ items });
  }),

  route<{ orderId: string }>(
    'post',
    '/v1/clinical/orders/:orderId/result',
    async ({ request, params }) => {
      const auth = authorize(P.resultWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'clinical_order', async () => {
        const body = (await request.json()) as S['ResultEntry'];
        const order = db.clinical.orders.find((o) => o.id === params.orderId);
        if (!order) return problem(404, 'NOT_FOUND');
        const check = new Checker(body)
          .number('value', { min: -1e6, max: 1e6 })
          .text('valueText', { max: 200 })
          .text('reportText', { max: 8000 })
          .text('fileName', { max: 200 });
        // An uploaded file (13 Dec) must be this order's result file for this patient.
        const file = body.fileId ? db.clinical.files.find((f) => f.id === body.fileId) : undefined;
        if (
          body.fileId &&
          (!file ||
            file.purpose !== 'result' ||
            file.patientId !== order.patientId ||
            file.orderId !== order.id)
        )
          check.errors.push({ field: 'fileId', code: 'invalid' });
        if (
          body.value == null &&
          !body.valueText?.trim() &&
          !body.reportText?.trim() &&
          !body.fileName?.trim() &&
          !file
        )
          check.errors.push({ field: 'value', code: 'required' });
        const invalid = check.response();
        if (invalid) return invalid;
        if (body.rowVersion !== order.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (order.status !== 'requested') return problem(409, 'INVALID_TRANSITION');
        const test = ref.tests.find((t) => t.code === order.testCode);
        const flags = catalogueFlags(test, body.value ?? null);
        const who = actor(auth);
        return json(
          bump(order, {
            status: 'resulted',
            result: {
              value: body.value ?? null,
              valueText: body.valueText?.trim() || null,
              unit: test?.unit ?? null,
              reportText: body.reportText?.trim() || null,
              fileName: file?.fileName ?? (body.fileName?.trim() || null),
              file: file ?? null,
              resultedAt: now(),
              resultedByNameAr: who.nameAr,
              resultedByNameEn: who.nameEn,
              abnormal: flags.abnormal || flags.critical || isTrue(body.markCritical),
              critical: flags.critical || isTrue(body.markCritical),
              acknowledgedAt: null,
              acknowledgedByNameAr: null,
              acknowledgedByNameEn: null,
            },
          }),
        );
      });
    },
  ),

  route<{ orderId: string }>(
    'post',
    '/v1/clinical/orders/:orderId/cancel',
    async ({ request, params }) => {
      const auth = authorize(P.orderWrite);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'clinical_order', async () => {
        const body = (await request.json()) as S['ReasonedRowVersion'];
        const order = db.clinical.orders.find((o) => o.id === params.orderId);
        if (!order) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .text('reason', { min: 3, max: 500, required: true })
          .response();
        if (invalid) return invalid;
        if (body.rowVersion !== order.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (order.status !== 'requested') return problem(409, 'INVALID_TRANSITION');
        return json(bump(order, { status: 'cancelled', cancelReason: body.reason.trim() }));
      });
    },
  ),

  route<{ orderId: string }>(
    'post',
    '/v1/clinical/orders/:orderId/acknowledge',
    async ({ request, params }) => {
      const auth = authorize(P.resultAcknowledge);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'clinical_order', async () => {
        const body = (await request.json()) as S['RowVersionOnly'];
        const order = db.clinical.orders.find((o) => o.id === params.orderId);
        if (!order) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== order.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (!order.result || order.result.acknowledgedAt) return problem(409, 'INVALID_TRANSITION');
        const who = actor(auth);
        return json(
          bump(order, {
            result: {
              ...order.result,
              acknowledgedAt: now(),
              acknowledgedByNameAr: who.nameAr,
              acknowledgedByNameEn: who.nameEn,
            },
          }),
        );
      });
    },
  ),

  route<{ encounterId: string }>(
    'get',
    '/v1/clinical/encounters/:encounterId/medication-chart',
    ({ request, params }) => {
      const auth = authorize(P.clinicalRead);
      if (auth instanceof Response) return auth;
      if (!encounterById(params.encounterId)) return problem(404, 'NOT_FOUND');
      const date = new URL(request.url).searchParams.get('date');
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date))
        return problem(400, 'VALIDATION_FAILED', { errors: [{ field: 'date', code: 'required' }] });
      const orders = db.clinical.medicationOrders.filter(
        (o) => o.encounterId === params.encounterId,
      );
      orders.forEach((o) => {
        ensureDoses(o, date);
      });
      const orderIds = new Set(orders.map((o) => o.id));
      const administrations = db.clinical.administrations
        .filter((a) => orderIds.has(a.orderId))
        .filter((a) => hospitalDate(new Date(a.scheduledAt ?? a.givenAt ?? '')) === date)
        .sort((a, b) =>
          (a.scheduledAt ?? a.givenAt ?? '').localeCompare(b.scheduledAt ?? b.givenAt ?? ''),
        );
      return json({
        encounterId: params.encounterId,
        date,
        orders: orders.sort((a, b) => b.orderedAt.localeCompare(a.orderedAt)),
        administrations,
      });
    },
  ),

  route<{ encounterId: string }>(
    'post',
    '/v1/clinical/encounters/:encounterId/medication-orders',
    async ({ request, params }) => {
      const auth = authorize(P.medicationOrder);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'medication_order', async () => {
        const body = (await request.json()) as S['MedicationOrderCreate'];
        const item = ref.medications.find((m) => m.code === body.itemCode);
        const frequency = ref.frequencies.find((f) => f.code === body.frequencyCode);
        const check = new Checker(body)
          .number('dose', { min: 0.0001, max: 100000, required: true })
          .oneOf('route', ref.routes)
          .dateTime('startsAt', { required: true })
          .dateTime('stopsAt')
          .text('instructions', { max: 500 })
          .text('prnIndication', { max: 200, required: isTrue(body.prn) })
          .text('allergyOverrideReason', { max: 500 });
        if (!item) check.errors.push({ field: 'itemCode', code: 'invalid' });
        if (!frequency) check.errors.push({ field: 'frequencyCode', code: 'invalid' });
        if (body.prn !== (body.frequencyCode === 'PRN'))
          check.errors.push({ field: 'frequencyCode', code: 'mismatch' });
        if (body.stopsAt && body.stopsAt <= body.startsAt)
          check.errors.push({ field: 'stopsAt', code: 'out_of_range' });
        const invalid = check.response();
        if (invalid || !item) return invalid ?? problem(400, 'VALIDATION_FAILED');
        const encounter = writableEncounter(params.encounterId);
        if (encounter instanceof Response) return encounter;
        const matches = allergyMatches(encounter.patientId, item);
        const override = body.allergyOverrideReason?.trim() ?? '';
        if (matches.length && override.length < 3) {
          return problem(409, 'ALLERGY_WARNING', {
            warnings: matches.map((a) => ({
              code: 'allergy_match',
              detail: `${a.substance} (${a.severity})${a.reaction ? `: ${a.reaction}` : ''}`,
            })),
          });
        }
        const who = actor(auth);
        const order: S['MedicationOrder'] = {
          id: id('mo'),
          encounterId: encounter.id,
          patientId: encounter.patientId,
          itemCode: item.code,
          itemNameAr: item.nameAr,
          itemNameEn: item.nameEn,
          dose: body.dose,
          doseUnit: item.doseUnit,
          route: body.route,
          frequencyCode: body.frequencyCode,
          prn: body.prn,
          prnIndication: body.prn ? (body.prnIndication?.trim() ?? null) : null,
          startsAt: body.startsAt,
          stopsAt: body.stopsAt ?? null,
          instructions: body.instructions?.trim() || null,
          status: 'active',
          orderedByNameAr: who.nameAr,
          orderedByNameEn: who.nameEn,
          orderedAt: now(),
          stopReason: null,
          allergyOverrideReason: matches.length ? override : null,
          rowVersion: 1,
        };
        db.clinical.medicationOrders.push(order);
        return json(order, 201);
      });
    },
  ),

  route<{ orderId: string }>(
    'post',
    '/v1/clinical/medication-orders/:orderId/stop',
    async ({ request, params }) => {
      const auth = authorize(P.medicationOrder);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'medication_order', async () => {
        const body = (await request.json()) as S['ReasonedRowVersion'];
        const order = db.clinical.medicationOrders.find((o) => o.id === params.orderId);
        if (!order) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .text('reason', { min: 3, max: 500, required: true })
          .response();
        if (invalid) return invalid;
        if (body.rowVersion !== order.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (order.status !== 'active') return problem(409, 'INVALID_TRANSITION');
        const at = now();
        db.clinical.administrations = db.clinical.administrations.filter(
          (a) => !(a.orderId === order.id && a.status === 'due' && (a.scheduledAt ?? '') > at),
        );
        return json(
          bump(order, { status: 'stopped', stopsAt: at, stopReason: body.reason.trim() }),
        );
      });
    },
  ),

  route<{ administrationId: string }>(
    'post',
    '/v1/clinical/administrations/:administrationId/record',
    async ({ request, params }) => {
      const auth = authorize(P.medicationAdminister);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'medication_administration', async () => {
        const body = (await request.json()) as S['AdministrationRecord'];
        const dose = db.clinical.administrations.find((a) => a.id === params.administrationId);
        if (!dose) return problem(404, 'NOT_FOUND');
        const order = db.clinical.medicationOrders.find((o) => o.id === dose.orderId);
        if (!order) return problem(404, 'NOT_FOUND');
        const check = new Checker(body)
          .oneOf('status', ['given', 'held', 'refused', 'missed'])
          .text('reason', { min: 2, max: 300, required: body.status !== 'given' })
          .text('batchRef', { max: 60 });
        if (
          body.status === 'given' &&
          dose.scheduledAt &&
          Date.parse(dose.scheduledAt) - mockClock.now().getTime() > EARLY_WINDOW_MS
        )
          check.errors.push({ field: 'status', code: 'out_of_range' });
        const invalid = check.response();
        if (invalid) return invalid;
        if (body.rowVersion !== dose.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (dose.status !== 'due') return problem(409, 'INVALID_TRANSITION');
        const encounter = writableEncounter(order.encounterId);
        if (encounter instanceof Response) return encounter;
        const who = actor(auth);
        return json(
          bump(dose, {
            status: body.status,
            givenAt: body.status === 'given' ? now() : null,
            recordedByNameAr: who.nameAr,
            recordedByNameEn: who.nameEn,
            reason: body.reason?.trim() || null,
            batchRef: body.batchRef?.trim() || null,
            barcodeConfirmed: body.status === 'given' && isTrue(body.barcodeConfirmed),
            usageId: body.status === 'given' ? usageForDose(order, who) : null,
          }),
        );
      });
    },
  ),

  route<{ orderId: string }>(
    'post',
    '/v1/clinical/medication-orders/:orderId/prn-doses',
    async ({ request, params }) => {
      const auth = authorize(P.medicationAdminister);
      if (auth instanceof Response) return auth;
      return withIdempotency(request, 'medication_administration', async () => {
        const body = (await request.json()) as S['PrnDoseCreate'];
        const order = db.clinical.medicationOrders.find((o) => o.id === params.orderId);
        if (!order) return problem(404, 'NOT_FOUND');
        const invalid = new Checker(body)
          .text('reason', { min: 2, max: 300, required: true })
          .text('batchRef', { max: 60 })
          .response();
        if (invalid) return invalid;
        if (!order.prn || order.status !== 'active') return problem(409, 'INVALID_TRANSITION');
        const encounter = writableEncounter(order.encounterId);
        if (encounter instanceof Response) return encounter;
        const who = actor(auth);
        const dose: S['MedicationAdministration'] = {
          id: id('adm'),
          orderId: order.id,
          scheduledAt: null,
          status: 'given',
          givenAt: now(),
          recordedByNameAr: who.nameAr,
          recordedByNameEn: who.nameEn,
          reason: body.reason.trim(),
          batchRef: body.batchRef?.trim() || null,
          barcodeConfirmed: isTrue(body.barcodeConfirmed),
          usageId: usageForDose(order, who),
          rowVersion: 1,
        };
        db.clinical.administrations.push(dose);
        return json(dose, 201);
      });
    },
  ),
];
