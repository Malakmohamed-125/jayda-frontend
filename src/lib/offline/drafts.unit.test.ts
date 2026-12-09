import { ApiError } from '@/lib/api/api-error';
import { decryptJson, encryptJson } from './draft-crypto';
import { registerDraftSender } from './draft-senders';
import { discardDraft, listDrafts, purgeExpiredDrafts, saveDraft, syncDrafts } from './drafts';
import { offlineDb } from './offline-db';

const NOW = new Date('2026-12-07T07:00:00.000Z');

async function keep(id: string, userId = 'u-nurse', kind: 'vitals' | 'form' = 'vitals', at = NOW) {
  return saveDraft({
    id,
    kind,
    userId,
    target: kind === 'form' ? { formId: 'form-1' } : { encounterId: 'enc-1' },
    body: { pulse: 88, id },
    now: at,
  });
}

describe('offline drafts (CC-91)', () => {
  it('encrypts the body at rest and decrypts it back', async () => {
    const { iv, ciphertext } = await encryptJson({ pulse: 88 });
    expect(atob(ciphertext)).not.toContain('88');
    await expect(decryptJson(iv, ciphertext)).resolves.toEqual({ pulse: 88 });
    await keep('k-1');
    const row = await offlineDb().drafts.get('k-1');
    expect(row).toBeDefined();
    expect(JSON.stringify(row)).not.toContain('pulse');
  });

  it('lists only the signed-in user’s drafts, without the clinical values', async () => {
    await keep('k-1', 'u-nurse');
    await keep('k-2', 'u-other');
    const mine = await listDrafts('u-nurse');
    expect(mine.map((d) => d.id)).toEqual(['k-1']);
    expect(mine[0]).not.toHaveProperty('ciphertext');
    await discardDraft('u-nurse', 'k-2'); // not theirs: ignored
    expect(await listDrafts('u-other')).toHaveLength(1);
  });

  it('deletes drafts past the 12-hour retention (O-03)', async () => {
    await keep('old', 'u-nurse', 'vitals', new Date(NOW.getTime() - 13 * 3_600_000));
    await keep('new');
    expect(await purgeExpiredDrafts(NOW)).toBe(1);
    expect((await listDrafts('u-nurse')).map((d) => d.id)).toEqual(['new']);
  });

  it('a newer unsent form draft replaces the older one of the same form (O-05)', async () => {
    await keep('f-1', 'u-nurse', 'form');
    await keep('f-2', 'u-nurse', 'form', new Date(NOW.getTime() + 60_000));
    expect((await listDrafts('u-nurse')).map((d) => d.id)).toEqual(['f-2']);
  });

  it('sends in order with the original idempotency key and deletes confirmed drafts', async () => {
    const sent: { key: string; body: unknown }[] = [];
    registerDraftSender('vitals', (_t, body, key) => {
      sent.push({ key, body });
      return Promise.resolve({});
    });
    await keep('k-1');
    await keep('k-2', 'u-nurse', 'vitals', new Date(NOW.getTime() + 1000));
    await keep('k-3', 'u-other');
    const result = await syncDrafts('u-nurse');
    expect(result).toEqual({ sent: 2, needsReview: 0, stillPending: 0 });
    expect(sent.map((s) => s.key)).toEqual(['k-1', 'k-2']);
    expect(sent[0]?.body).toEqual({ pulse: 88, id: 'k-1' });
    expect(await listDrafts('u-nurse')).toEqual([]);
    expect(await listDrafts('u-other')).toHaveLength(1);
  });

  it('keeps drafts pending on a network failure and stops the run', async () => {
    const calls: string[] = [];
    registerDraftSender('vitals', (_t, _b, key) => {
      calls.push(key);
      return Promise.reject(new ApiError({ kind: 'network', outcomeUnknown: true }));
    });
    await keep('k-1');
    await keep('k-2', 'u-nurse', 'vitals', new Date(NOW.getTime() + 1000));
    const result = await syncDrafts('u-nurse');
    expect(result).toEqual({ sent: 0, needsReview: 0, stillPending: 2 });
    expect(calls).toEqual(['k-1']);
    expect((await listDrafts('u-nurse')).map((d) => d.status)).toEqual(['pending', 'pending']);
  });

  it('holds a refused draft for review and never resends it automatically', async () => {
    let calls = 0;
    registerDraftSender('vitals', () => {
      calls += 1;
      return Promise.reject(
        new ApiError({ kind: 'validation', status: 400, code: 'VALIDATION_FAILED' }),
      );
    });
    await keep('k-1');
    expect(await syncDrafts('u-nurse')).toEqual({ sent: 0, needsReview: 1, stillPending: 0 });
    const [draft] = await listDrafts('u-nurse');
    expect(draft?.status).toBe('needs_review');
    expect(draft?.lastErrorCode).toBe('VALIDATION_FAILED');
    await syncDrafts('u-nurse');
    expect(calls).toBe(1);
  });

  it('resends a draft left "sending" by a closed tab', async () => {
    registerDraftSender('vitals', () => Promise.resolve({}));
    await keep('k-1');
    await offlineDb().drafts.update('k-1', { status: 'sending' });
    expect((await syncDrafts('u-nurse')).sent).toBe(1);
  });

  it('holds an unreadable draft for review instead of blocking the queue', async () => {
    registerDraftSender('vitals', () => Promise.resolve({}));
    await keep('k-1');
    await keep('k-2', 'u-nurse', 'vitals', new Date(NOW.getTime() + 1000));
    await offlineDb().drafts.update('k-1', { ciphertext: btoa('x'.repeat(32)) });
    expect(await syncDrafts('u-nurse')).toEqual({ sent: 1, needsReview: 1, stillPending: 0 });
    expect((await listDrafts('u-nurse'))[0]?.lastErrorCode).toBe('unreadable');
  });
});
