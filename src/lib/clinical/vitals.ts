import type { Schemas } from '@/lib/api/schema';

export type VitalMeasure = Schemas['VitalMeasure'];
export type VitalFlag = 'low' | 'high';

/**
 * Out-of-range check against the server's PROVISIONAL reference ranges (C-01).
 * This only highlights; it never blocks saving (FAP B2: warnings, not hard blocks).
 */
export function vitalFlag(
  measure: VitalMeasure,
  value: number | null | undefined,
  ranges: Schemas['VitalRange'][],
): VitalFlag | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const range = ranges.find((r) => r.measure === measure);
  if (!range) return null;
  if (range.low !== null && value < range.low) return 'low';
  if (range.high !== null && value > range.high) return 'high';
  return null;
}

export function vitalFlags(
  vital: Partial<Record<VitalMeasure, number | null>>,
  ranges: Schemas['VitalRange'][],
): Partial<Record<VitalMeasure, VitalFlag>> {
  const result: Partial<Record<VitalMeasure, VitalFlag>> = {};
  (Object.keys(vital) as VitalMeasure[]).forEach((measure) => {
    const flag = vitalFlag(measure, vital[measure], ranges);
    if (flag) result[measure] = flag;
  });
  return result;
}

/** True when reference data holds an approved range for the measure (urine output has none yet). */
export function hasRange(measure: VitalMeasure, ranges: Schemas['VitalRange'][]): boolean {
  return ranges.some((r) => r.measure === measure && (r.low !== null || r.high !== null));
}
