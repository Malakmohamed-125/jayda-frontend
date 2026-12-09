import { describe, expect, it } from 'vitest';
import {
  addDays,
  ageInYears,
  dmyToIso,
  formatDate,
  formatTime,
  hospitalDate,
  isoToDmy,
} from './format';

describe('date utilities (Africa/Cairo)', () => {
  it('computes the hospital calendar date across the UTC boundary', () => {
    expect(hospitalDate(new Date('2026-12-07T22:30:00Z'))).toBe('2026-12-08');
    expect(hospitalDate(new Date('2026-12-07T21:30:00Z'))).toBe('2026-12-07');
  });

  it('formats times in Cairo time with Latin digits in both languages', () => {
    expect(formatTime('2026-12-07T08:00:00Z', 'en')).toBe('10:00');
    expect(formatTime('2026-12-07T08:00:00Z', 'ar')).toMatch(/10:00/);
  });

  it('formats date-only values without shifting the day', () => {
    expect(formatDate('1995-04-12', 'en')).toBe('12/04/1995');
    expect(formatDate('1995-04-12', 'ar')).toBe('12/04/1995');
  });

  it('shows timestamps as the Cairo calendar day, DD/MM/YYYY (CL-01)', () => {
    expect(formatDate('2026-12-07T22:30:00Z', 'ar')).toBe('08/12/2026');
  });

  it('converts between DD/MM/YYYY and ISO, rejecting impossible dates', () => {
    expect(isoToDmy('2026-12-07')).toBe('07/12/2026');
    expect(dmyToIso('07/12/2026')).toBe('2026-12-07');
    expect(dmyToIso('7/2/2026')).toBe('2026-02-07');
    expect(dmyToIso('07-12-2026')).toBe('2026-12-07');
    expect(dmyToIso('31/02/2026')).toBeNull();
    expect(dmyToIso('29/02/2024')).toBe('2024-02-29');
    expect(dmyToIso('12/2026')).toBeNull();
    expect(dmyToIso('2026-12-07')).toBeNull();
    expect(dmyToIso('01/01/1800')).toBeNull();
  });

  it('adds days across month ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it.each([
    ['1995-12-07', '2026-12-07', 31],
    ['1995-12-08', '2026-12-07', 30],
    ['2000-02-29', '2026-02-28', 25],
    ['2026-12-08', '2026-12-07', 0],
  ])('age of %s on %s is %i', (birth, today, age) => {
    expect(ageInYears(birth, today)).toBe(age);
  });
});
