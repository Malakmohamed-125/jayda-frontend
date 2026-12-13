import type { AppointmentFilters, QueueFilters } from '../types/outpatient.types';

/** Query-key factory for Outpatient. Keys include every filter (no cross-day/clinic leakage). */
export const outpatientKeys = {
  all: ['outpatient'] as const,
  reference: (kind: 'specialties' | 'clinics' | 'doctors' | 'types' | 'payers') =>
    [...outpatientKeys.all, 'reference', kind] as const,
  slots: () => [...outpatientKeys.all, 'slots'] as const,
  slotRange: (q: { clinicId: string; doctorId?: string | undefined; from: string; to: string }) =>
    [...outpatientKeys.slots(), q] as const,
  appointments: () => [...outpatientKeys.all, 'appointments'] as const,
  appointmentDay: (f: AppointmentFilters) => [...outpatientKeys.appointments(), 'day', f] as const,
  appointment: (id: string) => [...outpatientKeys.appointments(), 'detail', id] as const,
  queue: () => [...outpatientKeys.all, 'queue'] as const,
  queueDay: (f: QueueFilters) => [...outpatientKeys.queue(), f] as const,
  myDay: (date: string) => [...outpatientKeys.all, 'my-day', date] as const,
};
