import type { Schemas } from '@/lib/api/schema';
import { usePayers } from './use-outpatient-queries';

/** Billing terms and optional episode link of an outpatient visit (requirements 3.3 and 3.4). */
export interface VisitBillingValue {
  contractClientId: string | null;
  priceTierId: string | null;
  payerName: string;
  episode: Schemas['EpisodeRef'] | null;
}

export const emptyVisitBilling: VisitBillingValue = {
  contractClientId: null,
  priceTierId: null,
  payerName: '',
  episode: null,
};

/** Resolves defaults and tells whether a company name is still missing. */
export function useVisitBilling(value: VisitBillingValue) {
  const payers = usePayers();
  const ref = payers.data;
  const contractClientId = value.contractClientId ?? ref?.defaultContractClientId ?? null;
  const priceTierId = value.priceTierId ?? ref?.defaultPriceTierId ?? null;
  const kind = ref?.contractClients.find((c) => c.id === contractClientId)?.kind ?? 'self_pay';
  const needsPayerName = kind !== 'self_pay';
  const payerNameMissing = needsPayerName && value.payerName.trim() === '';
  return {
    ref,
    contractClientId,
    priceTierId,
    needsPayerName,
    payerNameMissing,
    /** The request fields, as the contract names them. */
    body: {
      contractClientId,
      priceTierId,
      payerName: needsPayerName ? value.payerName.trim() : null,
      episode: value.episode,
    },
  };
}
