import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Schemas } from '@/lib/api/schema';
import * as api from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';

/** Reference data changes rarely: cache for the session, refetch on mount after 30 minutes. */
const REFERENCE_STALE_MS = 30 * 60_000;
/** Ward and OR views poll so that one nurse sees another's entries (FAP: live boards). */
export const CLINICAL_POLL_MS = 30_000;

export function useClinicalReference() {
  return useQuery({
    queryKey: clinicalKeys.reference(),
    queryFn: ({ signal }) => api.getClinicalReference(signal),
    staleTime: REFERENCE_STALE_MS,
  });
}

export function useFormTemplates() {
  return useQuery({
    queryKey: clinicalKeys.templates(),
    queryFn: ({ signal }) => api.listFormTemplates(signal),
    staleTime: REFERENCE_STALE_MS,
    select: (data) => data.items,
  });
}

export function useIcd10Search(q: string) {
  return useQuery({
    queryKey: clinicalKeys.icd10(q),
    queryFn: ({ signal }) => api.searchIcd10(q, signal),
    enabled: q.trim().length >= 2,
    placeholderData: keepPreviousData,
    select: (data) => data.items,
  });
}

export function useEncounterList(filters: {
  patientId?: string;
  status?: 'open' | 'completed';
  type?: Schemas['EncounterType'];
}) {
  return useQuery({
    queryKey: clinicalKeys.encounterList(filters),
    queryFn: ({ signal }) => api.listEncounters(filters, signal),
    refetchInterval: CLINICAL_POLL_MS,
    select: (data) => data.items,
  });
}

export function useEncounter(encounterId: string) {
  return useQuery({
    queryKey: clinicalKeys.encounter(encounterId),
    queryFn: ({ signal }) => api.getEncounter(encounterId, signal),
    enabled: Boolean(encounterId),
  });
}

export function useNotes(encounterId: string) {
  return useQuery({
    queryKey: clinicalKeys.notes(encounterId),
    queryFn: ({ signal }) => api.listNotes(encounterId, signal),
    refetchInterval: CLINICAL_POLL_MS,
    select: (data) => data.items,
  });
}

export function useClinicalSummary(patientId: string) {
  return useQuery({
    queryKey: clinicalKeys.summary(patientId),
    queryFn: ({ signal }) => api.getClinicalSummary(patientId, signal),
    enabled: Boolean(patientId),
  });
}

export function useHistory(patientId: string) {
  return useQuery({
    queryKey: clinicalKeys.history(patientId),
    queryFn: ({ signal }) => api.listHistory(patientId, signal),
    select: (data) => data.items,
  });
}

export function useAllergies(patientId: string) {
  return useQuery({
    queryKey: clinicalKeys.allergies(patientId),
    queryFn: ({ signal }) => api.listAllergies(patientId, signal),
    select: (data) => data.items,
  });
}

export function useProblems(patientId: string) {
  return useQuery({
    queryKey: clinicalKeys.problems(patientId),
    queryFn: ({ signal }) => api.listProblems(patientId, signal),
    select: (data) => data.items,
  });
}

export function useVitals(patientId: string, encounterId?: string) {
  return useQuery({
    queryKey: clinicalKeys.vitals(patientId, encounterId),
    queryFn: ({ signal }) => api.listVitals(patientId, encounterId, signal),
    refetchInterval: CLINICAL_POLL_MS,
    select: (data) => data.items,
  });
}

export function useEncounterOrders(encounterId: string) {
  return useQuery({
    queryKey: clinicalKeys.encounterOrders(encounterId),
    queryFn: ({ signal }) => api.listEncounterOrders(encounterId, signal),
    refetchInterval: CLINICAL_POLL_MS,
    select: (data) => data.items,
  });
}

export function useOrderWorklist(
  filters: {
    status?: 'requested' | 'resulted' | 'cancelled';
    orderType?: Schemas['OrderType'];
    criticalUnacknowledged?: boolean;
  },
  enabled = true,
) {
  return useQuery({
    queryKey: clinicalKeys.worklist(filters),
    queryFn: ({ signal }) => api.listOrders(filters, signal),
    refetchInterval: CLINICAL_POLL_MS,
    enabled,
    select: (data) => data.items,
  });
}

export function useMedicationChart(encounterId: string, date: string) {
  return useQuery({
    queryKey: clinicalKeys.medicationChart(encounterId, date),
    queryFn: ({ signal }) => api.getMedicationChart(encounterId, date, signal),
    refetchInterval: CLINICAL_POLL_MS,
    placeholderData: keepPreviousData,
  });
}

export function useCases(filters: {
  date?: string;
  orRoom?: number;
  patientId?: string;
  status?: Schemas['SurgicalCase']['status'];
}) {
  return useQuery({
    queryKey: clinicalKeys.caseList(filters),
    queryFn: ({ signal }) => api.listCases(filters, signal),
    refetchInterval: CLINICAL_POLL_MS,
    select: (data) => data.items,
  });
}

export function useCase(caseId: string) {
  return useQuery({
    queryKey: clinicalKeys.case(caseId),
    queryFn: ({ signal }) => api.getCase(caseId, signal),
    refetchInterval: CLINICAL_POLL_MS,
  });
}

/** What is incomplete before entering the OR or finishing the case (13 Dec, requirement 9). */
export function useCaseSafetyCheck(caseId: string, step: 'in_or' | 'finish' | null) {
  return useQuery({
    queryKey: clinicalKeys.safety(caseId, step ?? 'in_or'),
    queryFn: ({ signal }) => api.getCaseSafetyCheck(caseId, step ?? 'in_or', signal),
    enabled: Boolean(caseId) && step !== null,
    refetchInterval: CLINICAL_POLL_MS,
    select: (data) => data.warnings,
  });
}

export function useCounts(caseId: string) {
  return useQuery({
    queryKey: clinicalKeys.counts(caseId),
    queryFn: ({ signal }) => api.getCounts(caseId, signal),
  });
}

export function usePacu(caseId: string) {
  return useQuery({
    queryKey: clinicalKeys.pacu(caseId),
    queryFn: ({ signal }) => api.listPacu(caseId, signal),
    refetchInterval: CLINICAL_POLL_MS,
    select: (data) => data.items,
  });
}

export function usePregnancies(patientId: string) {
  return useQuery({
    queryKey: clinicalKeys.pregnancies(patientId),
    queryFn: ({ signal }) => api.listPregnancies(patientId, signal),
    select: (data) => data.items,
  });
}

export function useForms(scope: { patientId?: string; encounterId?: string; caseId?: string }) {
  return useQuery({
    queryKey: clinicalKeys.forms(scope),
    queryFn: ({ signal }) => api.listForms(scope, signal),
    select: (data) => data.items,
  });
}

export function useForm(formId: string | null) {
  return useQuery({
    queryKey: clinicalKeys.form(formId ?? ''),
    queryFn: ({ signal }) => api.getForm(formId ?? '', signal),
    enabled: Boolean(formId),
  });
}

export function useUsage(scope: { encounterId?: string; caseId?: string }) {
  return useQuery({
    queryKey: clinicalKeys.usage(scope),
    queryFn: ({ signal }) => api.listUsage(scope, signal),
    select: (data) => data.items,
  });
}

export function useDischarge(encounterId: string, enabled: boolean) {
  return useQuery({
    queryKey: clinicalKeys.discharge(encounterId),
    queryFn: ({ signal }) => api.getDischarge(encounterId, signal),
    enabled,
  });
}
