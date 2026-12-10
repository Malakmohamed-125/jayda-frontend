import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { ARABIC_NAME, normalizeArabicName } from '@/lib/validation/arabic-text';
import { normalizeDigits, parseNationalId } from '@/lib/validation/egyptian-national-id';
import { mockClock } from '../clock';
import { db } from '../db';
import {
  authorize,
  json,
  noContent,
  paginate,
  problem,
  route,
  withIdempotency,
} from './http-helpers';

type Patient = Schemas['Patient'];
type FieldError = Schemas['FieldError'];

export function toSummary(p: Patient): Schemas['PatientSummary'] {
  return {
    id: p.id,
    mrn: p.mrn,
    fullNameAr: p.fullNameAr,
    fullNameEn: p.fullNameEn ?? null,
    nationalIdLast4: p.nationalId ? p.nationalId.slice(-4) : null,
    birthDate: p.birthDate,
    sex: p.sex,
    phone: p.phone,
    status: p.status,
    verificationStatus: p.verificationStatus,
  };
}

function firstTwoTokens(name: string): string {
  return normalizeArabicName(name).split(' ').slice(0, 2).join(' ');
}

/** PROVISIONAL duplicate rules (A-03). */
export function findDuplicates(
  input: Schemas['DuplicateCheckRequest'],
): Schemas['DuplicateCandidate'][] {
  const candidates: Schemas['DuplicateCandidate'][] = [];
  for (const p of db.patients) {
    if (p.id === input.excludePatientId || p.status === 'merged') continue;
    if (input.nationalId && p.nationalId === normalizeDigits(input.nationalId)) {
      candidates.push({ patient: toSummary(p), matchType: 'national_id', severity: 'block' });
      continue;
    }
    const sameName = input.fullNameAr
      ? firstTwoTokens(p.fullNameAr) === firstTwoTokens(input.fullNameAr)
      : false;
    if (sameName && input.phone && p.phone === normalizeDigits(input.phone)) {
      candidates.push({ patient: toSummary(p), matchType: 'phone_and_name', severity: 'warn' });
    } else if (sameName && input.birthDate && p.birthDate === input.birthDate) {
      candidates.push({
        patient: toSummary(p),
        matchType: 'name_and_birth_date',
        severity: 'warn',
      });
    }
  }
  return candidates;
}

