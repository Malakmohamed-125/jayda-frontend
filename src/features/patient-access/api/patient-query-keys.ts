import type { PatientSearchParams } from '../types/patient.types';

/**
 * Query-key factory for Patient Access (CHK 07). Keys always include identifiers and filters,
 * so data for one patient can never be served for another.
 */
export const patientKeys = {
  all: ['patients'] as const,
  lists: () => [...patientKeys.all, 'list'] as const,
  list: (params: PatientSearchParams) => [...patientKeys.lists(), params] as const,
  duplicates: (input: Record<string, string | null>) =>
    [...patientKeys.all, 'duplicates', input] as const,
  details: () => [...patientKeys.all, 'detail'] as const,
  detail: (patientId: string) => [...patientKeys.details(), patientId] as const,
  relatedPersons: (patientId: string) =>
    [...patientKeys.detail(patientId), 'related-persons'] as const,
  visits: (patientId: string) => [...patientKeys.detail(patientId), 'visits'] as const,
  appointments: (patientId: string) => [...patientKeys.detail(patientId), 'appointments'] as const,
  couples: (patientId: string) => [...patientKeys.detail(patientId), 'couples'] as const,
  episodes: (patientId: string) => [...patientKeys.detail(patientId), 'episodes'] as const,
  merges: (patientId: string) => [...patientKeys.detail(patientId), 'merges'] as const,
  admissions: (patientId: string) => [...patientKeys.detail(patientId), 'admissions'] as const,
};
