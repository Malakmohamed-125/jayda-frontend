import type { Schemas } from '@/lib/api/schema';
import { ageInYears } from '@/lib/dates/format';

export type EligibilityResult =
  | { ok: true }
  | { ok: false; reason: 'sex'; requiredSex: Schemas['Sex'] }
  | { ok: false; reason: 'age'; maxAgeYears: number; ageYears: number };

/**
 * Whether a clinic accepts a patient (change log 6 Dec, CL-07): Andrology male only, Gynecology
 * female only, Pediatrics up to and including 15 years. The rules come from the clinic record,
 * so the hospital can change them without a frontend release. The server checks the same rule.
 */
export function checkClinicEligibility(
  eligibility: Schemas['ClinicEligibility'],
  patient: { sex: Schemas['Sex']; birthDate: string },
  today: string,
): EligibilityResult {
  if (eligibility.sex && patient.sex !== eligibility.sex) {
    return { ok: false, reason: 'sex', requiredSex: eligibility.sex };
  }
  if (eligibility.maxAgeYears !== null) {
    const ageYears = ageInYears(patient.birthDate, today);
    if (ageYears > eligibility.maxAgeYears) {
      return { ok: false, reason: 'age', maxAgeYears: eligibility.maxAgeYears, ageYears };
    }
  }
  return { ok: true };
}
