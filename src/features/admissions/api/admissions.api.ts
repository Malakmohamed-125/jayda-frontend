import { apiClient, unwrap } from '@/lib/api/api-client';
import type { Schemas } from '@/lib/api/schema';

/** Typed REST functions for admissions and beds (Module 1, PROVISIONAL contract). No UI here. */
type S = Schemas;
const idem = (key: string) => ({ 'Idempotency-Key': key });

export const getAdmissionReference = (signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/admissions/reference', { signal }));
export const listAdmissions = (
  query: { status?: S['AdmissionStatus']; q?: string },
  signal?: AbortSignal,
) => unwrap(apiClient.GET('/v1/admissions', { params: { query }, signal }));
export const getAdmission = (admissionId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/admissions/{admissionId}', { params: { path: { admissionId } }, signal }),
  );
export const createAdmission = (body: S['AdmissionInput'], key: string) =>
  unwrap(apiClient.POST('/v1/admissions', { params: { header: idem(key) }, body }));
export const transferAdmission = (admissionId: string, body: S['TransferInput'], key: string) =>
  unwrap(
    apiClient.POST('/v1/admissions/{admissionId}/transfer', {
      params: { path: { admissionId }, header: idem(key) },
      body,
    }),
  );
export const addCompanion = (admissionId: string, body: S['CompanionInput'], key: string) =>
  unwrap(
    apiClient.POST('/v1/admissions/{admissionId}/companions', {
      params: { path: { admissionId }, header: idem(key) },
      body,
    }),
  );
export const endCompanion = (
  admissionId: string,
  companionId: string,
  rowVersion: number,
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/admissions/{admissionId}/companions/{companionId}/end', {
      params: { path: { admissionId, companionId }, header: idem(key) },
      body: { rowVersion },
    }),
  );
export const requestPacket = (admissionId: string, rowVersion: number, key: string) =>
  unwrap(
    apiClient.POST('/v1/admissions/{admissionId}/packet', {
      params: { path: { admissionId }, header: idem(key) },
      body: { rowVersion },
    }),
  );
/** Print-request record only (13 Dec): no rendered document is stored until the document service exists. */
export const recordPacketPrint = (admissionId: string, body: S['PacketPrintInput'], key: string) =>
  unwrap(
    apiClient.POST('/v1/admissions/{admissionId}/packet/prints', {
      params: { path: { admissionId }, header: idem(key) },
      body,
    }),
  );
export const simulateFinancialClearance = (admissionId: string, rowVersion: number, key: string) =>
  unwrap(
    apiClient.POST('/v1/admissions/{admissionId}/financial-clearance', {
      params: { path: { admissionId }, header: idem(key) },
      body: { rowVersion },
    }),
  );
export const recordExit = (admissionId: string, body: S['ExitInput'], key: string) =>
  unwrap(
    apiClient.POST('/v1/admissions/{admissionId}/exit', {
      params: { path: { admissionId }, header: idem(key) },
      body,
    }),
  );
export const listBeds = (signal?: AbortSignal) => unwrap(apiClient.GET('/v1/beds', { signal }));
export const setBedStatus = (bedId: string, body: S['BedStatusInput'], key: string) =>
  unwrap(
    apiClient.POST('/v1/beds/{bedId}/status', {
      params: { path: { bedId }, header: idem(key) },
      body,
    }),
  );
export const listIntegrationEvents = (type: string | undefined, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/integration/events', {
      params: { query: type ? { type } : {} },
      signal,
    }),
  );
export const listPatientPregnancies = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/pregnancies', {
      params: { path: { patientId } },
      signal,
    }),
  );
