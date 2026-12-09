import { useCallback, useState } from 'react';
import type { CriticalOutcome } from '@/lib/query/use-critical-mutation';
import type { DraftKind } from './offline-db';
import { useDraftCapture } from './use-draft-capture';

interface CommandLike<TVars> {
  submit: (vars: TVars) => Promise<unknown>;
  reset: () => void;
  currentKey: () => string;
  lastVars: () => TVars | null;
  outcome: CriticalOutcome;
}

/**
 * Adds the approved offline fallback (O-01) to a critical command:
 * - while the browser is offline, `submit` keeps the request on this device instead of sending;
 * - while the outcome of a sent request is unknown, `keepUncertain` keeps it under the SAME
 *   idempotency key, so the later replay is harmless if the server had already applied it.
 * `kept` is true after either, until the next submit; the form must say it is NOT saved yet.
 */
export function useOfflineCommand<TVars>(
  kind: DraftKind,
  target: Record<string, string>,
  command: CommandLike<TVars>,
) {
  const capture = useDraftCapture(kind, target);
  const [kept, setKept] = useState(false);
  const [keepError, setKeepError] = useState(false);
  const { submit: send, reset, currentKey, lastVars, outcome } = command;

  const keep = useCallback(
    async (vars: TVars, key: string): Promise<boolean> => {
      try {
        await capture.keep(vars, key);
        reset();
        setKept(true);
        setKeepError(false);
        return true;
      } catch {
        setKeepError(true);
        return false;
      }
    },
    [capture, reset],
  );

  const submit = useCallback(
    async (vars: TVars): Promise<'sent' | 'kept' | 'failed'> => {
      setKept(false);
      if (!capture.online && capture.available) {
        return (await keep(vars, currentKey())) ? 'kept' : 'failed';
      }
      await send(vars);
      return 'sent';
    },
    [capture.online, capture.available, keep, currentKey, send],
  );

  const keepUncertain = useCallback(async (): Promise<boolean> => {
    const vars = lastVars();
    if (vars === null) return false;
    return keep(vars, currentKey());
  }, [keep, lastVars, currentKey]);

  const canKeepUncertain =
    capture.available && (outcome.state === 'uncertain' || outcome.state === 'verify_failed');

  return {
    submit,
    keepUncertain,
    canKeepUncertain,
    kept,
    keepError,
    online: capture.online,
    dismissKept: () => setKept(false),
  };
}
