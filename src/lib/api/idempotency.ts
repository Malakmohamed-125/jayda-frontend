/** Stable key for one logical write attempt (FAP B7: idempotency key on every create). */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}
