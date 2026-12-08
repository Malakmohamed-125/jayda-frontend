import { useQueryClient } from '@tanstack/react-query';
import { useCriticalMutation } from '@/lib/query/use-critical-mutation';

/**
 * Every admission write uses the critical-write path: idempotency key, no automatic retry,
 * verification after a lost response. An admission write changes beds, visits and the clinical
 * encounter's location, so all cached queries are refreshed afterwards (and after a 409).
 */
export function useAdmissionCommand<TVars, TData>(options: {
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
