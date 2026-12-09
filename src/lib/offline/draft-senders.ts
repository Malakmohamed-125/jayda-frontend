import type { DraftKind } from './offline-db';

/**
 * Each feature registers how a draft of its kind is sent. The sender must reuse the given
 * idempotency key so that a replay of a request the server already received has no effect.
 */
export type DraftSender = (
  target: Record<string, string>,
  body: unknown,
  idempotencyKey: string,
) => Promise<unknown>;

const senders = new Map<DraftKind, DraftSender>();

export function registerDraftSender(kind: DraftKind, sender: DraftSender): void {
  senders.set(kind, sender);
}

export function draftSender(kind: DraftKind): DraftSender | undefined {
  return senders.get(kind);
}
