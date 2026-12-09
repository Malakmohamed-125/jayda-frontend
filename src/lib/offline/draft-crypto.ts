import { offlineDb } from './offline-db';

/**
 * Encrypts draft bodies at rest with AES-GCM 256. The key is generated on the device as
 * NON-EXTRACTABLE and stored in IndexedDB, so script code can use it but cannot read it out.
 *
 * PROVISIONAL (O-02): this protects against casual inspection of the browser's files, not
 * against someone who controls the unlocked device. Device encryption, screen lock and device
 * management remain hospital policy and must be approved before real patient use.
 */
async function deviceKey(): Promise<CryptoKey> {
  const db = offlineDb();
  const existing = await db.keys.get('device');
  if (existing) return existing.key;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  await db.keys.put({ id: 'device', key });
  return key;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function encryptJson(value: unknown): Promise<{ iv: string; ciphertext: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(value));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deviceKey(), data);
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

export async function decryptJson(iv: string, ciphertext: string): Promise<unknown> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(iv) },
    await deviceKey(),
    fromBase64(ciphertext),
  );
  return JSON.parse(new TextDecoder().decode(plain)) as unknown;
}
