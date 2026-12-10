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
        fullNameEn: 'Salma Adel Hassan',
        email: 'salma@example.test',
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
        fullNameEn: 'Salma Adel Hassan',
        email: 'salma@example.test',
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
        fullNameEn: 'Salma Adel Hassan',
        email: 'salma@example.test',
        verificationStatus: 'verified',
      },
    }); // 400 mismatch
    await apiClient.POST('/v1/patients', {
      params: { header: header() },
      body: {
        fullNameAr: 'Salma Adel',
        fullNameEn: 'سلمى',
        birthDate: '1995-04-12',
        sex: 'female',
        nationality: 'EG',
        phone: '01011112224',
        verificationStatus: 'verified',
      },
    }); // 400 arabic_only, latin_only, required national ID and e-mail (CL-03, CL-04, CL-09)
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

  it('clinical-service endpoints (success, warning and error statuses)', async () => {
    const h = header;
    await authActions.signIn('doctor1');
    await apiClient.GET('/v1/clinical/reference');
    await apiClient.GET('/v1/clinical/icd10', { params: { query: { q: 'O8' } } });
    await apiClient.GET('/v1/clinical/icd10', { params: { query: { q: 'O' } } }); // 400
    await apiClient.GET('/v1/clinical/encounters', {
      params: { query: { status: 'open', type: 'inpatient' } },
    });
    const ward = db.clinical.encounters.find((e) => e.encounterType === 'inpatient')!;
    const encounterId = ward.id;
    const patientId = ward.patientId;
    await apiClient.GET('/v1/clinical/encounters/{encounterId}', {
      params: { path: { encounterId } },
    });
    await apiClient.GET('/v1/clinical/encounters/{encounterId}', {
      params: { path: { encounterId: 'nope' } },
    }); // 404
    // In-patient stays are not completed from the consultation endpoint (409).
    await apiClient.POST('/v1/clinical/encounters/{encounterId}/complete', {
      params: { path: { encounterId }, header: h() },
      body: { rowVersion: ward.rowVersion },
    });
    await apiClient.POST('/v1/clinical/encounters', {
      params: { header: h() },
      body: { queueEntryId: 'missing' },
    }); // 404
    const note = await apiClient.POST('/v1/clinical/encounters/{encounterId}/notes', {
      params: { path: { encounterId }, header: h() },
      body: { noteType: 'doctor', body: 'Synthetic progress note' },
    });
    await apiClient.POST('/v1/clinical/encounters/{encounterId}/notes', {
      params: { path: { encounterId }, header: h() },
      body: { noteType: 'doctor', body: '' },
    }); // 400
    await apiClient.GET('/v1/clinical/encounters/{encounterId}/notes', {
      params: { path: { encounterId } },
    });
    const amended = await apiClient.POST('/v1/clinical/notes/{noteId}/amend', {
      params: { path: { noteId: note.data!.id }, header: h() },
      body: { body: 'Corrected note', reason: 'typo' },
    });
    await apiClient.POST('/v1/clinical/notes/{noteId}/entered-in-error', {
      params: { path: { noteId: amended.data!.id }, header: h() },
      body: { reason: 'wrong patient' },
    });
    await apiClient.GET('/v1/patients/{patientId}/clinical-summary', {
      params: { path: { patientId } },
    });
    const conditions = {
      hypertension: false,
      diabetes: true,
      heartDisease: false,
      liverDisease: false,
      chestDisease: false,
      kidneyDisease: false,
      contactLenses: false,
      pacemaker: false,
      anemia: false,
      bleedingTendency: false,
      thrombosis: false,
      allergy: true,
      dentures: false,
      hearingAid: false,
      anesthesiaProblem: false,
    };
    await apiClient.POST('/v1/patients/{patientId}/history', {
      params: { path: { patientId }, header: h() },
      body: { conditions, answeredBy: 'patient', answeredByName: 'Synthetic', encounterId },
    });
    await apiClient.GET('/v1/patients/{patientId}/history', { params: { path: { patientId } } });
    const allergy = await apiClient.POST('/v1/patients/{patientId}/allergies', {
      params: { path: { patientId }, header: h() },
      body: { substance: 'Latex', severity: 'moderate', reaction: null },
    });
    await apiClient.GET('/v1/patients/{patientId}/allergies', { params: { path: { patientId } } });
    await apiClient.POST('/v1/clinical/allergies/{allergyId}/status', {
      params: { path: { allergyId: allergy.data!.id }, header: h() },
      body: { status: 'inactive', rowVersion: 1 },
    });
    const prob = await apiClient.POST('/v1/patients/{patientId}/problems', {
      params: { path: { patientId }, header: h() },
      body: { icd10Code: 'O13', description: 'Gestational hypertension' },
    });
    await apiClient.GET('/v1/patients/{patientId}/problems', { params: { path: { patientId } } });
    await apiClient.POST('/v1/clinical/problems/{problemId}/status', {
      params: { path: { problemId: prob.data!.id }, header: h() },
      body: { status: 'resolved', rowVersion: 99 },
    }); // 409
    const order = await apiClient.POST('/v1/clinical/encounters/{encounterId}/orders', {
      params: { path: { encounterId }, header: h() },
      body: { testCode: 'K', priority: 'urgent', clinicalNote: null },
    });
    await apiClient.GET('/v1/clinical/encounters/{encounterId}/orders', {
      params: { path: { encounterId } },
    });
    await apiClient.POST('/v1/clinical/orders/{orderId}/cancel', {
      params: { path: { orderId: order.data!.id }, header: h() },
      body: { rowVersion: 1, reason: 'duplicate' },
    });
    const meds = await apiClient.POST('/v1/clinical/encounters/{encounterId}/medication-orders', {
      params: { path: { encounterId }, header: h() },
      body: {
        itemCode: 'AMOXCLAV-1G',
        dose: 1,
        route: 'PO',
        frequencyCode: 'BID',
        prn: false,
        startsAt: '2026-12-07T06:00:00Z',
      },
    }); // 409 ALLERGY_WARNING (seeded penicillin allergy)
    expect(meds.response.status).toBe(409);
    const stat = await apiClient.POST('/v1/clinical/encounters/{encounterId}/medication-orders', {
      params: { path: { encounterId }, header: h() },
      body: {
        itemCode: 'ONDAN-4',
        dose: 4,
        route: 'IV',
        frequencyCode: 'PRN',
        prn: true,
        prnIndication: 'nausea',
        startsAt: '2026-12-07T06:00:00Z',
      },
    });
    await apiClient.POST('/v1/clinical/medication-orders/{orderId}/stop', {
      params: { path: { orderId: stat.data!.id }, header: h() },
      body: { rowVersion: 1, reason: 'no longer needed' },
    });
    await apiClient.POST('/v1/clinical/surgical-cases', {
      params: { header: h() },
      body: {
        patientId,
        procedureText: 'Diagnostic laparoscopy',
        orRoom: 3,
        plannedStart: '2026-12-07T12:00:00Z',
        team: [{ staffId: 'u-doc-1', role: 'surgeon' }],
      },
    });
    const caseId = db.clinical.cases[0]!.id;
    await apiClient.GET('/v1/clinical/surgical-cases', {
      params: { query: { date: '2026-12-07' } },
    });
    await apiClient.GET('/v1/clinical/surgical-cases/{caseId}', { params: { path: { caseId } } });
    await apiClient.POST('/v1/clinical/surgical-cases/{caseId}/status', {
      params: { path: { caseId }, header: h() },
      body: { to: 'done', rowVersion: 1 },
    }); // 409: still planned
    await apiClient.GET('/v1/patients/{patientId}/pregnancies', {
      params: { path: { patientId } },
    });
    const preg = await apiClient.POST('/v1/patients/{patientId}/pregnancies', {
      params: { path: { patientId }, header: h() },
      body: { lmp: '2026-03-10', edd: null, gravida: 1, para: 0, previousCsCount: 0 },
    });
    await apiClient.POST('/v1/clinical/pregnancies/{episodeId}/deliveries', {
      params: { path: { episodeId: preg.data!.id }, header: h() },
      body: {
        deliveredAt: '2026-12-07T06:30:00Z',
        mode: 'svd',
        gestationalWeeks: 38,
        presentation: 'cephalic',
        laborOnset: 'spontaneous',
        fetusCount: 1,
        caseId: null,
        newborns: [
          {
            bornAt: '2026-12-07T06:30:00Z',
            sex: 'male',
            weightG: 3300,
            apgar1: 8,
            apgar5: 9,
            apgar10: null,
            resuscitation: { tactile: false, ambu: false, intubation: false },
            pediatricianStaffId: 'st-ped-1',
          },
        ],
      },
    });
    await apiClient.GET('/v1/clinical/form-templates');
    const form = await apiClient.POST('/v1/clinical/forms', {
      params: { header: h() },
      body: {
        templateCode: 'admission_rules',
        templateVersion: 1,
        patientId,
        encounterId,
        payload: { rulesRead: true },
      },
    });
    const draft = await apiClient.POST('/v1/clinical/forms/{formId}/draft', {
      params: { path: { formId: form.data!.id }, header: h() },
      body: { payload: { rulesRead: true }, rowVersion: 1 },
    });
    await apiClient.POST('/v1/clinical/forms/{formId}/signatures', {
      params: { path: { formId: form.data!.id }, header: h() },
      body: {
        signerRole: 'patient',
        signerName: 'Synthetic patient',
        signatureImage: 'data:image/png;base64,AAAA',
        payloadHash: draft.data!.payloadHash,
        rowVersion: draft.data!.rowVersion,
      },
    }); // 422 FORM_INCOMPLETE (consentToTreatment missing)
    const notSigned = await apiClient.GET('/v1/clinical/forms/{formId}/document', {
      params: { path: { formId: form.data!.id } },
    }); // 409: no archived PDF before the form is signed
    expect(notSigned.response.status).toBe(409);
    await apiClient.GET('/v1/clinical/forms', { params: { query: { patientId } } });
    await apiClient.GET('/v1/clinical/forms/{formId}', {
      params: { path: { formId: form.data!.id } },
    });
    await apiClient.GET('/v1/clinical/encounters/{encounterId}/discharge', {
      params: { path: { encounterId } },
    });
    const summary = await apiClient.POST(
      '/v1/clinical/encounters/{encounterId}/discharge/summary',
      {
        params: { path: { encounterId }, header: h() },
        body: {
          diagnosis: 'Post caesarean, stable',
          dischargeCondition: 'improved',
          consultantInformed: true,
        },
      },
    );
    await apiClient.POST('/v1/clinical/encounters/{encounterId}/discharge/summary/sign', {
      params: { path: { encounterId }, header: h() },
      body: { rowVersion: summary.data!.summary!.rowVersion },
    });
    await apiClient.POST('/v1/clinical/encounters/{encounterId}/discharge/clearance/{itemCode}', {
      params: { path: { encounterId, itemCode: 'meds_reviewed' }, header: h() },
    });
    await apiClient.POST('/v1/clinical/encounters/{encounterId}/discharge/complete', {
      params: { path: { encounterId }, header: h() },
    }); // 422 DISCHARGE_INCOMPLETE

    // Nurse: vitals, nursing note, medication chart, item usage.
    await authActions.signIn('nurse1');
    await apiClient.POST('/v1/clinical/encounters/{encounterId}/vitals', {
      params: { path: { encounterId }, header: h() },
      body: { takenAt: '2026-12-07T06:50:00Z', context: 'ward', pulse: 120, bpSys: 130, bpDia: 85 },
    });
    await apiClient.POST('/v1/clinical/encounters/{encounterId}/vitals', {
      params: { path: { encounterId }, header: h() },
      body: { takenAt: '2026-12-07T06:50:00Z', context: 'ward' },
    }); // 400
    await apiClient.GET('/v1/patients/{patientId}/vitals', {
      params: { path: { patientId }, query: { encounterId } },
    });
    const chart = await apiClient.GET('/v1/clinical/encounters/{encounterId}/medication-chart', {
      params: { path: { encounterId }, query: { date: '2026-12-07' } },
    });
    const due = chart.data!.administrations.find((a) => a.status === 'due')!;
    await apiClient.POST('/v1/clinical/administrations/{administrationId}/record', {
      params: { path: { administrationId: due.id }, header: h() },
      body: {
        status: 'held',
        reason: 'patient asleep',
        rowVersion: due.rowVersion,
        barcodeConfirmed: false,
      },
    });
    const prnOrder = chart.data!.orders.find((o) => o.prn && o.status === 'active')!;
    await apiClient.POST('/v1/clinical/medication-orders/{orderId}/prn-doses', {
      params: { path: { orderId: prnOrder.id }, header: h() },
      body: { reason: 'pain 7/10', barcodeConfirmed: true, batchRef: null },
    });
    const used = await apiClient.POST('/v1/clinical/usage', {
      params: { header: h() },
      body: {
        patientId,
        encounterId,
        context: 'ward',
        kitCode: null,
        entries: [{ itemCode: 'CANN-18', qty: 1, sizeSpec: '20G' }],
      },
    });
    await apiClient.GET('/v1/clinical/usage', { params: { query: { encounterId } } });
    await apiClient.POST('/v1/clinical/usage/{usageId}/reverse', {
      params: { path: { usageId: used.data!.items[0]!.id }, header: h() },
      body: { reason: 'recorded twice' },
    });

    // OR nurse flow on the planned case: count, closure warning, PACU.
    const planned = db.clinical.cases.find((c) => c.status === 'planned')!;
    const at = (t: string) => `2026-12-07T${t}:00.000Z`;
    let version = planned.rowVersion;
    const milestone = async (
      m: 'inOr' | 'anesthesiaStart' | 'incision' | 'closure' | 'outOr',
      t: string,
      overrideReason: string | null = null,
    ) => {
      const r = await apiClient.POST('/v1/clinical/surgical-cases/{caseId}/milestones', {
        params: { path: { caseId: planned.id }, header: h() },
        body: { milestone: m, at: at(t), rowVersion: version, overrideReason },
      });
      if (r.data) version = r.data.rowVersion;
      return r;
    };
    await milestone('inOr', '05:00');
    await milestone('incision', '05:10');
    const sheet = await apiClient.POST('/v1/clinical/surgical-cases/{caseId}/counts/lines', {
      params: { path: { caseId: planned.id }, header: h() },
      body: { itemType: 'Gauze', initialCount: 10 },
    });
    await apiClient.POST('/v1/clinical/surgical-cases/{caseId}/counts/lines/{lineId}', {
      params: { path: { caseId: planned.id, lineId: sheet.data!.lines[0]!.id }, header: h() },
      body: { rowVersion: 1, addedCount: 0, closingCount: 9, finalCount: 9 },
    });
    await apiClient.POST('/v1/clinical/surgical-cases/{caseId}/counts/sign-off', {
      params: { path: { caseId: planned.id }, header: h() },
      body: { verifiedByStaffId: 'st-nur-2', overrideReason: null },
    }); // 409 COUNT_NOT_RECONCILED
    await apiClient.GET('/v1/clinical/surgical-cases/{caseId}/counts', {
      params: { path: { caseId: planned.id } },
    });
    expect((await milestone('closure', '05:40')).response.status).toBe(409);
    await milestone('closure', '05:40', 'x-ray confirmed no retained gauze');
    await milestone('outOr', '05:50');
    await apiClient.POST('/v1/clinical/surgical-cases/{caseId}/pacu', {
      params: { path: { caseId: planned.id }, header: h() },
      body: {
        assessedAt: at('06:00'),
        activity: 2,
        respiration: 2,
        circulation: 2,
        consciousness: 1,
        oxygenSaturation: 2,
        pulse: 80,
      },
    });
    await apiClient.GET('/v1/clinical/surgical-cases/{caseId}/pacu', {
      params: { path: { caseId: planned.id } },
    });
    await apiClient.POST('/v1/clinical/surgical-cases/{caseId}/milestones', {
      params: { path: { caseId: planned.id }, header: h() },
      body: { milestone: 'closure', at: at('06:10'), rowVersion: 1 },
    }); // 409 version conflict
    await apiClient.POST('/v1/clinical/medication-orders/{orderId}/stop', {
      params: { path: { orderId: prnOrder.id }, header: h() },
      body: { rowVersion: prnOrder.rowVersion, reason: 'nurse cannot stop' },
    }); // 403

    // Lab technician enters a critical result; the doctor acknowledges it.
    await authActions.signIn('lab1');
    await apiClient.GET('/v1/clinical/orders', { params: { query: { status: 'requested' } } });
    const pending = db.clinical.orders.find((o) => o.status === 'requested')!;
    await apiClient.POST('/v1/clinical/orders/{orderId}/result', {
      params: { path: { orderId: pending.id }, header: h() },
      body: { rowVersion: pending.rowVersion, value: 520, markCritical: false },
    });
    await authActions.signIn('doctor1');
    await apiClient.GET('/v1/clinical/orders', {
      params: { query: { criticalUnacknowledged: true } },
    });
    await apiClient.POST('/v1/clinical/orders/{orderId}/acknowledge', {
      params: { path: { orderId: pending.id }, header: h() },
      body: { rowVersion: pending.rowVersion },
    });

    const errors = await validate(recorder);
    expect(errors).toEqual([]);
  });

  it('admissions, beds, couples, merge, newborn registration and integration events', async () => {
    const h = header;
    await authActions.signIn('admission1');
    const ref = await apiClient.GET('/v1/admissions/reference');
    await apiClient.GET('/v1/outpatient/payers');
    await apiClient.GET('/v1/patients/{patientId}/episodes', {
      params: { path: { patientId: 'pat-missing' } },
    }); // 404
    await apiClient.GET('/v1/beds');
    await apiClient.GET('/v1/admissions', { params: { query: { status: 'admitted' } } });
    const patient = db.patients.find(
      (p) =>
        p.status === 'active' &&
        p.sex === 'male' &&
        p.birthDate < '2000-01-01' &&
        !db.atd.admissions.some((a) => a.patientId === p.id),
    )!;
    const vacant = db.atd.beds.filter((b) => b.status === 'vacant' && b.roomType !== 'nursery');
    const body = {
      patientId: patient.id,
      admissionType: 'inpatient' as const,
      attendingDoctorId: ref.data!.doctors[0]!.id,
      reason: 'Observation after fall',
      expectedDischargeDate: '2026-12-09',
      contractClientId: ref.data!.defaultContractClientId,
      priceTierId: ref.data!.defaultPriceTierId,
      episode: null,
      bedId: vacant[0]!.id,
      companions: [
        { fullNameAr: 'أحمد سمير', nationalId: null, phone: '01012345678', relationship: 'ابن' },
      ],
      guardianOverrideReason: null,
    };
    await apiClient.POST('/v1/admissions', {
      params: { header: h() },
      body: { ...body, reason: '' },
    }); // 400
    const admitted = await apiClient.POST('/v1/admissions', { params: { header: h() }, body });
    expect(admitted.response.status).toBe(201);
    const admission = admitted.data!;
    expect(admission.encounterId).not.toBeNull();
    await apiClient.POST('/v1/admissions', { params: { header: h() }, body }); // 409 active admission
    const admissionId = admission.id;
    await apiClient.GET('/v1/admissions/{admissionId}', { params: { path: { admissionId } } });
    await apiClient.GET('/v1/patients/{patientId}/admissions', {
      params: { path: { patientId: patient.id } },
    });
    const moved = await apiClient.POST('/v1/admissions/{admissionId}/transfer', {
      params: { path: { admissionId }, header: h() },
      body: {
        toBedId: vacant[1]!.id,
        reason: 'Needs a quieter room',
        rowVersion: admission.rowVersion,
      },
    });
    expect(moved.data!.bedAssignments).toHaveLength(2);
    await apiClient.POST('/v1/admissions/{admissionId}/transfer', {
      params: { path: { admissionId }, header: h() },
      body: { toBedId: vacant[1]!.id, reason: 'again', rowVersion: moved.data!.rowVersion },
    }); // 409 bed not available
    const withCompanion = await apiClient.POST('/v1/admissions/{admissionId}/companions', {
      params: { path: { admissionId }, header: h() },
      body: {
        fullNameAr: 'منى سمير',
        nationalId: null,
        phone: '01112345678',
        relationship: 'ابنة',
      },
    });
    const companion = withCompanion.data!.companions[0]!;
    const ended = await apiClient.POST(
      '/v1/admissions/{admissionId}/companions/{companionId}/end',
      {
        params: { path: { admissionId, companionId: companion.id }, header: h() },
        body: { rowVersion: withCompanion.data!.rowVersion },
      },
    );
    const packet = await apiClient.POST('/v1/admissions/{admissionId}/packet', {
      params: { path: { admissionId }, header: h() },
      body: { rowVersion: ended.data!.rowVersion },
    });
    await apiClient.POST('/v1/admissions/{admissionId}/exit', {
      params: { path: { admissionId }, header: h() },
      body: { dischargeType: 'routine', reason: null, rowVersion: packet.data!.rowVersion },
    }); // 422 clearance required
    const cleaning = db.atd.beds.find((b) => b.status === 'cleaning')!;
    await apiClient.POST('/v1/beds/{bedId}/status', {
      params: { path: { bedId: cleaning.id }, header: h() },
      body: { status: 'vacant', reason: null, rowVersion: cleaning.rowVersion },
    });
    await apiClient.POST('/v1/beds/{bedId}/status', {
      params: { path: { bedId: cleaning.id }, header: h() },
      body: { status: 'cleaning', reason: null, rowVersion: cleaning.rowVersion },
    }); // 409 invalid transition

    await authActions.signIn('billing1');
    const cleared = await apiClient.POST('/v1/admissions/{admissionId}/financial-clearance', {
      params: { path: { admissionId }, header: h() },
      body: { rowVersion: packet.data!.rowVersion },
    });
    await authActions.signIn('admission1');
    const ama = {
      dischargeType: 'against_medical_advice' as const,
      reason: 'Family insisted on leaving',
      rowVersion: cleared.data!.rowVersion,
    };
    const noCondition = await apiClient.POST('/v1/admissions/{admissionId}/exit', {
      params: { path: { admissionId }, header: h() },
      body: ama,
    }); // 400: condition at discharge is required when leaving against advice
    expect(noCondition.response.status).toBe(400);
    const left = await apiClient.POST('/v1/admissions/{admissionId}/exit', {
      params: { path: { admissionId }, header: h() },
      body: { ...ama, conditionAtDischarge: 'stable' },
    });
    expect(left.data!.status).toBe('discharged');
    expect(left.data!.dischargeCondition).toBe('stable');
    expect(left.data!.dischargedAt).not.toBeNull();
    expect(left.data!.bedAssignments.every((a) => a.endedAt !== null)).toBe(true);

    // Couples.
    const wife = db.patients.find(
      (p) =>
        p.status === 'active' &&
        p.sex === 'female' &&
        !db.atd.admissions.some((a) => a.patientId === p.id),
    )!;
    const husband = db.patients.find(
      (p) => p.status === 'active' && p.sex === 'male' && p.id !== patient.id,
    )!;
    const couple = await apiClient.POST('/v1/couples', {
      params: { header: h() },
      body: { wifePatientId: wife.id, husbandPatientId: husband.id },
    });
    expect(couple.response.status).toBe(201);
    await apiClient.POST('/v1/couples', {
      params: { header: h() },
      body: { wifePatientId: wife.id, husbandPatientId: husband.id },
    }); // 409 couple conflict
    await apiClient.GET('/v1/patients/{patientId}/couples', {
      params: { path: { patientId: wife.id } },
    });
    await apiClient.POST('/v1/couples/{coupleId}/end', {
      params: { path: { coupleId: couple.data!.id }, header: h() },
      body: { reason: 'Linked by mistake', rowVersion: couple.data!.rowVersion },
    });

    // Newborn registration from the seeded delivery.
    await authActions.signIn('nurse1');
    const delivery = db.clinical.deliveries[0]!;
    const baby = delivery.newborns[0]!;
    const registered = await apiClient.POST('/v1/patients/newborn-registrations', {
      params: { header: h() },
      body: { deliveryId: delivery.id, newbornId: baby.id },
    });
    expect(registered.response.status).toBe(201);
    await apiClient.POST('/v1/patients/newborn-registrations', {
      params: { header: h() },
      body: { deliveryId: delivery.id, newbornId: baby.id },
    }); // 409 already registered

    // Merge (administrator).
    await authActions.signIn('admin1');
    const [survivor, duplicate] = db.patients.filter(
      (p) =>
        p.status === 'active' &&
        !db.atd.admissions.some((a) => a.patientId === p.id && a.status !== 'discharged'),
    );
    await apiClient.POST('/v1/patients/{patientId}/merge', {
      params: { path: { patientId: survivor!.id }, header: h() },
      body: {
        duplicatePatientId: duplicate!.id,
        reason: 'Same person registered twice',
        confirmMrn: 'WRONG',
        rowVersion: survivor!.rowVersion,
      },
    }); // 400 mismatch
    const merged = await apiClient.POST('/v1/patients/{patientId}/merge', {
      params: { path: { patientId: survivor!.id }, header: h() },
      body: {
        duplicatePatientId: duplicate!.id,
        reason: 'Same person registered twice',
        confirmMrn: duplicate!.mrn,
        rowVersion: survivor!.rowVersion,
      },
    });
    expect(merged.data!.identifiers.some((i) => i.system === 'MERGED_MRN')).toBe(true);
    await apiClient.GET('/v1/patients/{patientId}/merges', {
      params: { path: { patientId: survivor!.id } },
    });
    const events = await apiClient.GET('/v1/integration/events');
    const types = new Set(events.data!.items.map((e) => e.type));
    [
      'PatientAdmitted',
      'PatientTransferred',
      'FinancialClearanceCompleted',
      'PatientDischarged',
      'CoupleLinked',
      'NewbornRegistered',
      'PatientsMerged',
    ].forEach((t) => {
      expect(types.has(t)).toBe(true);
    });

    const errors = await validate(recorder);
    expect(errors).toEqual([]);
  });

  it('every contract operation is exercised by the suites above (coverage of the mock inventory)', () => {
    const missing = contract.operations().filter((id) => !exercised.has(id));
    expect(missing).toEqual([]);
  });
});
