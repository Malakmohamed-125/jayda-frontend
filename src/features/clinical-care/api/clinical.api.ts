import { normalizeApiError } from '@/lib/api/api-error';
import { apiClient, unwrap } from '@/lib/api/api-client';
import type { Schemas } from '@/lib/api/schema';

/** Typed REST functions for clinical-service (PROVISIONAL contract). No UI here. */
type S = Schemas;
const idem = (key: string) => ({ 'Idempotency-Key': key });

export const getClinicalReference = (signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/clinical/reference', { signal }));
export const listFormTemplates = (signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/clinical/form-templates', { signal }));
export const searchIcd10 = (q: string, signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/clinical/icd10', { params: { query: { q } }, signal }));

// Encounters
export const listEncounters = (
  query: { patientId?: string; status?: 'open' | 'completed'; type?: S['EncounterType'] },
  signal?: AbortSignal,
) => unwrap(apiClient.GET('/v1/clinical/encounters', { params: { query }, signal }));
export const getEncounter = (encounterId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/clinical/encounters/{encounterId}', {
      params: { path: { encounterId } },
      signal,
    }),
  );
export const startEncounter = (queueEntryId: string, key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters', {
      params: { header: idem(key) },
      body: { queueEntryId },
    }),
  );
export const completeEncounter = (encounterId: string, rowVersion: number, key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/complete', {
      params: { path: { encounterId }, header: idem(key) },
      body: { rowVersion },
    }),
  );

// Notes
export const listNotes = (encounterId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/clinical/encounters/{encounterId}/notes', {
      params: { path: { encounterId } },
      signal,
    }),
  );
export const createNote = (encounterId: string, body: S['NoteCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/notes', {
      params: { path: { encounterId }, header: idem(key) },
      body,
    }),
  );
export const amendNote = (noteId: string, body: S['NoteAmend'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/notes/{noteId}/amend', {
      params: { path: { noteId }, header: idem(key) },
      body,
    }),
  );
export const markNoteEnteredInError = (noteId: string, reason: string, key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/notes/{noteId}/entered-in-error', {
      params: { path: { noteId }, header: idem(key) },
      body: { reason },
    }),
  );

// Patient-level clinical record
export const getClinicalSummary = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/clinical-summary', {
      params: { path: { patientId } },
      signal,
    }),
  );
export const listHistory = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/history', { params: { path: { patientId } }, signal }),
  );
export const recordHistory = (patientId: string, body: S['HistoryCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/patients/{patientId}/history', {
      params: { path: { patientId }, header: idem(key) },
      body,
    }),
  );
export const listAllergies = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/allergies', {
      params: { path: { patientId } },
      signal,
    }),
  );
export const recordAllergy = (patientId: string, body: S['AllergyCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/patients/{patientId}/allergies', {
      params: { path: { patientId }, header: idem(key) },
      body,
    }),
  );
export const changeAllergyStatus = (allergyId: string, body: S['StatusChange'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/allergies/{allergyId}/status', {
      params: { path: { allergyId }, header: idem(key) },
      body,
    }),
  );
export const listProblems = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/problems', { params: { path: { patientId } }, signal }),
  );
export const recordProblem = (patientId: string, body: S['ProblemCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/patients/{patientId}/problems', {
      params: { path: { patientId }, header: idem(key) },
      body,
    }),
  );
export const changeProblemStatus = (problemId: string, body: S['StatusChange'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/problems/{problemId}/status', {
      params: { path: { problemId }, header: idem(key) },
      body,
    }),
  );
export const listVitals = (
  patientId: string,
  encounterId: string | undefined,
  signal?: AbortSignal,
) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/vitals', {
      params: { path: { patientId }, query: encounterId ? { encounterId } : {} },
      signal,
    }),
  );
export const recordVitals = (encounterId: string, body: S['VitalCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/vitals', {
      params: { path: { encounterId }, header: idem(key) },
      body,
    }),
  );

// Orders and results
export const listEncounterOrders = (encounterId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/clinical/encounters/{encounterId}/orders', {
      params: { path: { encounterId } },
      signal,
    }),
  );
export const listOrders = (
  query: {
    status?: 'requested' | 'resulted' | 'cancelled';
    orderType?: S['OrderType'];
    criticalUnacknowledged?: boolean;
  },
  signal?: AbortSignal,
) => unwrap(apiClient.GET('/v1/clinical/orders', { params: { query }, signal }));
export const createOrder = (encounterId: string, body: S['OrderCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/orders', {
      params: { path: { encounterId }, header: idem(key) },
      body,
    }),
  );
