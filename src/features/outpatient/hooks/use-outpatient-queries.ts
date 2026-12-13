import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { pollIntervals, staleTimes } from '@/lib/query/query-client';
import {
  getAppointment,
  getMyDay,
  listAppointments,
  listAppointmentTypes,
  listClinics,
  listDoctors,
  listPayers,
  listQueue,
  listSlots,
  listSpecialties,
} from '../api/outpatient.api';
import { outpatientKeys } from '../api/outpatient-query-keys';
import type { AppointmentFilters, QueueFilters } from '../types/outpatient.types';

/** Contract clients and price tiers for outpatient visits (requirement 3.3). */
export function usePayers() {
  return useQuery({
    queryKey: outpatientKeys.reference('payers'),
    queryFn: ({ signal }) => listPayers(signal),
    staleTime: staleTimes.referenceData,
  });
}

/** Reference data changes rarely: long stale time, shared by every outpatient screen. */
export function useOutpatientReference() {
  const specialties = useQuery({
    queryKey: outpatientKeys.reference('specialties'),
    queryFn: ({ signal }) => listSpecialties(signal),
    staleTime: staleTimes.referenceData,
  });
  const clinics = useQuery({
    queryKey: outpatientKeys.reference('clinics'),
    queryFn: ({ signal }) => listClinics(signal),
    staleTime: staleTimes.referenceData,
  });
  const doctors = useQuery({
    queryKey: outpatientKeys.reference('doctors'),
    queryFn: ({ signal }) => listDoctors(signal),
    staleTime: staleTimes.referenceData,
  });
  const types = useQuery({
    queryKey: outpatientKeys.reference('types'),
    queryFn: ({ signal }) => listAppointmentTypes(signal),
    staleTime: staleTimes.referenceData,
  });
  const all = [specialties, clinics, doctors, types];
  return {
    specialties: specialties.data ?? [],
    clinics: clinics.data ?? [],
    doctors: doctors.data ?? [],
    types: types.data ?? [],
    isPending: all.some((q) => q.isPending),
    error: all.find((q) => q.isError)?.error ?? null,
    refetch: () => all.forEach((q) => void q.refetch()),
  };
}

/** Availability is always revalidated (staleTime 0): slots change constantly. */
export function useSlots(
  query: { clinicId: string; doctorId?: string | undefined; from: string; to: string },
  enabled = true,
) {
  return useQuery({
    queryKey: outpatientKeys.slotRange(query),
    queryFn: ({ signal }) => listSlots(query, signal),
    staleTime: staleTimes.slots,
    enabled: enabled && query.clinicId !== '',
    placeholderData: keepPreviousData,
  });
}

/** One clinic day is small (≤ a few hundred rows): load all pages so the list is complete. */
export function useAppointmentDay(filters: AppointmentFilters) {
  return useQuery({
    queryKey: outpatientKeys.appointmentDay(filters),
    queryFn: async ({ signal }) => {
      const items = [];
      let cursor: string | undefined;
      do {
        const page = await listAppointments({ ...filters, cursor, limit: 100 }, signal);
        items.push(...page.items);
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return items;
    },
    staleTime: staleTimes.queue,
    refetchInterval: pollIntervals.queue,
    placeholderData: keepPreviousData,
  });
}

export function useAppointment(appointmentId: string | null) {
  return useQuery({
    queryKey: outpatientKeys.appointment(appointmentId ?? ''),
    queryFn: ({ signal }) => getAppointment(appointmentId ?? '', signal),
    enabled: appointmentId !== null,
  });
}

/** Live queue: polled while visible; failures keep the last data and show a stale warning. */
export function useQueue(filters: QueueFilters) {
  return useQuery({
    queryKey: outpatientKeys.queueDay(filters),
    queryFn: ({ signal }) => listQueue(filters, signal),
    staleTime: staleTimes.queue,
    refetchInterval: pollIntervals.queue,
    placeholderData: keepPreviousData,
  });
}

export function useMyDay(date: string, enabled = true) {
  return useQuery({
    queryKey: outpatientKeys.myDay(date),
    queryFn: ({ signal }) => getMyDay(date, signal),
    staleTime: staleTimes.queue,
    refetchInterval: pollIntervals.doctorDay,
    enabled,
  });
}
