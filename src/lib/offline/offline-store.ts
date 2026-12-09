import { useEffect, useSyncExternalStore } from 'react';
import { createStore, useStore } from 'zustand';
import { monitoring } from '@/lib/monitoring/monitoring';
import {
  discardDraft,
  listDrafts,
  purgeExpiredDrafts,
  syncDrafts,
  type DraftSummary,
  type SyncResult,
} from './drafts';

interface OfflineState {
  drafts: DraftSummary[];
  syncing: boolean;
  lastSync: SyncResult | null;
}

/** Metadata of the signed-in user's drafts (never the clinical values). In memory only. */
export const offlineStore = createStore<OfflineState>(() => ({
  drafts: [],
  syncing: false,
  lastSync: null,
}));

export const offlineActions = {
  /** Never throws: storage being unavailable must not break the screen (it shows nothing). */
  async refresh(userId: string): Promise<void> {
    try {
      await purgeExpiredDrafts();
      offlineStore.setState({ drafts: await listDrafts(userId) });
    } catch (error) {
      monitoring.captureUnhandled(error);
    }
  },
  async sync(userId: string): Promise<SyncResult | null> {
    if (offlineStore.getState().syncing) return null;
    offlineStore.setState({ syncing: true });
    try {
      const result = await syncDrafts(userId);
      offlineStore.setState({ lastSync: result });
      return result;
    } catch (error) {
      monitoring.captureUnhandled(error);
      return null;
    } finally {
      offlineStore.setState({ syncing: false });
      await offlineActions.refresh(userId);
    }
  },
  async discard(userId: string, id: string): Promise<void> {
    await discardDraft(userId, id);
    offlineStore.setState({ drafts: await listDrafts(userId) });
  },
  clear(): void {
    offlineStore.setState({ drafts: [], syncing: false, lastSync: null });
  },
};

export function useOfflineDrafts<T>(selector: (state: OfflineState) => T): T {
  return useStore(offlineStore, selector);
}

function subscribeOnline(callback: () => void): () => void {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

/** The browser's view of connectivity. "Online" does not prove the server is reachable. */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * Keeps the drafts list current for the signed-in user and sends pending drafts when the
 * browser comes back online, and every 30 seconds while any are pending.
 */
export function useOfflineSync(userId: string | null, onSent: () => void): void {
  const online = useOnlineStatus();
  const pending = useOfflineDrafts((s) => s.drafts.some((d) => d.status === 'pending'));
  useEffect(() => {
    if (!userId) {
      offlineActions.clear();
      return;
    }
    void offlineActions.refresh(userId);
  }, [userId]);
  useEffect(() => {
    if (!userId || !online || !pending) return;
    const run = () =>
      void offlineActions.sync(userId).then((result) => {
        if (result && result.sent > 0) onSent();
      });
    run();
    const timer = window.setInterval(run, 30_000);
    return () => window.clearInterval(timer);
  }, [userId, online, pending, onSent]);
}