/** Minimal server-side validation mirror (the real backend remains authoritative). */
function validatePatientFields(
  body: Partial<Schemas['PatientCreate']>,
  partial: boolean,
): FieldError[] {
  const errors: FieldError[] = [];
  // CL-04, CL-09, CL-11: a full registration needs the English name, e-mail, national ID and
  // nationality. A quick registration from booking (FAP B3 fallback) is saved as "unverified"
  // with the minimum and is completed at check-in, when the full set becomes required.
  const minimum = ['fullNameAr', 'birthDate', 'sex', 'nationality', 'phone'] as const;
  const full = [...minimum, 'fullNameEn', 'nationalId', 'email'] as const;
  const required = body.verificationStatus === 'unverified' ? minimum : full;
  for (const field of required) {
    const value = body[field];
    const missing = value === undefined ? !partial : value === null || value === '';
    if (missing) errors.push({ field, code: 'required' });
  }
  // CL-03: name scripts are checked by the server too.
  if (body.fullNameAr && !ARABIC_NAME.test(body.fullNameAr))
    errors.push({ field: 'fullNameAr', code: 'arabic_only' });
  if (body.fullNameEn && !/^[A-Za-z][A-Za-z .'-]*$/.test(body.fullNameEn))
    errors.push({ field: 'fullNameEn', code: 'latin_only' });
  if (body.nationalId) {
    const parsed = parseNationalId(body.nationalId, mockClock.today());
    if (!parsed.ok) errors.push({ field: 'nationalId', code: 'invalid_format' });
    else {
      if (body.birthDate && body.birthDate !== parsed.value.birthDate)
        errors.push({ field: 'birthDate', code: 'mismatch' });
      if (body.sex && body.sex !== parsed.value.sex)
        errors.push({ field: 'sex', code: 'mismatch' });
    }
  }
  if (body.birthDate && body.birthDate > mockClock.today())
    errors.push({ field: 'birthDate', code: 'out_of_range' });
  // CL-05 (provisional): a passport number is exactly 9 letters or digits.
  (body.identifiers ?? []).forEach((identifier, index) => {
    if (identifier.system === 'PASSPORT' && !/^[A-Za-z0-9]{9}$/.test(identifier.value.trim()))
      errors.push({ field: `identifiers.${index}.value`, code: 'invalid_format' });
    const image = identifier.documentImage;
    if (image && (!/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > 1_500_000))
      errors.push({ field: `identifiers.${index}.documentImage`, code: 'invalid' });
  });
  return errors;
}

function matchesQuery(p: Patient, q: string): boolean {
  const digits = normalizeDigits(q);
  if (/^\d+$/.test(digits)) {
    return (
      (p.nationalId ?? '').includes(digits) ||
      p.phone.includes(digits) ||
      p.mrn.replace(/\D/g, '').includes(digits) ||
      p.identifiers.some((i) => i.value.includes(digits))
    );
  }
  const needle = normalizeArabicName(q);
  return (
    normalizeArabicName(p.fullNameAr).includes(needle) ||
    (p.fullNameEn ?? '').toLowerCase().includes(needle) ||
    p.mrn.toLowerCase() === needle
  );
}

const RELATIONS_AT_REGISTRATION = new Set([
  'spouse',
  'guarantor',
  'guardian',
  'consent_signatory',
  'relative',
]);

/** Related persons sent with a new patient (10 Dec): same rules as POST related-persons. */
function validateRelatedAtRegistration(body: Schemas['PatientCreate']) {
  const errors: Schemas['FieldError'][] = [];
  const people = body.relatedPersons ?? [];
  if (people.length > 5) errors.push({ field: 'relatedPersons', code: 'out_of_range' });
  people.forEach((person, index) => {
    const at = (field: string) => `relatedPersons.${String(index)}.${field}`;
    if (!RELATIONS_AT_REGISTRATION.has(person.relation))
      errors.push({ field: at('relation'), code: 'required' });
    if (!person.fullName || person.fullName.trim().length < 2)
      errors.push({ field: at('fullName'), code: 'too_short' });
    const nid = person.nationalId ? normalizeDigits(person.nationalId) : null;
    if (nid && !/^[23]\d{13}$/.test(nid))
      errors.push({ field: at('nationalId'), code: 'invalid_format' });
    else if (nid && body.nationalId && nid === normalizeDigits(body.nationalId))
      errors.push({ field: at('nationalId'), code: 'same_as_patient' });
    const phone = person.phone ? normalizeDigits(person.phone) : null;
    if (phone && !/^01[0125]\d{8}$/.test(phone))
      errors.push({ field: at('phone'), code: 'invalid_format' });
  });
  return errors;
}

export const patientHandlers = [
  route('get', '/v1/patients', ({ request }) => {
    const auth = authorize(PERMISSIONS.patientRead);
    if (auth instanceof Response) return auth;
    const url = new URL(request.url);
    const q = url.searchParams.get('q')?.trim() ?? '';
    if (q.length === 1)
      return problem(400, 'VALIDATION_FAILED', { errors: [{ field: 'q', code: 'too_short' }] });
    const status = url.searchParams.get('status');
    const sex = url.searchParams.get('sex');
    const sort = url.searchParams.get('sort') ?? 'created_desc';
    let rows = db.patients.filter((p) => p.status !== 'merged');
    if (q) rows = rows.filter((p) => matchesQuery(p, q));
    if (status) rows = rows.filter((p) => p.status === status);
    if (sex) rows = rows.filter((p) => p.sex === sex);
    rows = [...rows].sort((a, b) => {
      switch (sort) {
        case 'name_asc':
          return a.fullNameAr.localeCompare(b.fullNameAr, 'ar');
        case 'name_desc':
          return b.fullNameAr.localeCompare(a.fullNameAr, 'ar');
        case 'created_asc':
          return a.createdAt.localeCompare(b.createdAt);
        default:
          return b.createdAt.localeCompare(a.createdAt);
      }
    });
    const page = paginate(rows, url);
    return json({ ...page, items: page.items.map(toSummary) });
  }),

  route('post', '/v1/patients/duplicate-check', async ({ request }) => {
    const auth = authorize(PERMISSIONS.patientRegister);
    if (auth instanceof Response) return auth;
    const body = (await request.json()) as Schemas['DuplicateCheckRequest'];
    return json({ candidates: findDuplicates(body) });
  }),

  route('post', '/v1/patients', async ({ request }) => {
    const auth = authorize(PERMISSIONS.patientRegister);
    if (auth instanceof Response) return auth;
    return withIdempotency(request, 'patient', async () => {
      const body = (await request.json()) as Schemas['PatientCreate'];
      const errors = [
        ...validatePatientFields(body, false),
        ...validateRelatedAtRegistration(body),
      ];
      if (errors.length > 0) return problem(400, 'VALIDATION_FAILED', { errors });
      const duplicates = findDuplicates({
        nationalId: body.nationalId ?? null,
        fullNameAr: body.fullNameAr,
        phone: body.phone,
        birthDate: body.birthDate,
      });
      const blocking = duplicates.filter((d) => d.severity === 'block');
      const overridden = new Set(body.duplicateOverride?.candidateIds ?? []);
      const unconfirmed = duplicates.filter(
        (d) => d.severity === 'warn' && !overridden.has(d.patient.id),
      );
      if (blocking.length > 0 || unconfirmed.length > 0) {
        return problem(409, 'DUPLICATE_PATIENT', { duplicates: [...blocking, ...unconfirmed] });
      }
      db.counters.patient += 1;
      const now = mockClock.now().toISOString();
      const id = `pat-${String(db.counters.patient).padStart(4, '0')}`;
      const patient: Patient = {
        fullNameEn: null,
        nationalId: null,
        religion: null,
        maritalStatus: null,
        bloodGroup: null,
        whatsapp: null,
        email: null,
        address: null,
        governorate: null,
        occupation: null,
        referralSource: null,
        ...body,
        identifiers: (body.identifiers ?? []).filter((i) => i.system !== 'MERGED_MRN'),
        id,
        mrn: `J-${String(100000 + db.counters.patient)}`,
        status: 'active',
        mergedIntoId: null,
        createdAt: now,
        updatedAt: now,
        rowVersion: 1,
      };
      delete (patient as Partial<Schemas['PatientCreate']>).duplicateOverride;
      delete (patient as Partial<Schemas['PatientCreate']>).relatedPersons;
      db.patients.push(patient);
      // Related persons recorded during registration (10 Dec), saved with the patient.
      for (const person of body.relatedPersons ?? []) {
        db.counters.related += 1;
        db.relatedPersons.push({
          ...person,
          fullName: person.fullName.trim(),
          nationalId: person.nationalId ? normalizeDigits(person.nationalId) : null,
          phone: person.phone ? normalizeDigits(person.phone) : null,
          linkedPatientId: person.linkedPatientId ?? null,
          id: `rp-${String(db.counters.related).padStart(4, '0')}`,
          rowVersion: 1,
          patientId: id,
        });
      }
      if (body.duplicateOverride) {
        db.duplicateOverrides.push({
          patientId: id,
          candidateIds: body.duplicateOverride.candidateIds,
          at: now,
          by: auth.user.id,
        });
      }
      return json(patient, 201);
    });
  }),

  route<{ patientId: string }>('get', '/v1/patients/:patientId', ({ params }) => {
    const auth = authorize(PERMISSIONS.patientRead);
    if (auth instanceof Response) return auth;
    const patient = db.patients.find((p) => p.id === params.patientId);
    return patient ? json(patient) : problem(404, 'NOT_FOUND');
  }),

  route<{ patientId: string }>('patch', '/v1/patients/:patientId', async ({ request, params }) => {
    const auth = authorize(PERMISSIONS.patientUpdate);
    if (auth instanceof Response) return auth;
    const patient = db.patients.find((p) => p.id === params.patientId);
    if (!patient) return problem(404, 'NOT_FOUND');
    const body = (await request.json()) as Schemas['PatientUpdate'];
    if (patient.status === 'merged') return problem(409, 'PATIENT_NOT_ACTIVE');
    if (body.rowVersion !== patient.rowVersion) return problem(409, 'VERSION_CONFLICT');
    const merged = { ...patient, ...body };
    const errors = validatePatientFields(merged, false);
    if (errors.length > 0) return problem(400, 'VALIDATION_FAILED', { errors });
    if (body.nationalId && body.nationalId !== patient.nationalId) {
      const clash = db.patients.find(
        (p) => p.id !== patient.id && p.nationalId === body.nationalId,
      );
      if (clash) {
        return problem(409, 'DUPLICATE_PATIENT', {
          duplicates: [{ patient: toSummary(clash), matchType: 'national_id', severity: 'block' }],
        });
      }
    }
    const { rowVersion: _ignored, ...changes } = body;
    const serverIdentifiers = patient.identifiers.filter((i) => i.system === 'MERGED_MRN');
    if (changes.identifiers) {
      changes.identifiers = [
        ...changes.identifiers.filter((i) => i.system !== 'MERGED_MRN'),
        ...serverIdentifiers,
      ];
    }
    Object.assign(patient, changes, {
      rowVersion: patient.rowVersion + 1,
      updatedAt: mockClock.now().toISOString(),
    });
    // outpatient-service keeps a local copy of name/phone (FAP B6 local_patient): simulate the event.
    for (const appointment of db.appointments) {
      if (appointment.patientId === patient.id) {
        appointment.patientNameAr = patient.fullNameAr;
        appointment.patientNameEn = patient.fullNameEn ?? null;
        appointment.patientPhone = patient.phone;
        appointment.patientVerificationStatus = patient.verificationStatus;
      }
    }
    for (const entry of db.queue) {
      if (entry.patientId === patient.id) {
        entry.patientNameAr = patient.fullNameAr;
        entry.patientNameEn = patient.fullNameEn ?? null;
      }
    }
    return json(patient);
  }),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/related-persons', ({ params }) => {
    const auth = authorize(PERMISSIONS.patientRead);
    if (auth instanceof Response) return auth;
    if (!db.patients.some((p) => p.id === params.patientId)) return problem(404, 'NOT_FOUND');
    return json(
      db.relatedPersons
        .filter((r) => r.patientId === params.patientId)
        .map(({ patientId: _p, ...r }) => r),
    );
  }),

  route<{ patientId: string }>(
    'post',
    '/v1/patients/:patientId/related-persons',
    async ({ request, params }) => {
      const auth = authorize(PERMISSIONS.patientRelatedWrite);
      if (auth instanceof Response) return auth;
      if (!db.patients.some((p) => p.id === params.patientId)) return problem(404, 'NOT_FOUND');
      return withIdempotency(request, 'related_person', async () => {
        const body = (await request.json()) as Schemas['RelatedPersonInput'];
        const owner = db.patients.find((p) => p.id === params.patientId);
        if (
          body.nationalId &&
          owner?.nationalId &&
          normalizeDigits(body.nationalId) === normalizeDigits(owner.nationalId)
        ) {
          // CL-12: a relative or guarantor cannot use the patient's own national ID.
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'nationalId', code: 'same_as_patient' }],
          });
        }
        if (!body.fullName || body.fullName.trim().length < 2) {
          return problem(400, 'VALIDATION_FAILED', {
            errors: [{ field: 'fullName', code: 'too_short' }],
          });
        }
        db.counters.related += 1;
        const person = {
          nationalId: null,
          phone: null,
          linkedPatientId: null,
          ...body,
          id: `rp-${String(db.counters.related).padStart(4, '0')}`,
          rowVersion: 1,
        };
        db.relatedPersons.push({ ...person, patientId: params.patientId });
        return json(person, 201);
      });
    },
  ),

  route<{ patientId: string; personId: string }>(
    'patch',
    '/v1/patients/:patientId/related-persons/:personId',
    async ({ request, params }) => {
      const auth = authorize(PERMISSIONS.patientRelatedWrite);
      if (auth instanceof Response) return auth;
      const person = db.relatedPersons.find(
        (r) => r.id === params.personId && r.patientId === params.patientId,
      );
      if (!person) return problem(404, 'NOT_FOUND');
      const body = (await request.json()) as Schemas['RelatedPersonUpdate'];
      if (body.rowVersion !== person.rowVersion) return problem(409, 'VERSION_CONFLICT');
      const owner = db.patients.find((p) => p.id === params.patientId);
      if (
        body.nationalId &&
        owner?.nationalId &&
        normalizeDigits(body.nationalId) === normalizeDigits(owner.nationalId)
      ) {
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'nationalId', code: 'same_as_patient' }],
        });
      }
      Object.assign(person, body, { rowVersion: person.rowVersion + 1 });
      const { patientId: _p, ...rest } = person;
      return json(rest);
    },
  ),

  route<{ patientId: string; personId: string }>(
    'delete',
    '/v1/patients/:patientId/related-persons/:personId',
    ({ params }) => {
      const auth = authorize(PERMISSIONS.patientRelatedWrite);
      if (auth instanceof Response) return auth;
      const index = db.relatedPersons.findIndex(
        (r) => r.id === params.personId && r.patientId === params.patientId,
      );
      if (index === -1) return problem(404, 'NOT_FOUND');
      db.relatedPersons.splice(index, 1);
      return noContent();
    },
  ),

  route<{ patientId: string }>('get', '/v1/patients/:patientId/visits', ({ params }) => {
    const auth = authorize(PERMISSIONS.patientRead);
    if (auth instanceof Response) return auth;
    if (!db.patients.some((p) => p.id === params.patientId)) return problem(404, 'NOT_FOUND');
    return json(
      db.visits
        .filter((v) => v.patientId === params.patientId)
        .sort((a, b) => b.openedAt.localeCompare(a.openedAt)),
    );
  }),
];
