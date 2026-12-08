import { describe, expect, it } from 'vitest';
import { fromHospitalLocal, toHospitalLocal } from './hospital-time';

describe('hospital local time conversions (Africa/Cairo)', () => {
  it('round-trips winter time (UTC+2)', () => {
    expect(toHospitalLocal('2026-12-07T07:00:00.000Z')).toBe('2026-12-07T09:00');
    expect(fromHospitalLocal('2026-12-07T09:00')).toBe('2026-12-07T07:00:00.000Z');
  });
  it('handles summer time (UTC+3)', () => {
    expect(toHospitalLocal('2026-07-01T09:30:00.000Z')).toBe('2026-07-01T12:30');
    expect(fromHospitalLocal('2026-07-01T12:30')).toBe('2026-07-01T09:30:00.000Z');
  });
  it('rejects malformed values', () => {
    expect(fromHospitalLocal('07/12/2026 09:00')).toBeNull();
    expect(fromHospitalLocal('')).toBeNull();
  });
});
