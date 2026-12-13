import type { Schemas } from '@/lib/api/schema';

/** Query-key factory for Clinical Care. Every key carries its scope (patient, encounter, case, date). */
export const clinicalKeys = {
  all: ['clinical'] as const,
  reference: () => [...clinicalKeys.all, 'reference'] as const,
  templates: () => [...clinicalKeys.all, 'form-templates'] as const,
  icd10: (q: string) => [...clinicalKeys.all, 'icd10', q] as const,
  encounters: () => [...clinicalKeys.all, 'encounters'] as const,
  encounterList: (f: { patientId?: string; status?: string; type?: string }) =>
    [...clinicalKeys.encounters(), 'list', f] as const,
  encounter: (id: string) => [...clinicalKeys.encounters(), 'detail', id] as const,
  notes: (encounterId: string) => [...clinicalKeys.all, 'notes', encounterId] as const,
  patient: (patientId: string) => [...clinicalKeys.all, 'patient', patientId] as const,
  summary: (patientId: string) => [...clinicalKeys.patient(patientId), 'summary'] as const,
  history: (patientId: string) => [...clinicalKeys.patient(patientId), 'history'] as const,
  allergies: (patientId: string) => [...clinicalKeys.patient(patientId), 'allergies'] as const,
  problems: (patientId: string) => [...clinicalKeys.patient(patientId), 'problems'] as const,
  vitals: (patientId: string, encounterId?: string) =>
    [...clinicalKeys.patient(patientId), 'vitals', encounterId ?? 'all'] as const,
  pregnancies: (patientId: string) => [...clinicalKeys.patient(patientId), 'pregnancies'] as const,
  orders: () => [...clinicalKeys.all, 'orders'] as const,
  encounterOrders: (encounterId: string) =>
    [...clinicalKeys.orders(), 'encounter', encounterId] as const,
  worklist: (f: { status?: string; orderType?: string; criticalUnacknowledged?: boolean }) =>
    [...clinicalKeys.orders(), 'worklist', f] as const,
  medicationChart: (encounterId: string, date: string) =>
    [...clinicalKeys.all, 'medication-chart', encounterId, date] as const,
  cases: () => [...clinicalKeys.all, 'cases'] as const,
  caseList: (f: {
    date?: string;
    orRoom?: number;
    patientId?: string;
    status?: Schemas['SurgicalCase']['status'];
  }) => [...clinicalKeys.cases(), 'list', f] as const,
  case: (caseId: string) => [...clinicalKeys.cases(), 'detail', caseId] as const,
  counts: (caseId: string) => [...clinicalKeys.cases(), 'counts', caseId] as const,
  pacu: (caseId: string) => [...clinicalKeys.cases(), 'pacu', caseId] as const,
  safety: (caseId: string, step: 'in_or' | 'finish') =>
    [...clinicalKeys.cases(), 'safety', caseId, step] as const,
  forms: (scope: { patientId?: string; encounterId?: string; caseId?: string }) =>
    [...clinicalKeys.all, 'forms', scope] as const,
  form: (formId: string) => [...clinicalKeys.all, 'form', formId] as const,
  usage: (scope: { encounterId?: string; caseId?: string }) =>
    [...clinicalKeys.all, 'usage', scope] as const,
  discharge: (encounterId: string) => [...clinicalKeys.all, 'discharge', encounterId] as const,
};
