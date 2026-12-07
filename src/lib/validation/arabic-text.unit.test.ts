import { describe, expect, it } from 'vitest';
import { normalizeArabicName } from './arabic-text';

describe('Arabic name normalization', () => {
  it('unifies alef, yaa and taa marbuta variants and strips diacritics', () => {
    expect(normalizeArabicName('أسماء')).toBe(normalizeArabicName('اسماء'));
    expect(normalizeArabicName('مُنَى')).toBe('مني');
    expect(normalizeArabicName('فاطمة')).toBe('فاطمه');
    expect(normalizeArabicName('  Sara   Ali ')).toBe('sara ali');
  });
});
