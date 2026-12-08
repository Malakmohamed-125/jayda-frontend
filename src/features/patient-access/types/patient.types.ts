import type { Schemas } from '@/lib/api/schema';

export type Patient = Schemas['Patient'];
export type PatientSummary = Schemas['PatientSummary'];
export type PatientCreate = Schemas['PatientCreate'];
export type PatientUpdate = Schemas['PatientUpdate'];
export type DuplicateCandidate = Schemas['DuplicateCandidate'];
export type RelatedPerson = Schemas['RelatedPerson'];
export type RelatedPersonInput = Schemas['RelatedPersonInput'];
export type Visit = Schemas['Visit'];
export type PatientAppointment = Schemas['Appointment'];
export type Relation = Schemas['Relation'];
export type IdentifierSystem = Schemas['IdentifierSystem'];

export interface PatientSearchParams {
  q?: string | undefined;
  status?: Schemas['PatientStatus'] | undefined;
  sex?: Schemas['Sex'] | undefined;
  sort?: 'name_asc' | 'name_desc' | 'created_desc' | 'created_asc' | undefined;
  limit?: number | undefined;
}
