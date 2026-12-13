import type { Schemas } from '@/lib/api/schema';
import { pacuMinutesUntilDue } from '../utils/clinical-rules';
import { useClinicalReference } from './use-clinical-queries';
import { useNow } from './use-now';

/** Minutes until the next PACU assessment for a case, refreshed every 30 seconds. */
export function usePacuDue(record: Schemas['SurgicalCase'] | undefined): number | null {
  const reference = useClinicalReference();
  const now = useNow();
  if (!record) return null;
  return pacuMinutesUntilDue(record, reference.data?.pacuIntervalMinutes ?? 15, now);
}
