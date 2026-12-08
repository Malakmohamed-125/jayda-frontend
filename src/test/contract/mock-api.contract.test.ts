import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { apiClient } from '@/lib/api/api-client';
import { newIdempotencyKey } from '@/lib/api/idempotency';
import { authActions } from '@/lib/auth/auth-store';
import { db } from '@/mocks/db';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { loadContract } from './openapi-validator';
import { recordExchanges } from './recorder';

const contract = loadContract();
const exercised = new Set<string>();

async function validate(recorder: ReturnType<typeof recordExchanges>): Promise<string[]> {
  const exchanges = await recorder.all();
  exchanges.forEach((e) => {
    const id = contract.operationIdFor(e.method, e.pathname);
    if (id) exercised.add(id);
  });
  return exchanges.flatMap((e) => contract.validateExchange(e));
}
const header = () => ({ 'Idempotency-Key': newIdempotencyKey() });

/**
 * Drives every provisional endpoint through the SAME typed client the UI uses and validates each
 * MSW request/response against the provisional OpenAPI contract (CHK 21). Real backend
 * conformance is deferred to Phase 2.
 */
describe('mock REST API conforms to the provisional OpenAPI contract', () => {
  let recorder: ReturnType<typeof recordExchanges>;
  beforeEach(() => {
    recorder = recordExchanges();
  });
  afterEach(() => {
    recorder.stop();
  });

  it('auth and patient endpoints (success and error statuses)', async () => {
    await apiClient.GET('/v1/auth/session'); // 401
    await apiClient.POST('/v1/auth/session', { body: { username: 'nobody' } }); // 401
    await authActions.signIn('reception1'); // 200
    await apiClient.GET('/v1/auth/session');
    await apiClient.GET('/v1/patients', { params: { query: { q: 'مريم', limit: 5 } } });
    await apiClient.GET('/v1/patients', { params: { query: { q: 'x' } } }); // 400
    const existing = db.patients[0]!;
    await apiClient.POST('/v1/patients/duplicate-check', {
      body: {
        nationalId: existing.nationalId ?? null,
        fullNameAr: existing.fullNameAr,
        phone: existing.phone,
      },
    });
    const created = await apiClient.POST('/v1/patients', {
      params: { header: header() },
      body: {
        fullNameAr: 'سلمى عادل حسن',
        birthDate: '1995-04-12',
        sex: 'female',
        nationality: 'EG',
        phone: '01011112222',
        nationalId: '29504120102248',
        verificationStatus: 'verified',
        identifiers: [{ system: 'PAPER_FILE', value: 'PF-77' }],
      },
    });
    expect(created.response.status).toBe(201);
    await apiClient.POST('/v1/patients', {
      params: { header: header() },
      body: {
        fullNameAr: 'نسخة',
        birthDate: '1995-04-12',
        sex: 'female',
        nationality: 'EG',
        phone: '01011112223',
        nationalId: '29504120102248',
        verificationStatus: 'verified',
      },
    }); // 409 duplicate
    await apiClient.POST('/v1/patients', {
      params: { header: header() },
      body: {
        fullNameAr: 'خطأ',
        birthDate: '1995-04-12',
        sex: 'male',
        nationality: 'EG',
        phone: '010',
        nationalId: '29504120102248',
        verificationStatus: 'verified',
      },
    }); // 400 mismatch
    const patientId = created.data!.id;
    const got = await apiClient.GET('/v1/patients/{patientId}', {
      params: { path: { patientId } },
    });
    await apiClient.GET('/v1/patients/{patientId}', { params: { path: { patientId: 'missing' } } }); // 404
    const {
      id: _id,
      mrn: _mrn,
      status: _s,
      createdAt: _c,
      updatedAt: _u,
      mergedIntoId: _m,
      ...fields
    } = got.data!;
    await apiClient.PATCH('/v1/patients/{patientId}', {
      params: { path: { patientId } },
      body: { ...fields, occupation: 'معلمة', rowVersion: got.data!.rowVersion },
    });
    await apiClient.PATCH('/v1/patients/{patientId}', {
      params: { path: { patientId } },
      body: { ...fields, rowVersion: 1 },
    }); // 409 version
    const rp = await apiClient.POST('/v1/patients/{patientId}/related-persons', {
      params: { path: { patientId }, header: header() },
      body: {
        relation: 'spouse',
        fullName: 'عادل حسن',
        isGuarantor: true,
        isConsentSignatory: false,
      },
    });
    await apiClient.GET('/v1/patients/{patientId}/related-persons', {
      params: { path: { patientId } },
    });
    await apiClient.PATCH('/v1/patients/{patientId}/related-persons/{personId}', {
      params: { path: { patientId, personId: rp.data!.id } },
      body: {
        relation: 'spouse',
        fullName: 'عادل حسن علي',
        isGuarantor: true,
        isConsentSignatory: true,
        rowVersion: 1,
      },
    });
    await apiClient.DELETE('/v1/patients/{patientId}/related-persons/{personId}', {
      params: { path: { patientId, personId: rp.data!.id } },
    });
    await apiClient.GET('/v1/patients/{patientId}/visits', { params: { path: { patientId } } });
    await apiClient.GET('/v1/patients/{patientId}/appointments', {
      params: { path: { patientId } },
    });

    await authActions.signIn('nurse1');
    await apiClient.POST('/v1/patients', {
      params: { header: header() },
      body: {
        fullNameAr: 'ممنوع',
        birthDate: '1990-01-01',
        sex: 'female',
        nationality: 'EG',
        phone: '01099999999',
        verificationStatus: 'verified',
      },
    }); // 403

    const errors = await validate(recorder);
    expect(errors).toEqual([]);
  });

  it('outpatient endpoints (booking, conflicts, check-in, queue, doctor day, operations)', async () => {
    await authActions.signIn('reception1');
    await apiClient.GET('/v1/outpatient/specialties');
    await apiClient.GET('/v1/outpatient/clinics', {
      params: { query: { specialtyId: 'spec-gyn' } },
    });
    await apiClient.GET('/v1/outpatient/doctors', { params: { query: { clinicId: 'cl-gyn' } } });
    await apiClient.GET('/v1/outpatient/appointment-types');
    const slots = await apiClient.GET('/v1/outpatient/slots', {
      params: {
        query: { clinicId: 'cl-gyn', doctorId: 'doc-1', from: '2026-12-07', to: '2026-12-08' },
      },
    });
    await apiClient.GET('/v1/outpatient/slots', {
      params: { query: { clinicId: 'cl-gyn', from: '2026-12-07', to: '2026-12-30' } },
    }); // 400
    const open = slots.data!.filter((s) => s.status === 'open');
    const today = open.filter((s) => s.startsAt.startsWith('2026-12-07'));
    const tomorrow = open.filter((s) => s.startsAt.startsWith('2026-12-08'));
    const opKey = newIdempotencyKey();
    const booked = await apiClient.POST('/v1/outpatient/appointments', {
      params: { header: { 'Idempotency-Key': opKey } },
      body: {
        patientId: 'pat-0001',
        slotId: today[0]!.id,
        typeId: 'type-new',
        source: 'reception',
      },
    });
    expect(booked.response.status).toBe(201);
    await apiClient.GET('/v1/operations/{idempotencyKey}', {
      params: { path: { idempotencyKey: opKey } },
    });
    await apiClient.GET('/v1/operations/{idempotencyKey}', {
      params: { path: { idempotencyKey: newIdempotencyKey() } },
    }); // 404
    await apiClient.POST('/v1/outpatient/appointments', {
      params: { header: header() },
      body: {
        patientId: 'pat-0003',
        slotId: today[0]!.id,
        typeId: 'type-new',
        source: 'reception',
      },
    }); // 409 slot
    await apiClient.POST('/v1/outpatient/appointments', {
      params: { header: header() },
      body: {
        patientId: 'pat-0058',
        slotId: today[1]!.id,
        typeId: 'type-new',
        source: 'reception',
      },
    }); // 422 deceased
    await apiClient.GET('/v1/outpatient/appointments', {
      params: { query: { date: '2026-12-07', clinicId: 'cl-gyn' } },
    });
    const apt = booked.data!;
    await apiClient.GET('/v1/outpatient/appointments/{appointmentId}', {
      params: { path: { appointmentId: apt.id } },
    });
    const checkedIn = await apiClient.POST('/v1/outpatient/appointments/{appointmentId}/check-in', {
      params: { path: { appointmentId: apt.id }, header: header() },
      body: { rowVersion: apt.rowVersion, identityVerified: true },
    });
    const later = await apiClient.POST('/v1/outpatient/appointments', {
      params: { header: header() },
      body: { patientId: 'pat-0003', slotId: tomorrow[0]!.id, typeId: 'type-fu', source: 'phone' },
    });
    const moved = await apiClient.POST('/v1/outpatient/appointments/{appointmentId}/reschedule', {
      params: { path: { appointmentId: later.data!.id }, header: header() },
      body: { newSlotId: tomorrow[1]!.id, rowVersion: later.data!.rowVersion },
    });
    await apiClient.POST('/v1/outpatient/appointments/{appointmentId}/cancel', {
      params: { path: { appointmentId: moved.data!.id }, header: header() },
      body: {
        reasonCode: 'patient_request',
        reason: 'طلب المريضة',
        rowVersion: moved.data!.rowVersion,
      },
    });
    await apiClient.POST('/v1/outpatient/appointments/{appointmentId}/no-show', {
      params: { path: { appointmentId: moved.data!.id }, header: header() },
      body: { rowVersion: 99 },
    }); // 409
    const walkIn = await apiClient.POST('/v1/outpatient/queue/walk-ins', {
      params: { header: header() },
      body: {
        patientId: 'pat-0005',
        clinicId: 'cl-gyn',
        doctorId: 'doc-1',
        identityVerified: true,
      },
    });
    expect(walkIn.response.status).toBe(201);
    await apiClient.GET('/v1/outpatient/queue', { params: { query: { date: '2026-12-07' } } });
    const entry = checkedIn.data!.queueEntry;
    await apiClient.POST('/v1/outpatient/queue/{queueEntryId}/transitions', {
      params: { path: { queueEntryId: entry.id }, header: header() },
      body: { to: 'called', rowVersion: entry.rowVersion },
    });
    await apiClient.POST('/v1/outpatient/queue/{queueEntryId}/transitions', {
      params: { path: { queueEntryId: entry.id }, header: header() },
      body: { to: 'done', rowVersion: entry.rowVersion + 1 },
    }); // 409 invalid transition
    await authActions.signIn('doctor1');
    await apiClient.GET('/v1/outpatient/doctors/me/day', {
      params: { query: { date: '2026-12-07' } },
    });
    scenarios.failNext({ kind: 'server' });
    await apiClient.GET('/v1/outpatient/specialties'); // 500 problem
    await apiClient.DELETE('/v1/auth/session');

    const errors = await validate(recorder);
    expect(errors).toEqual([]);
  });

  it('every contract operation is exercised by the suites above (coverage of the mock inventory)', () => {
    const missing = contract.operations().filter((id) => !exercised.has(id));
    expect(missing).toEqual([]);
  });
});
