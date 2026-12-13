import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hospitalDate } from '@/lib/dates/format';
import { atdId, publish } from '../atd-db';
import { db } from '../db';
import { activeAdmissionOf } from './admissions';
import { actor, Checker, now } from './clinical-helpers';
import { authorize, json, problem, route, withIdempotency } from './http-helpers';
import { linkableEpisodes } from './outpatient';

type S = Schemas;
const P = PERMISSIONS;

const patientById = (id: string) => db.patients.find((p) => p.id === id);

/** Re-points every record of `from` to `to`; returns how many were moved per kind. */
function moveRecords(from: string, to: string): S['PatientMerge']['moved'] {
  const move = (rows: { patientId: string }[]) => {
    let n = 0;
    rows.forEach((r) => {
      if (r.patientId === from) {
        r.patientId = to;
        n += 1;
      }
    });
    return n;
  };
  const visits = move(db.visits);
  const appointments = move(db.appointments);
  move(db.queue);
  const relatedPersons = move(db.relatedPersons);
  let couples = 0;
  db.atd.couples.forEach((c) => {
    if (c.wifePatientId === from) {
      c.wifePatientId = to;
      couples += 1;
    }
    if (c.husbandPatientId === from) {
      c.husbandPatientId = to;
      couples += 1;
    }
  });
  const admissions = move(db.atd.admissions);
  const encounters = move(db.clinical.encounters);
  const c = db.clinical;
  [
    c.notes,
    c.history,
    c.allergies,
    c.problems,
    c.vitals,
    c.orders,
    c.medicationOrders,
    c.cases,
    c.pregnancies,
    c.deliveries,
    c.forms,
    c.usage,
  ].forEach((rows) => move(rows));
  return { visits, appointments, relatedPersons, couples, admissions, encounters };
}