export const enterResult = (orderId: string, body: S['ResultEntry'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/orders/{orderId}/result', {
      params: { path: { orderId }, header: idem(key) },
      body,
    }),
  );
export const cancelOrder = (orderId: string, body: S['ReasonedRowVersion'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/orders/{orderId}/cancel', {
      params: { path: { orderId }, header: idem(key) },
      body,
    }),
  );
export const acknowledgeResult = (orderId: string, rowVersion: number, key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/orders/{orderId}/acknowledge', {
      params: { path: { orderId }, header: idem(key) },
      body: { rowVersion },
    }),
  );

// Medication
export const getMedicationChart = (encounterId: string, date: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/clinical/encounters/{encounterId}/medication-chart', {
      params: { path: { encounterId }, query: { date } },
      signal,
    }),
  );
export const createMedicationOrder = (
  encounterId: string,
  body: S['MedicationOrderCreate'],
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/medication-orders', {
      params: { path: { encounterId }, header: idem(key) },
      body,
    }),
  );
export const stopMedicationOrder = (orderId: string, body: S['ReasonedRowVersion'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/medication-orders/{orderId}/stop', {
      params: { path: { orderId }, header: idem(key) },
      body,
    }),
  );
export const recordAdministration = (
  administrationId: string,
  body: S['AdministrationRecord'],
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/clinical/administrations/{administrationId}/record', {
      params: { path: { administrationId }, header: idem(key) },
      body,
    }),
  );
export const givePrnDose = (orderId: string, body: S['PrnDoseCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/medication-orders/{orderId}/prn-doses', {
      params: { path: { orderId }, header: idem(key) },
      body,
    }),
  );

// Surgery
export const listCases = (
  query: {
    date?: string;
    orRoom?: number;
    patientId?: string;
    status?: S['SurgicalCase']['status'];
  },
  signal?: AbortSignal,
) => unwrap(apiClient.GET('/v1/clinical/surgical-cases', { params: { query }, signal }));
export const getCase = (caseId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/clinical/surgical-cases/{caseId}', { params: { path: { caseId } }, signal }),
  );
export const getCaseSafetyCheck = (
  caseId: string,
  step: 'in_or' | 'finish',
  signal?: AbortSignal,
) =>
  unwrap(
    apiClient.GET('/v1/clinical/surgical-cases/{caseId}/safety-check', {
      params: { path: { caseId }, query: { step } },
      signal,
    }),
  );
export const createCase = (body: S['CaseCreate'], key: string) =>
  unwrap(apiClient.POST('/v1/clinical/surgical-cases', { params: { header: idem(key) }, body }));
export const recordMilestone = (caseId: string, body: S['CaseMilestoneRecord'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/surgical-cases/{caseId}/milestones', {
      params: { path: { caseId }, header: idem(key) },
      body,
    }),
  );
export const changeCaseStatus = (caseId: string, body: S['CaseStatusChange'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/surgical-cases/{caseId}/status', {
      params: { path: { caseId }, header: idem(key) },
      body,
    }),
  );
export const getCounts = (caseId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/clinical/surgical-cases/{caseId}/counts', {
      params: { path: { caseId } },
      signal,
    }),
  );
export const addCountLine = (caseId: string, body: S['CountLineCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/surgical-cases/{caseId}/counts/lines', {
      params: { path: { caseId }, header: idem(key) },
      body,
    }),
  );
export const updateCountLine = (
  caseId: string,
  lineId: string,
  body: S['CountLineUpdate'],
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/clinical/surgical-cases/{caseId}/counts/lines/{lineId}', {
      params: { path: { caseId, lineId }, header: idem(key) },
      body,
    }),
  );
export const signOffCount = (caseId: string, body: S['CountSignOff'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/surgical-cases/{caseId}/counts/sign-off', {
      params: { path: { caseId }, header: idem(key) },
      body,
    }),
  );
export const listPacu = (caseId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/clinical/surgical-cases/{caseId}/pacu', {
      params: { path: { caseId } },
      signal,
    }),
  );
export const recordPacu = (caseId: string, body: S['PacuAssessmentCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/surgical-cases/{caseId}/pacu', {
      params: { path: { caseId }, header: idem(key) },
      body,
    }),
  );

// Obstetrics
export const listPregnancies = (patientId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/patients/{patientId}/pregnancies', {
      params: { path: { patientId } },
      signal,
    }),
  );
