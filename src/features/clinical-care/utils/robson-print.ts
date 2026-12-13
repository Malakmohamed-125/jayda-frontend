import type { Schemas } from '@/lib/api/schema';

/** The printed sub-group (2a/2b, 4a/4b, 5.1/5.2) from the recorded delivery data. */
export function robsonPrintGroup(d: Schemas['Delivery']): string {
  const g = d.robsonGroup;
  if (g === 2 || g === 4) return `${String(g)}${d.laborOnset === 'pre_labor_cs' ? 'b' : 'a'}`;
  if (g === 5) return d.previousCsCount >= 2 ? '5.2' : '5.1';
  return String(g);
}
