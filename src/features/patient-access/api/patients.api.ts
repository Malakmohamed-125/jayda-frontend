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

// Couples, merges, admissions and newborn registration (Module 1, PROVISIONAL J-xx).
const idem = (key: string) => ({ 'Idempotency-Key': key });

export const listPatientCouples = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/couples', { params: { path: { patientId } }, signal }),
  );
export const createCouple = (body: Schemas['CoupleInput'], key: string) =>
  unwrap(apiClient.POST('/v1/couples', { params: { header: idem(key) }, body }));
export const endCouple = (coupleId: string, body: Schemas['CoupleEndInput'], key: string) =>
  unwrap(
    apiClient.POST('/v1/couples/{coupleId}/end', {
      params: { path: { coupleId }, header: idem(key) },
      body,
    }),
  );
export const mergePatient = (patientId: string, body: Schemas['PatientMergeInput'], key: string) =>
  unwrap(
    apiClient.POST('/v1/patients/{patientId}/merge', {
      params: { path: { patientId }, header: idem(key) },
      body,
    }),
  );
export const listPatientMerges = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/merges', { params: { path: { patientId } }, signal }),
  );
export const listPatientAdmissions = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/admissions', {
      params: { path: { patientId } },
      signal,
    }),
  );
export const registerNewborn = (body: Schemas['NewbornRegistrationInput'], key: string) =>
  unwrap(
    apiClient.POST('/v1/patients/newborn-registrations', { params: { header: idem(key) }, body }),
  );

/** Active pregnancy episodes and IVF cycles a visit may be linked to (PROVISIONAL, 10 Dec). */
export const listPatientEpisodes = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/episodes', { params: { path: { patientId } }, signal }),
  );
