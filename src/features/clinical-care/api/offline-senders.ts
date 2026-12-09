import { registerDraftSender } from '@/lib/offline/draft-senders';
import type { Schemas } from '@/lib/api/schema';
import { recordUsage, recordVitals, saveFormDraft } from './clinical.api';

type S = Schemas;

/**
 * How the three approved offline captures (O-01) are sent once the connection returns. Each
 * replay reuses the draft's idempotency key; a form draft also carries its rowVersion, so a
 * draft overtaken by a newer save gets a 409 and is held for review instead of overwriting.
 */
export function registerClinicalDraftSenders(): void {
  registerDraftSender('vitals', (target, body, key) =>
    recordVitals(required(target, 'encounterId'), body as S['VitalCreate'], key),
  );
  registerDraftSender('usage', (_target, body, key) => recordUsage(body as S['UsageCreate'], key));
  registerDraftSender('form', (target, body, key) =>
    saveFormDraft(required(target, 'formId'), body as S['FormDraftSave'], key),
  );
}

function required(target: Record<string, string>, name: string): string {
  const value = target[name];
  if (!value) throw new Error(`Offline draft is missing ${name}`);
  return value;
}
