import { apiClient, unwrap, unwrapVoid } from '@/lib/api/api-client';
import type {
  DuplicateCandidate,
  Patient,
  PatientAppointment,
  PatientCreate,
  PatientSearchParams,
  PatientUpdate,
  RelatedPerson,
  RelatedPersonInput,
  Visit,
} from '../types/patient.types';
import type { Schemas } from '@/lib/api/schema';

/** Typed REST functions for patient-access-service (PROVISIONAL contract v0.1). No UI here. */
export function searchPatients(
  params: PatientSearchParams & { cursor?: string | undefined },
  signal?: AbortSignal,
) {
  return unwrap(apiClient.GET('/v1/patients', { params: { query: params }, signal }));
}

export function getPatient(patientId: string, signal?: AbortSignal): Promise<Patient> {
  return unwrap(
    apiClient.GET('/v1/patients/{patientId}', { params: { path: { patientId } }, signal }),
  );
}

export function registerPatient(body: PatientCreate, idempotencyKey: string): Promise<Patient> {
  return unwrap(
    apiClient.POST('/v1/patients', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body,
    }),
  );
}

export async function checkPatientDuplicates(
  body: Schemas['DuplicateCheckRequest'],
  signal?: AbortSignal,
): Promise<DuplicateCandidate[]> {
  const result = await unwrap(apiClient.POST('/v1/patients/duplicate-check', { body, signal }));
  return result.candidates;
}

export function updatePatient(patientId: string, body: PatientUpdate): Promise<Patient> {
  return unwrap(
    apiClient.PATCH('/v1/patients/{patientId}', { params: { path: { patientId } }, body }),
  );
}

export function listRelatedPersons(
  patientId: string,
  signal?: AbortSignal,
): Promise<RelatedPerson[]> {
  return unwrap(
    apiClient.GET('/v1/patients/{patientId}/related-persons', {
      params: { path: { patientId } },
      signal,
    }),
  );
}

export function addRelatedPerson(
  patientId: string,
  body: RelatedPersonInput,
  idempotencyKey: string,
) {
  return unwrap(
    apiClient.POST('/v1/patients/{patientId}/related-persons', {
      params: { path: { patientId }, header: { 'Idempotency-Key': idempotencyKey } },
      body,
    }),
  );
}

export function updateRelatedPerson(
  patientId: string,
  personId: string,
  body: Schemas['RelatedPersonUpdate'],
) {
  return unwrap(
    apiClient.PATCH('/v1/patients/{patientId}/related-persons/{personId}', {
      params: { path: { patientId, personId } },
      body,
    }),
  );
}

export function removeRelatedPerson(patientId: string, personId: string): Promise<void> {
  return unwrapVoid(
    apiClient.DELETE('/v1/patients/{patientId}/related-persons/{personId}', {
      params: { path: { patientId, personId } },
    }),
  );
}

export function listPatientVisits(patientId: string, signal?: AbortSignal): Promise<Visit[]> {
  return unwrap(
    apiClient.GET('/v1/patients/{patientId}/visits', { params: { path: { patientId } }, signal }),
  );
}

export function listPatientAppointments(
  patientId: string,
  signal?: AbortSignal,
): Promise<PatientAppointment[]> {
  return unwrap(
    apiClient.GET('/v1/patients/{patientId}/appointments', {
      params: { path: { patientId } },
      signal,
    }),
  );
}
