import { useQuery } from '@tanstack/react-query';
import type { Schemas } from '@/lib/api/schema';
import * as api from '../api/admissions.api';
import { admissionKeys } from '../api/admission-query-keys';

/** Boards poll so that one desk sees another's moves (FAP: live bed board). */
export const BOARD_POLL_MS = 30_000;

export function useAdmissionReference() {
  return useQuery({
    queryKey: admissionKeys.reference(),
    queryFn: ({ signal }) => api.getAdmissionReference(signal),
    staleTime: 30 * 60_000,
  });
}

export function useAdmissionList(filters: { status?: Schemas['AdmissionStatus']; q?: string }) {
  return useQuery({
    queryKey: admissionKeys.list(filters),
    queryFn: ({ signal }) => api.listAdmissions(filters, signal),
    select: (data) => data.items,
    refetchInterval: BOARD_POLL_MS,
  });
}

export function useAdmission(admissionId: string) {
  return useQuery({
    queryKey: admissionKeys.detail(admissionId),
    queryFn: ({ signal }) => api.getAdmission(admissionId, signal),
    enabled: admissionId !== '',
  });
}

export function useBeds() {
  return useQuery({
    queryKey: admissionKeys.beds(),
    queryFn: ({ signal }) => api.listBeds(signal),
    select: (data) => data.items,
    refetchInterval: BOARD_POLL_MS,
  });
}

export function useIntegrationEvents(type?: string) {
  return useQuery({
    queryKey: admissionKeys.events(type),
    queryFn: ({ signal }) => api.listIntegrationEvents(type, signal),
    select: (data) => data.items,
    refetchInterval: BOARD_POLL_MS,
  });
}

export function usePatientPregnancies(patientId: string | null) {
  return useQuery({
    queryKey: admissionKeys.pregnancies(patientId ?? ''),
    queryFn: ({ signal }) => api.listPatientPregnancies(patientId ?? '', signal),
    enabled: patientId !== null,
    select: (data) => data.items,
  });
}
