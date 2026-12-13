import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { useCriticalMutation } from '@/lib/query/use-critical-mutation';
import {
  listPatientAdmissions,
  listPatientCouples,
  listPatientEpisodes,
  listPatientMerges,
} from '../api/patients.api';
import { patientKeys } from '../api/patient-query-keys';

export function usePatientCouples(patientId: string) {
  return useQuery({
    queryKey: patientKeys.couples(patientId),
    queryFn: ({ signal }) => listPatientCouples(patientId, signal),
  });
}

/** Episodes (active pregnancy, IVF cycle) a new visit may be linked to. Null id = disabled. */
export function usePatientEpisodes(patientId: string | null) {
  return useQuery({
    queryKey: patientKeys.episodes(patientId ?? ''),
    queryFn: ({ signal }) => listPatientEpisodes(patientId ?? '', signal),
    enabled: Boolean(patientId),
  });
}

export function usePatientMerges(patientId: string) {
  return useQuery({
    queryKey: patientKeys.merges(patientId),
    queryFn: ({ signal }) => listPatientMerges(patientId, signal),
  });
}

export function usePatientAdmissions(patientId: string) {
  const allowed = usePermission(PERMISSIONS.admissionRead);
  return useQuery({
    queryKey: patientKeys.admissions(patientId),
    queryFn: ({ signal }) => listPatientAdmissions(patientId, signal),
    enabled: allowed,
    select: (data) => data.items,
  });
}

/**
 * Critical write for couples, merges and newborn registration: idempotency key, no retry,
 * verification after a lost response. These writes touch several records (a merge moves visits,
 * admissions and clinical records), so every cached query is refreshed afterwards.
 */
export function usePatientCommand<TVars, TData>(options: {
  run: (vars: TVars, idempotencyKey: string) => Promise<TData>;
  onDone?: (data: TData | string | null, vars: TVars) => void;
}) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries();
  const mutation = useCriticalMutation<TVars, TData | string | null>({
    mutationFn: options.run,
    recoverFromOperation: (operation) => Promise.resolve(operation.resourceId ?? null),
    onConfirmed: async (data, vars) => {
      await refresh();
      options.onDone?.(data, vars);
    },
  });
  return {
    ...mutation,
    submit: async (vars: TVars) => {
      const result = await mutation.submit(vars);
      if (result.status === 'rejected' && result.error.kind === 'conflict') await refresh();
      return result;
    },
  };
}