export const createPregnancy = (patientId: string, body: S['PregnancyCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/patients/{patientId}/pregnancies', {
      params: { path: { patientId }, header: idem(key) },
      body,
    }),
  );
export const recordDelivery = (episodeId: string, body: S['DeliveryCreate'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/pregnancies/{episodeId}/deliveries', {
      params: { path: { episodeId }, header: idem(key) },
      body,
    }),
  );

// Forms
export const listForms = (
  query: { patientId?: string; encounterId?: string; caseId?: string },
  signal?: AbortSignal,
) => unwrap(apiClient.GET('/v1/clinical/forms', { params: { query }, signal }));
export const getForm = (formId: string, signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/clinical/forms/{formId}', { params: { path: { formId } }, signal }));
/** Archived PDF of a signed form (document service; simulated in mock mode). */
export async function getSignedFormDocument(formId: string): Promise<Blob> {
  const { data, error, response } = await apiClient.GET('/v1/clinical/forms/{formId}/document', {
    params: { path: { formId } },
    parseAs: 'blob',
  });
  if (!response.ok || error !== undefined) throw normalizeApiError(error, response);
  return data;
}
export const createForm = (body: S['FormCreate'], key: string) =>
  unwrap(apiClient.POST('/v1/clinical/forms', { params: { header: idem(key) }, body }));
export const saveFormDraft = (formId: string, body: S['FormDraftSave'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/forms/{formId}/draft', {
      params: { path: { formId }, header: idem(key) },
      body,
    }),
  );
export const signForm = (formId: string, body: S['FormSign'], key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/forms/{formId}/signatures', {
      params: { path: { formId }, header: idem(key) },
      body,
    }),
  );

// Item usage
export const listUsage = (query: { encounterId?: string; caseId?: string }, signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/clinical/usage', { params: { query }, signal }));
export const recordUsage = (body: S['UsageCreate'], key: string) =>
  unwrap(apiClient.POST('/v1/clinical/usage', { params: { header: idem(key) }, body }));
export const reverseUsage = (usageId: string, reason: string, key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/usage/{usageId}/reverse', {
      params: { path: { usageId }, header: idem(key) },
      body: { reason },
    }),
  );

// Discharge
export const getDischarge = (encounterId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/clinical/encounters/{encounterId}/discharge', {
      params: { path: { encounterId } },
      signal,
    }),
  );
export const saveDischargeSummary = (
  encounterId: string,
  body: S['DischargeSummaryInput'],
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/discharge/summary', {
      params: { path: { encounterId }, header: idem(key) },
      body,
    }),
  );
export const signDischargeSummary = (encounterId: string, rowVersion: number, key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/discharge/summary/sign', {
      params: { path: { encounterId }, header: idem(key) },
      body: { rowVersion },
    }),
  );
export const checkClearanceItem = (encounterId: string, itemCode: string, key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/discharge/clearance/{itemCode}', {
      params: { path: { encounterId, itemCode }, header: idem(key) },
    }),
  );
export const completeClinicalDischarge = (encounterId: string, key: string) =>
  unwrap(
    apiClient.POST('/v1/clinical/encounters/{encounterId}/discharge/complete', {
      params: { path: { encounterId }, header: idem(key) },
    }),
  );

// Clinical files (13 Dec): result files and newborn footprints. The mock keeps bytes in memory.
export function uploadClinicalFile(
  input: { file: File; purpose: S['ClinicalFilePurpose']; patientId: string; orderId?: string },
  key: string,
) {
  const form = new FormData();
  form.append('file', input.file, input.file.name);
  form.append('purpose', input.purpose);
  form.append('patientId', input.patientId);
  if (input.orderId) form.append('orderId', input.orderId);
  return unwrap(
    apiClient.POST('/v1/clinical/files', {
      params: { header: idem(key) },
      // openapi-fetch passes FormData through unchanged and lets the browser set the boundary.
      body: form as never,
    }),
  );
}
export async function getClinicalFileContent(fileId: string): Promise<Blob> {
  const { data, error, response } = await apiClient.GET('/v1/clinical/files/{fileId}/content', {
    params: { path: { fileId } },
    parseAs: 'blob',
  });
  if (!response.ok || error !== undefined) throw normalizeApiError(error, response);
  return data;
}
export const attachNewbornFootprint = (
  newbornId: string,
  body: { side: 'right' | 'left'; fileId: string },
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/clinical/newborns/{newbornId}/footprints', {
      params: { path: { newbornId }, header: idem(key) },
      body,
    }),
  );
