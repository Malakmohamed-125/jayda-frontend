import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { apiClient, unwrap } from '@/lib/api/api-client';
import { ApiError, toApiError } from '@/lib/api/api-error';
import { newIdempotencyKey } from '@/lib/api/idempotency';
import type { Schemas } from '@/lib/api/schema';

export type CriticalOutcome =
  | { state: 'idle' }
  | { state: 'pending' }
  | { state: 'confirmed' }
  | { state: 'rejected'; error: ApiError }
  | { state: 'uncertain'; error: ApiError }
  | { state: 'verifying' }
  | { state: 'verified_not_applied' }
  | { state: 'verify_failed' };

export type SubmitResult<TData> =
  | { status: 'confirmed'; data: TData }
  | { status: 'rejected'; error: ApiError }
  | { status: 'uncertain'; error: ApiError }
  | { status: 'ignored' };

interface Options<TVars, TData> {
  mutationFn: (vars: TVars, idempotencyKey: string) => Promise<TData>;
  /** Re-read the created/changed resource after a lost response was verified as applied. */
  recoverFromOperation: (operation: Schemas['Operation'], vars: TVars) => Promise<TData>;
  onConfirmed?: (data: TData, vars: TVars) => void | Promise<void>;
}

/**
 * Safe write workflow for clinical/administrative commands (ARCH 22, CHK 12):
 * - one idempotency key per logical attempt, reused when resending after an uncertain outcome;
 * - double submission ignored while pending;
 * - transport failures after sending become "uncertain" and must be VERIFIED before resending;
 * - success is shown only after the server confirms (no optimistic success).
 */
export function useCriticalMutation<TVars, TData>({
  mutationFn,
  recoverFromOperation,
  onConfirmed,
}: Options<TVars, TData>) {
  const keyRef = useRef<string>(newIdempotencyKey());
  const lastVarsRef = useRef<TVars | null>(null);
  const [outcome, setOutcome] = useState<CriticalOutcome>({ state: 'idle' });
  const queryClient = useQueryClient();

  const mutation = useMutation<TData, unknown, TVars>({
    mutationFn: (vars) => mutationFn(vars, keyRef.current),
    retry: 0,
  });

  const confirm = useCallback(
    async (data: TData, vars: TVars) => {
      setOutcome({ state: 'confirmed' });
      keyRef.current = newIdempotencyKey();
      await onConfirmed?.(data, vars);
    },
    [onConfirmed],
  );

  const submit = useCallback(
    async (vars: TVars): Promise<SubmitResult<TData>> => {
      if (mutation.isPending || outcome.state === 'verifying') return { status: 'ignored' };
      if (outcome.state === 'uncertain' || outcome.state === 'verify_failed')
        return { status: 'ignored' };
      lastVarsRef.current = vars;
      setOutcome({ state: 'pending' });
      try {
        const data = await mutation.mutateAsync(vars);
        await confirm(data, vars);
        return { status: 'confirmed', data };
      } catch (error) {
        const apiError = toApiError(error);
        if (apiError.outcomeUnknown) {
          setOutcome({ state: 'uncertain', error: apiError }); // keep the same key
          return { status: 'uncertain', error: apiError };
        }
        setOutcome({ state: 'rejected', error: apiError });
        keyRef.current = newIdempotencyKey();
        return { status: 'rejected', error: apiError };
      }
    },
    [mutation, outcome.state, confirm],
  );

  const verify = useCallback(async () => {
    const vars = lastVarsRef.current;
    if (vars === null) return;
    setOutcome({ state: 'verifying' });
    try {
      const operation = await unwrap(
        apiClient.GET('/v1/operations/{idempotencyKey}', {
          params: { path: { idempotencyKey: keyRef.current } },
        }),
      );
      if (operation.status === 'completed') {
        const data = await recoverFromOperation(operation, vars);
        await confirm(data, vars);
      } else if (operation.status === 'failed') {
        setOutcome({ state: 'verified_not_applied' });
        keyRef.current = newIdempotencyKey();
      } else {
        setOutcome({ state: 'verify_failed' });
      }
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.kind === 'not_found') {
        // Server never received it: safe to resend with the SAME key.
        setOutcome({ state: 'verified_not_applied' });
      } else {
        setOutcome({ state: 'verify_failed' });
      }
    }
  }, [recoverFromOperation, confirm]);

  const reset = useCallback(() => {
    keyRef.current = newIdempotencyKey();
    lastVarsRef.current = null;
    setOutcome({ state: 'idle' });
    mutation.reset();
  }, [mutation]);

  return {
    submit,
    verify,
    reset,
    outcome,
    /**
     * The idempotency key of the current attempt. An approved offline draft keeps this key so
     * that sending it later can never duplicate a request the server already received.
     */
    currentKey: () => keyRef.current,
    /** The request body of the current attempt (null when nothing was submitted). */
    lastVars: () => lastVarsRef.current,
    isPending: outcome.state === 'pending' || outcome.state === 'verifying',
    /** Submitting is blocked until an uncertain outcome has been verified. */
    isBlocked: outcome.state === 'uncertain' || outcome.state === 'verify_failed',
    queryClient,
  };
}
