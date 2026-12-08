import { useQueryClient } from '@tanstack/react-query';
import { patientKeys } from '@/features/patient-access/public';
import { hospitalDate } from '@/lib/dates/format';
import { useCriticalMutation } from '@/lib/query/use-critical-mutation';
import type { Schemas } from '@/lib/api/schema';
import {
  addWalkIn,
  bookAppointment,
  cancelAppointment,
  checkInAppointment,
  getAppointment,
  listQueue,
  markNoShow,
  rescheduleAppointment,
  transitionQueueEntry,
} from '../api/outpatient.api';
import { outpatientKeys } from '../api/outpatient-query-keys';
import type { Appointment, QueueEntry } from '../types/outpatient.types';

/**
 * All outpatient commands are idempotent POSTs with uncertain-outcome verification
 * (useCriticalMutation). After the server confirms, every affected view is refreshed:
 * slots, day lists, queue, doctor day and the patient's appointments tab.
 */
function useRefreshOutpatient() {
  const queryClient = useQueryClient();
  return async (patientId?: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: outpatientKeys.all }),
      patientId
        ? queryClient.invalidateQueries({ queryKey: patientKeys.detail(patientId) })
        : Promise.resolve(),
    ]);
  };
}

/**
 * A 409 (slot taken, version conflict, invalid transition) means the screen is out of date:
 * refresh outpatient data immediately so the user sees the current state before retrying.
 */
function refreshOnConflict<TVars, TData>(
  mutation: ReturnType<typeof useCriticalMutation<TVars, TData>>,
  refresh: () => Promise<void>,
) {
  return {
    ...mutation,
    submit: async (vars: TVars) => {
      const result = await mutation.submit(vars);
      if (result.status === 'rejected' && result.error.kind === 'conflict') await refresh();
      return result;
    },
  };
}

const recoverAppointment = (operation: Schemas['Operation']) => {
  if (!operation.resourceId) throw new Error('Operation has no resource');
  return getAppointment(operation.resourceId);
};

async function recoverQueueEntry(operation: Schemas['Operation']): Promise<QueueEntry> {
  const snapshot = await listQueue({ date: hospitalDate() });
  const entry = snapshot.items.find((e) => e.id === operation.resourceId);
  if (!entry) throw new Error('Queue entry not found after verification');
  return entry;
}

export function useBookAppointment(onConfirmed: (a: Appointment) => void) {
  const refresh = useRefreshOutpatient();
  const mutation = useCriticalMutation<Schemas['AppointmentCreate'], Appointment>({
    mutationFn: (body, key) => bookAppointment(body, key),
    recoverFromOperation: recoverAppointment,
    onConfirmed: async (appointment) => {
      await refresh(appointment.patientId);
      onConfirmed(appointment);
    },
  });
  return refreshOnConflict(mutation, () => refresh());
}

export function useRescheduleAppointment(appointment: Appointment, onConfirmed: () => void) {
  const refresh = useRefreshOutpatient();
  const mutation = useCriticalMutation<
    Omit<Schemas['RescheduleRequest'], 'rowVersion'>,
    Appointment
  >({
    mutationFn: (body, key) =>
      rescheduleAppointment(appointment.id, { ...body, rowVersion: appointment.rowVersion }, key),
    recoverFromOperation: recoverAppointment,
    onConfirmed: async () => {
      await refresh(appointment.patientId);
      onConfirmed();
    },
  });
  return refreshOnConflict(mutation, () => refresh());
}

export function useCancelAppointment(appointment: Appointment, onConfirmed: () => void) {
  const refresh = useRefreshOutpatient();
  const mutation = useCriticalMutation<Omit<Schemas['CancelRequest'], 'rowVersion'>, Appointment>({
    mutationFn: (body, key) =>
      cancelAppointment(appointment.id, { ...body, rowVersion: appointment.rowVersion }, key),
    recoverFromOperation: recoverAppointment,
    onConfirmed: async () => {
      await refresh(appointment.patientId);
      onConfirmed();
    },
  });
  return refreshOnConflict(mutation, () => refresh());
}

export function useMarkNoShow(appointment: Appointment, onConfirmed: () => void) {
  const refresh = useRefreshOutpatient();
  const mutation = useCriticalMutation<undefined, Appointment>({
    mutationFn: (_vars, key) => markNoShow(appointment.id, appointment.rowVersion, key),
    recoverFromOperation: recoverAppointment,
    onConfirmed: async () => {
      await refresh(appointment.patientId);
      onConfirmed();
    },
  });
  return refreshOnConflict(mutation, () => refresh());
}

export function useCheckIn(appointment: Appointment, onConfirmed: (entry: QueueEntry) => void) {
  const refresh = useRefreshOutpatient();
  const mutation = useCriticalMutation<undefined, QueueEntry>({
    mutationFn: async (_vars, key) =>
      (await checkInAppointment(appointment.id, appointment.rowVersion, key)).queueEntry,
    recoverFromOperation: recoverQueueEntry,
    onConfirmed: async (entry) => {
      await refresh(appointment.patientId);
      onConfirmed(entry);
    },
  });
  return refreshOnConflict(mutation, () => refresh());
}

export function useAddWalkIn(onConfirmed: (entry: QueueEntry) => void) {
  const refresh = useRefreshOutpatient();
  const mutation = useCriticalMutation<
    Omit<Schemas['WalkInRequest'], 'identityVerified'>,
    QueueEntry
  >({
    mutationFn: async (body, key) => (await addWalkIn(body, key)).queueEntry,
    recoverFromOperation: recoverQueueEntry,
    onConfirmed: async (entry) => {
      await refresh(entry.patientId);
      onConfirmed(entry);
    },
  });
  return refreshOnConflict(mutation, () => refresh());
}

export function useQueueTransition(entry: QueueEntry, onConfirmed: (e: QueueEntry) => void) {
  const refresh = useRefreshOutpatient();
  const mutation = useCriticalMutation<Schemas['QueueState'], QueueEntry>({
    mutationFn: (to, key) =>
      transitionQueueEntry(entry.id, { to, rowVersion: entry.rowVersion }, key),
    recoverFromOperation: recoverQueueEntry,
    onConfirmed: async (updated) => {
      await refresh(entry.patientId);
      onConfirmed(updated);
    },
  });
  return refreshOnConflict(mutation, () => refresh());
}