export const patientLinkHandlers = [
  route('post', '/v1/patients/newborn-registrations', async ({ request }) => {
    const auth = authorize(P.newbornRegister);
    if (auth instanceof Response) return auth;
    const body = (await request.json()) as S['NewbornRegistrationInput'];
    return withIdempotency(request, 'patient', () => {
      const bad = new Checker(body)
        .text('deliveryId', { required: true })
        .text('newbornId', { required: true })
        .response();
      if (bad) return bad;
      const delivery = db.clinical.deliveries.find((d) => d.id === body.deliveryId);
      const newborn = delivery?.newborns.find((n) => n.id === body.newbornId);
      if (!delivery || !newborn) return problem(404, 'NOT_FOUND');
      if (newborn.newbornPatientId) return problem(409, 'NEWBORN_ALREADY_REGISTERED');
      if (newborn.sex === 'undetermined')
        return problem(422, 'VALIDATION_FAILED', {
          errors: [{ field: 'sex', code: 'invalid' }],
        });
      const mother = patientById(delivery.patientId);
      if (!mother) return problem(404, 'NOT_FOUND');
      const at = now();
      db.counters.patient += 1;
      const id = `pat-${String(db.counters.patient).padStart(4, '0')}`;
      // J-09: provisional naming until the family gives the name.
      const patient: S['Patient'] = {
        fullNameAr: `${newborn.sex === 'male' ? 'مولود' : 'مولودة'} ${mother.fullNameAr}`,
        fullNameEn: mother.fullNameEn ? `Baby of ${mother.fullNameEn}` : null,
        nationalId: null,
        birthDate: hospitalDate(new Date(newborn.bornAt)),
        sex: newborn.sex,
        nationality: mother.nationality,
        religion: mother.religion ?? null,
        maritalStatus: null,
        bloodGroup: null,
        phone: mother.phone,
        whatsapp: null,
        email: null,
        address: mother.address ?? null,
        governorate: mother.governorate ?? null,
        occupation: null,
        referralSource: null,
        identifiers: [],
        id,
        mrn: `J-${String(100000 + db.counters.patient)}`,
        status: 'active',
        verificationStatus: 'unverified',
        mergedIntoId: null,
        createdAt: at,
        updatedAt: at,
        rowVersion: 1,
      };
      db.patients.push(patient);
      db.counters.related += 1;
      db.relatedPersons.push({
        id: `rp-${String(db.counters.related).padStart(4, '0')}`,
        patientId: id,
        relation: 'guardian',
        fullName: mother.fullNameAr,
        nationalId: mother.nationalId ?? null,
        phone: mother.phone,
        isGuarantor: true,
        isConsentSignatory: true,
        linkedPatientId: mother.id,
        rowVersion: 1,
      });
      newborn.newbornPatientId = id;
      publish(db.atd, {
        type: 'NewbornRegistered',
        sourceModule: 'M1',
        targetModules: ['M2'],
        aggregateId: id,
        summaryAr: `تسجيل ${patient.fullNameAr}`,
        summaryEn: `Newborn ${patient.mrn} registered, mother ${mother.mrn}`,
        payload: {
          newbornPatientId: id,
          motherPatientId: mother.id,
          deliveryId: delivery.id,
          newbornId: newborn.id,
        },
      });
      return json({ newbornId: newborn.id, patient }, 201);
    });
  }),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/admissions', ({ params }) => {
    const auth = authorize(P.admissionRead);
    if (auth instanceof Response) return auth;
    const items = db.atd.admissions
      .filter((a) => a.patientId === params.patientId)
      .sort((a, b) => b.admittedAt.localeCompare(a.admittedAt));
    return json({ items });
  }),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/episodes', ({ params }) => {
    const auth = authorize(P.patientRead);
    if (auth instanceof Response) return auth;
    if (!patientById(params.patientId)) return problem(404, 'NOT_FOUND');
    return json({ items: linkableEpisodes(params.patientId) });
  }),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/couples', ({ params }) => {
    const auth = authorize(P.patientRead);
    if (auth instanceof Response) return auth;
    return json(
      db.atd.couples.filter(
        (c) => c.wifePatientId === params.patientId || c.husbandPatientId === params.patientId,
      ),
    );
  }),

  route('post', '/v1/couples', async ({ request }) => {
    const auth = authorize(P.coupleWrite);
    if (auth instanceof Response) return auth;
    const body = (await request.json()) as S['CoupleInput'];
    return withIdempotency(request, 'couple', () => {
      const bad = new Checker(body)
        .text('wifePatientId', { required: true })
        .text('husbandPatientId', { required: true })
        .response();
      if (bad) return bad;
      const wife = patientById(body.wifePatientId);
      const husband = patientById(body.husbandPatientId);
      if (!wife || !husband) return problem(404, 'NOT_FOUND');
      if (wife.status !== 'active' || husband.status !== 'active')
        return problem(409, 'PATIENT_NOT_ACTIVE');
      // J-05: one female and one male patient, one active couple each.
      const busy = (id: string) =>
        db.atd.couples.some(
          (c) => c.status === 'active' && (c.wifePatientId === id || c.husbandPatientId === id),
        );
      if (wife.sex !== 'female' || husband.sex !== 'male' || busy(wife.id) || busy(husband.id))
        return problem(409, 'COUPLE_CONFLICT');
      const who = actor(auth);
      const couple: S['Couple'] = {
        id: atdId(db.atd, 'cpl'),
        wifePatientId: wife.id,
        wifeNameAr: wife.fullNameAr,
        wifeMrn: wife.mrn,
        husbandPatientId: husband.id,
        husbandNameAr: husband.fullNameAr,
        husbandMrn: husband.mrn,
        status: 'active',
        linkedAt: now(),
        linkedByNameAr: who.nameAr,
        linkedByNameEn: who.nameEn,
        endedAt: null,
        endReason: null,
        rowVersion: 1,
      };
      db.atd.couples.push(couple);
      publish(db.atd, {
        type: 'CoupleLinked',
        sourceModule: 'M1',
        targetModules: ['M3', 'M2'],
        aggregateId: couple.id,
        summaryAr: `ربط ${wife.fullNameAr} و${husband.fullNameAr}`,
        summaryEn: `Couple linked: ${wife.mrn} and ${husband.mrn}`,
        payload: { coupleId: couple.id, wifePatientId: wife.id, husbandPatientId: husband.id },
      });
      return json(couple, 201);
    });
  }),

  route<{ coupleId: string }>('post', '/v1/couples/:coupleId/end', async ({ request, params }) => {
    const auth = authorize(P.coupleWrite);
    if (auth instanceof Response) return auth;
    const body = (await request.json()) as S['CoupleEndInput'];
    return withIdempotency(request, 'couple', () => {
      const bad = new Checker(body).text('reason', { required: true, min: 3, max: 500 }).response();
      if (bad) return bad;
      const couple = db.atd.couples.find((c) => c.id === params.coupleId);
      if (!couple) return problem(404, 'NOT_FOUND');
      if (body.rowVersion !== couple.rowVersion) return problem(409, 'VERSION_CONFLICT');
      if (couple.status !== 'active') return problem(409, 'INVALID_TRANSITION');
      Object.assign(couple, {
        status: 'ended',
        endedAt: now(),
        endReason: body.reason.trim(),
        rowVersion: couple.rowVersion + 1,
      });
      return json(couple);
    });
  }),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/merges', ({ params }) => {
    const auth = authorize(P.patientRead);
    if (auth instanceof Response) return auth;
    return json(
      db.atd.merges.filter(
        (m) => m.survivorPatientId === params.patientId || m.mergedPatientId === params.patientId,
      ),
    );
  }),

  route<{ patientId: string }>(
    'post',
    '/v1/patients/:patientId/merge',
    async ({ request, params }) => {
      const auth = authorize(P.patientMerge);
      if (auth instanceof Response) return auth;
      const body = (await request.json()) as S['PatientMergeInput'];
      return withIdempotency(request, 'patient', () => {
        const bad = new Checker(body)
          .text('duplicatePatientId', { required: true })
          .text('reason', { required: true, min: 10, max: 1000 })
          .text('confirmMrn', { required: true })
          .response();
        if (bad) return bad;
        const survivor = patientById(params.patientId);
        const duplicate = patientById(body.duplicatePatientId);
        if (!survivor || !duplicate) return problem(404, 'NOT_FOUND');
        if (body.rowVersion !== survivor.rowVersion) return problem(409, 'VERSION_CONFLICT');
        if (body.confirmMrn.trim().toUpperCase() !== duplicate.mrn.toUpperCase())
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'confirmMrn', code: 'mismatch' }],
          });
        // J-03: no self-merge, no merged records, no active admission on either side.
        if (
          survivor.id === duplicate.id ||
          survivor.status !== 'active' ||
          duplicate.status !== 'active' ||
          activeAdmissionOf(survivor.id) ||
          activeAdmissionOf(duplicate.id)
        )
          return problem(409, 'MERGE_NOT_ALLOWED');
        const at = now();
        const moved = moveRecords(duplicate.id, survivor.id);
        const carried: S['PatientIdentifier'][] = [
          { system: 'MERGED_MRN', value: duplicate.mrn },
          ...duplicate.identifiers.filter(
            (i) => !survivor.identifiers.some((s) => s.system === i.system && s.value === i.value),
          ),
        ];
        Object.assign(survivor, {
          identifiers: [...survivor.identifiers, ...carried],
          nationalId: survivor.nationalId ?? duplicate.nationalId ?? null,
          updatedAt: at,
          rowVersion: survivor.rowVersion + 1,
        });
        Object.assign(duplicate, {
          status: 'merged',
          mergedIntoId: survivor.id,
          nationalId: null,
          updatedAt: at,
          rowVersion: duplicate.rowVersion + 1,
        });
        const who = actor(auth);
        db.atd.merges.push({
          id: atdId(db.atd, 'mrg'),
          survivorPatientId: survivor.id,
          survivorMrn: survivor.mrn,
          mergedPatientId: duplicate.id,
          mergedMrn: duplicate.mrn,
          mergedNameAr: duplicate.fullNameAr,
          reason: body.reason.trim(),
          mergedAt: at,
          mergedByNameAr: who.nameAr,
          mergedByNameEn: who.nameEn,
          moved,
        });
        publish(db.atd, {
          type: 'PatientsMerged',
          sourceModule: 'M1',
          targetModules: ['M2', 'M3', 'M5', 'M8'],
          aggregateId: survivor.id,
          summaryAr: `دمج ${duplicate.mrn} في ${survivor.mrn}`,
          summaryEn: `${duplicate.mrn} merged into ${survivor.mrn}`,
          payload: { survivorPatientId: survivor.id, mergedPatientId: duplicate.id },
        });
        return json(survivor);
      });
    },
  ),
];
