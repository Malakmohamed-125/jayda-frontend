import Dexie, { type EntityTable } from 'dexie';

/**
 * Local storage for APPROVED offline capture only (decision 2026-12-09: drafts of vital signs,
 * item usage and clinical form drafts on ward and OR tablets; FAP B5). Payments, refunds, stock
 * adjustments and every other write are never queued.
 *
 * Only metadata needed to list and route a draft is stored in clear text. The request body,
 * which holds clinical data, is encrypted with a per-device AES-GCM key (see draft-crypto.ts).
 */
export type DraftKind = 'vitals' | 'usage' | 'form';
export type DraftStatus = 'pending' | 'sending' | 'needs_review';

export interface DraftRecord {
  /** The idempotency key of the original attempt: replaying it can never create a duplicate. */
  id: string;
  kind: DraftKind;
  /** Owner. Drafts are only listed and sent for the user who created them (shared tablets). */
  userId: string;
  /** Routing ids for the sender (no names, no clinical values). */
  target: Record<string, string>;
  /**
   * Encrypted JSON body, base64. Stored as text rather than binary so that every IndexedDB
   * implementation and Dexie's partial updates copy it unchanged.
   */
  iv: string;
  ciphertext: string;
  createdAt: string;
  expiresAt: string;
  status: DraftStatus;
  attempts: number;
  /** Machine-readable reason when the server refused the draft (needs a person to review). */
  lastErrorCode: string | null;
}

export interface DeviceKeyRecord {
  id: 'device';
  key: CryptoKey;
}

export class OfflineDb extends Dexie {
  drafts!: EntityTable<DraftRecord, 'id'>;
  keys!: EntityTable<DeviceKeyRecord, 'id'>;

  constructor(name = 'jayda-offline') {
    super(name);
    this.version(1).stores({
      drafts: 'id, userId, [userId+status], expiresAt',
      keys: 'id',
    });
  }
}

let instance: OfflineDb | null = null;

export function offlineDb(): OfflineDb {
  instance ??= new OfflineDb();
  return instance;
}

/** Tests only: start from an empty database. */
export async function resetOfflineDbForTests(): Promise<void> {
  if (instance) {
    instance.close();
    await instance.delete();
  }
  instance = new OfflineDb();
}
