import { apiClient, unwrap } from '@/lib/api/api-client';
import type { Schemas } from '@/lib/api/schema';
import type { AppointmentFilters, QueueFilters } from '../types/outpatient.types';

/** Typed REST functions for outpatient-service (PROVISIONAL contract v0.1). No UI here. */
const idem = (key: string) => ({ 'Idempotency-Key': key });

export const listSpecialties = (signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/outpatient/specialties', { signal }));

export const listClinics = (signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/outpatient/clinics', { signal }));

export const listDoctors = (signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/outpatient/doctors', { signal }));

export const listAppointmentTypes = (signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/outpatient/appointment-types', { signal }));

/** Contract clients and price tiers a visit is billed under (billing-owned, read-only here). */
export const listPayers = (signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/outpatient/payers', { signal }));

export const listSlots = (
  query: { clinicId: string; doctorId?: string | undefined; from: string; to: string },
  signal?: AbortSignal,
) => unwrap(apiClient.GET('/v1/outpatient/slots', { params: { query }, signal }));

export const listAppointments = (
  query: AppointmentFilters & { cursor?: string | undefined; limit?: number },
  signal?: AbortSignal,
) => unwrap(apiClient.GET('/v1/outpatient/appointments', { params: { query }, signal }));

export const getAppointment = (appointmentId: string, signal?: AbortSignal) =>
  unwrap(
    apiClient.GET('/v1/outpatient/appointments/{appointmentId}', {
      params: { path: { appointmentId } },
      signal,
    }),
  );

export const bookAppointment = (body: Schemas['AppointmentCreate'], key: string) =>
  unwrap(apiClient.POST('/v1/outpatient/appointments', { params: { header: idem(key) }, body }));

export const rescheduleAppointment = (
  appointmentId: string,
  body: Schemas['RescheduleRequest'],
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/outpatient/appointments/{appointmentId}/reschedule', {
      params: { path: { appointmentId }, header: idem(key) },
      body,
    }),
  );

export const cancelAppointment = (
  appointmentId: string,
  body: Schemas['CancelRequest'],
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/outpatient/appointments/{appointmentId}/cancel', {
      params: { path: { appointmentId }, header: idem(key) },
      body,
    }),
  );

export const markNoShow = (appointmentId: string, rowVersion: number, key: string) =>
  unwrap(
    apiClient.POST('/v1/outpatient/appointments/{appointmentId}/no-show', {
      params: { path: { appointmentId }, header: idem(key) },
      body: { rowVersion },
    }),
  );

export const checkInAppointment = (appointmentId: string, rowVersion: number, key: string) =>
  unwrap(
    apiClient.POST('/v1/outpatient/appointments/{appointmentId}/check-in', {
      params: { path: { appointmentId }, header: idem(key) },
      body: { rowVersion, identityVerified: true },
    }),
  );

export const listQueue = (query: QueueFilters, signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/outpatient/queue', { params: { query }, signal }));

export const addWalkIn = (body: Omit<Schemas['WalkInRequest'], 'identityVerified'>, key: string) =>
  unwrap(
    apiClient.POST('/v1/outpatient/queue/walk-ins', {
      params: { header: idem(key) },
      body: { ...body, identityVerified: true },
    }),
  );

export const transitionQueueEntry = (
  queueEntryId: string,
  body: Schemas['QueueTransitionRequest'],
  key: string,
) =>
  unwrap(
    apiClient.POST('/v1/outpatient/queue/{queueEntryId}/transitions', {
      params: { path: { queueEntryId }, header: idem(key) },
      body,
    }),
  );

export const getMyDay = (date: string, signal?: AbortSignal) =>
  unwrap(apiClient.GET('/v1/outpatient/doctors/me/day', { params: { query: { date } }, signal }));
