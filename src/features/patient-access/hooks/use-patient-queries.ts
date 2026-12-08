import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { staleTimes } from '@/lib/query/query-client';
import {
  getPatient,
  listPatientAppointments,
  listPatientVisits,
  listRelatedPersons,
  searchPatients,
} from '../api/patients.api';
import { patientKeys } from '../api/patient-query-keys';
import type { PatientSearchParams } from '../types/patient.types';

export const PATIENT_PAGE_SIZE = 20;

/** Patient search with cursor pagination ("load more"). Query must be empty or ≥ 2 characters. */
export function usePatientSearch(params: PatientSearchParams) {
  const query = { ...params, limit: PATIENT_PAGE_SIZE };
  return useInfiniteQuery({
    queryKey: patientKeys.list(query),
    queryFn: ({ pageParam, signal }) => searchPatients({ ...query, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !params.q || params.q.trim().length >= 2,
    staleTime: staleTimes.search,
  });
}

export function usePatient(patientId: string) {
  return useQuery({
    queryKey: patientKeys.detail(patientId),
    queryFn: ({ signal }) => getPatient(patientId, signal),
    staleTime: staleTimes.patientRecord,
    enabled: patientId !== '',
  });
}

export function useRelatedPersons(patientId: string) {
  return useQuery({
    queryKey: patientKeys.relatedPersons(patientId),
    queryFn: ({ signal }) => listRelatedPersons(patientId, signal),
    staleTime: staleTimes.patientRecord,
  });
}

export function usePatientVisits(patientId: string) {
  return useQuery({
    queryKey: patientKeys.visits(patientId),
    queryFn: ({ signal }) => listPatientVisits(patientId, signal),
    staleTime: staleTimes.patientRecord,
  });
}

export function usePatientAppointments(patientId: string) {
  return useQuery({
    queryKey: patientKeys.appointments(patientId),
    queryFn: ({ signal }) => listPatientAppointments(patientId, signal),
    staleTime: staleTimes.patientRecord,
  });
}
