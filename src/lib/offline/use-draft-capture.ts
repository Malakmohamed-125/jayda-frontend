import { useCallback } from 'react';
import { useSession } from '@/lib/auth/auth-store';
import { saveDraft } from './drafts';
import type { DraftKind } from './offline-db';
import { offlineActions, useOnlineStatus } from './offline-store';

/**
 * For the three approved offline captures only (vitals, item usage, form drafts). Returns
 * whether the browser is offline and a function that keeps a request on this device, under the
 * same idempotency key, to be sent automatically later. A kept draft is NOT a saved record.
 */
export function useDraftCapture(kind: DraftKind, target: Record<string, string>) {
  const online = useOnlineStatus();
  const userId = useSession()?.user.id ?? null;
  const targetKey = JSON.stringify(target);
  const keep = useCallback(
    async (body: unknown, idempotencyKey: string): Promise<void> => {
      if (!userId) throw new Error('No signed-in user');
      await saveDraft({
        id: idempotencyKey,
        kind,
        userId,
        target: JSON.parse(targetKey) as Record<string, string>,
        body,
      });
      await offlineActions.refresh(userId);
    },
    [kind, userId, targetKey],
  );
  return { online, keep, available: userId !== null };
}
