import { describe, expect, it } from 'vitest';
import { checkClinicEligibility } from '../utils/clinic-eligibility';

const TODAY = '2026-12-09';
const gyn = { sex: 'female' as const, maxAgeYears: null };
const andro = { sex: 'male' as const, maxAgeYears: null };
const peds = { sex: null, maxAgeYears: 15 };

describe('clinic eligibility (CL-07, provisional)', () => {
  it('Gynecology accepts women only and Andrology men only', () => {
    const woman = { sex: 'female' as const, birthDate: '1990-01-01' };
    const man = { sex: 'male' as const, birthDate: '1990-01-01' };
    expect(checkClinicEligibility(gyn, woman, TODAY)).toEqual({ ok: true });
    expect(checkClinicEligibility(gyn, man, TODAY)).toEqual({
      ok: false,
      reason: 'sex',
      requiredSex: 'female',
    });
    expect(checkClinicEligibility(andro, man, TODAY)).toEqual({ ok: true });
    expect(checkClinicEligibility(andro, woman, TODAY)).toMatchObject({ ok: false, reason: 'sex' });
  });

  it('Pediatrics accepts patients up to and including 15 years', () => {
    // 15 until the day before the 16th birthday.
    expect(checkClinicEligibility(peds, { sex: 'male', birthDate: '2010-12-10' }, TODAY)).toEqual({
      ok: true,
    });
    expect(checkClinicEligibility(peds, { sex: 'female', birthDate: '2010-12-09' }, TODAY)).toEqual(
      { ok: false, reason: 'age', maxAgeYears: 15, ageYears: 16 },
    );
  });
});
