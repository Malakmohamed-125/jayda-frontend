import { describe, expect, it } from 'vitest';
import { normalizeDigits, parseNationalId } from './egyptian-national-id';

const TODAY = '2026-12-07';

describe('Egyptian national ID parsing (PROVISIONAL, A-02)', () => {
  it('derives birth date, sex and governorate', () => {
    expect(parseNationalId('29504120102248', TODAY)).toEqual({
      ok: true,
      value: { birthDate: '1995-04-12', sex: 'female', governorate: '01' },
    });
    expect(parseNationalId('30101012101234', TODAY)).toMatchObject({
      ok: true,
      value: { birthDate: '2001-01-01', sex: 'male', governorate: '21' },
    });
  });

  it('accepts Arabic-Indic digits and separators', () => {
    expect(normalizeDigits('٢٩٥٠٤١٢٠١٠٢٢٤٨')).toBe('29504120102248');
    expect(parseNationalId('2950 4120-102248', TODAY).ok).toBe(true);
  });

  it.each([
    ['2950412010224', 'invalid_length'],
    ['2950412010224X', 'invalid_characters'],
    ['19504120102248', 'invalid_century'],
    ['29502300102248', 'invalid_date'],
    ['29513120102248', 'invalid_date'],
    ['32701010102248', 'future_date'],
    ['29504129902248', 'invalid_governorate'],
  ])('rejects %s (%s)', (value, error) => {
    expect(parseNationalId(value, TODAY)).toEqual({ ok: false, error });
  });

  it('handles leap days', () => {
    expect(parseNationalId('30002290102248', TODAY).ok).toBe(true);
    expect(parseNationalId('30102290102248', TODAY)).toEqual({ ok: false, error: 'invalid_date' });
  });
});
