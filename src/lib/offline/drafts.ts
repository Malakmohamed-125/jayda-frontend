import { toApiError } from '@/lib/api/api-error';
import { env } from '@/lib/env';
import { decryptJson, encryptJson } from './draft-crypto';
import { draftSender } from './draft-senders';
import { offlineDb, type DraftKind, type DraftRecord } from './offline-db';

/** What the UI may show about a draft: never the clinical values themselves. */
export type DraftSummary = Pick<
  DraftRecord,
  'id' | 'kind' | 'target' | 'createdAt' | 'expiresAt' | 'status' | 'attempts' | 'lastErrorCode'
>;

const toSummary = ({ iv: _iv, ciphertext: _c, userId: _u, ...rest }: DraftRecord): DraftSummary =>
  rest;

export async function saveDraft(input: {
  id: string;
  kind: DraftKind;
  userId: string;
  target: Record<string, string>;
  body: unknown;
  now?: Date;
}): Promise<DraftSummary> {
  const now = input.now ?? new Date();
  const { iv, ciphertext } = await encryptJson(input.body);
  const record: DraftRecord = {
    id: input.id,
    kind: input.kind,
    userId: input.userId,
    target: input.target,
    iv,
    ciphertext,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + env.offlineDraftRetentionHours * 3_600_000).toISOString(),
    status: 'pending',
    attempts: 0,
    lastErrorCode: null,
  };
  const db = offlineDb();
  await db.transaction('rw', db.drafts, async () => {
    if (input.kind === 'form') {
      // O-05: a form draft is the whole form, so a newer unsent draft of the same form
      // replaces older unsent ones instead of queueing two saves of the same version.
      const sameTarget = JSON.stringify(input.target);
      await db.drafts
        .where({ userId: input.userId, status: 'pending' })
        .filter((d) => d.kind === 'form' && JSON.stringify(d.target) === sameTarget)
        .delete();
    }
    await db.drafts.put(record);
  });
  return toSummary(record);
}

/** Drafts past their retention are deleted, sent or not (O-03). Returns how many were removed. */
export async function purgeExpiredDrafts(now = new Date()): Promise<number> {
  return offlineDb().drafts.where('expiresAt').below(now.toISOString()).delete();
}

export async function listDrafts(userId: string): Promise<DraftSummary[]> {
  const rows = await offlineDb().drafts.where('userId').equals(userId).toArray();
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(toSummary);
}

export async function discardDraft(userId: string, id: string): Promise<void> {
  const row = await offlineDb().drafts.get(id);
  if (row?.userId === userId) await offlineDb().drafts.delete(id);
}

export interface SyncResult {
  sent: number;
  needsReview: number;
  stillPending: number;
}

/**
 * Sends the user's pending drafts in the order they were taken. A draft is deleted only after
 * the server confirms it. A refusal (validation, conflict, permission) is kept as "needs review"
 * and never retried automatically; a network or server failure leaves it pending.
 */
export async function syncDrafts(userId: string): Promise<SyncResult> {
  const db = offlineDb();
  const result: SyncResult = { sent: 0, needsReview: 0, stillPending: 0 };
  // A draft left "sending" (tab closed mid-request) is sent again: same key, so no duplicate.
  const pending = (
    await db.drafts
      .where('userId')
      .equals(userId)
      .filter((d) => d.status === 'pending' || d.status === 'sending')
      .toArray()
  ).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const [index, draft] of pending.entries()) {
    const sender = draftSender(draft.kind);
    if (!sender) {
      result.stillPending += 1;
      continue;
    }
    await db.drafts.update(draft.id, { status: 'sending', attempts: draft.attempts + 1 });
    let body: unknown;
    try {
      body = await decryptJson(draft.iv, draft.ciphertext);
    } catch {
      // Unreadable on this device (e.g. the device key was cleared): never block the queue.
      await db.drafts.update(draft.id, { status: 'needs_review', lastErrorCode: 'unreadable' });
      result.needsReview += 1;
      continue;
    }
    try {
      await sender(draft.target, body, draft.id);
      await db.drafts.delete(draft.id);
      result.sent += 1;
    } catch (error) {
      const apiError = toApiError(error);
      const transient =
        apiError.retryable ||
        ['network', 'timeout', 'unavailable', 'server'].includes(apiError.kind);
      if (transient) {
        await db.drafts.update(draft.id, { status: 'pending' });
        result.stillPending += pending.length - index;
        // The connection is still not usable: stop and keep the order for the next attempt.
        break;
      }
      await db.drafts.update(draft.id, {
        status: 'needs_review',
        lastErrorCode: apiError.code ?? apiError.kind,
      });
      result.needsReview += 1;
    }
  }
  return result;
}
