import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCriticalMutation } from '@/lib/query/use-critical-mutation';
import { clinicalKeys } from '../api/clinical-query-keys';

/**
 * Every clinical write goes through useCriticalMutation: an idempotency key per attempt,
 * no automatic retry, no optimistic success, and verification after a lost response.
 * On confirmation (or a 409, which means the screen is stale) the given scopes are refetched.
 *
 * Commands here do not need the created resource itself: after verification the screen is
 * refreshed from the server, so the recovered value is only the operation's resource id.
 */
export function useClinicalCommand<TVars, TData>(options: {
  run: (vars: TVars, idempotencyKey: string) => Promise<TData>;
  invalidate: QueryKey[];
  onDone?: (data: TData | string | null, vars: TVars) => void;
}) {
  const queryClient = useQueryClient();
  const refresh = async () => {
    await Promise.all(
      (options.invalidate.length ? options.invalidate : [clinicalKeys.all]).map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  };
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
