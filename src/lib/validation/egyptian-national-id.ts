/**
 * Egyptian 14-digit national ID parsing (FAP B2 Module 1: "derive birth date, age and sex").
 *
 * Layout: C YY MM DD GG SSS S K
 *   C  century (2 = 1900s, 3 = 2000s)    GG governorate code
 *   YYMMDD birth date                     SSSS serial; the 13th digit is odd for male, even for female
 *   K  check digit
 *
 * PROVISIONAL (assumption A-02): the check-digit algorithm is not documented in the approved
 * requirements, so it is NOT validated. The backend remains the authority.
 */
export const GOVERNORATE_CODES = {
  '01': { ar: 'القاهرة', en: 'Cairo' },
  '02': { ar: 'الإسكندرية', en: 'Alexandria' },
  '03': { ar: 'بورسعيد', en: 'Port Said' },
  '04': { ar: 'السويس', en: 'Suez' },
  '11': { ar: 'دمياط', en: 'Damietta' },
  '12': { ar: 'الدقهلية', en: 'Dakahlia' },
  '13': { ar: 'الشرقية', en: 'Sharqia' },
  '14': { ar: 'القليوبية', en: 'Qalyubia' },
  '15': { ar: 'كفر الشيخ', en: 'Kafr El Sheikh' },
  '16': { ar: 'الغربية', en: 'Gharbia' },
  '17': { ar: 'المنوفية', en: 'Monufia' },
  '18': { ar: 'البحيرة', en: 'Beheira' },
  '19': { ar: 'الإسماعيلية', en: 'Ismailia' },
  '21': { ar: 'الجيزة', en: 'Giza' },
  '22': { ar: 'بني سويف', en: 'Beni Suef' },
  '23': { ar: 'الفيوم', en: 'Faiyum' },
  '24': { ar: 'المنيا', en: 'Minya' },
  '25': { ar: 'أسيوط', en: 'Asyut' },
  '26': { ar: 'سوهاج', en: 'Sohag' },
  '27': { ar: 'قنا', en: 'Qena' },
  '28': { ar: 'أسوان', en: 'Aswan' },
  '29': { ar: 'الأقصر', en: 'Luxor' },
  '31': { ar: 'البحر الأحمر', en: 'Red Sea' },
  '32': { ar: 'الوادي الجديد', en: 'New Valley' },
  '33': { ar: 'مطروح', en: 'Matrouh' },
  '34': { ar: 'شمال سيناء', en: 'North Sinai' },
  '35': { ar: 'جنوب سيناء', en: 'South Sinai' },
  '88': { ar: 'خارج الجمهورية', en: 'Born abroad' },
} as const;

export type GovernorateCode = keyof typeof GOVERNORATE_CODES;

export type NationalIdError =
  | 'invalid_length'
  | 'invalid_characters'
  | 'invalid_century'
  | 'invalid_date'
  | 'future_date'
  | 'invalid_governorate';

export interface ParsedNationalId {
  birthDate: string; // YYYY-MM-DD
  sex: 'female' | 'male';
  governorate: GovernorateCode;
}

export type NationalIdResult =
  { ok: true; value: ParsedNationalId } | { ok: false; error: NationalIdError };

/** Convert Arabic-Indic / Eastern Arabic digits to ASCII so pasted IDs validate. */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s-]/g, '');
}

function isRealDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** @param today YYYY-MM-DD in the hospital time zone (injected for deterministic tests). */
export function parseNationalId(raw: string, today: string): NationalIdResult {
  const id = normalizeDigits(raw);
  if (!/^\d+$/.test(id)) return { ok: false, error: 'invalid_characters' };
  if (id.length !== 14) return { ok: false, error: 'invalid_length' };
  const centuryDigit = id[0];
  if (centuryDigit !== '2' && centuryDigit !== '3') return { ok: false, error: 'invalid_century' };
  const year = (centuryDigit === '2' ? 1900 : 2000) + Number(id.slice(1, 3));
  const month = Number(id.slice(3, 5));
  const day = Number(id.slice(5, 7));
  if (!isRealDate(year, month, day)) return { ok: false, error: 'invalid_date' };
  const birthDate = `${String(year)}-${id.slice(3, 5)}-${id.slice(5, 7)}`;
  if (birthDate > today) return { ok: false, error: 'future_date' };
  const governorate = id.slice(7, 9);
  if (!(governorate in GOVERNORATE_CODES)) return { ok: false, error: 'invalid_governorate' };
  const sexDigit = Number(id[12]);
  return {
    ok: true,
    value: {
      birthDate,
      sex: sexDigit % 2 === 1 ? 'male' : 'female',
      governorate: governorate as GovernorateCode,
    },
  };
}
