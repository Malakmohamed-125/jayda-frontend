import type { Schemas } from '@/lib/api/schema';

export type EntryMeasure = Exclude<keyof Schemas['VitalCreate'], 'takenAt' | 'context'>;

/**
 * Entry limits for typing errors only (the same limits the provisional contract validates).
 * Clinical normal ranges are different: they come from the server reference data (C-01).
 */
export const VITAL_ENTRY: Record<
  EntryMeasure,
  { min: number; max: number; integer: boolean; unit: string }
> = {
  tempC: { min: 25, max: 45, integer: false, unit: '°C' },
  pulse: { min: 0, max: 300, integer: true, unit: '/min' },
  bpSys: { min: 0, max: 300, integer: true, unit: 'mmHg' },
  bpDia: { min: 0, max: 250, integer: true, unit: 'mmHg' },
  rr: { min: 0, max: 100, integer: true, unit: '/min' },
  spo2: { min: 0, max: 100, integer: true, unit: '%' },
  urineMl: { min: 0, max: 10000, integer: true, unit: 'ml' },
};

export const ENTRY_MEASURES = Object.keys(VITAL_ENTRY) as EntryMeasure[];

/** Returns an error code for one typed value, or null when it is acceptable or empty. */
export function vitalEntryError(measure: EntryMeasure, raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const n = Number(trimmed);
  const limit = VITAL_ENTRY[measure];
  if (!Number.isFinite(n)) return 'invalid_format';
  if (limit.integer && !Number.isInteger(n)) return 'invalid_format';
  if (n < limit.min || n > limit.max) return 'out_of_range';
  return null;
}
