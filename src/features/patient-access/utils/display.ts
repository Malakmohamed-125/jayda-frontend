import { GOVERNORATE_CODES, type GovernorateCode } from '@/lib/validation/egyptian-national-id';

export function patientDisplayName(
  p: { fullNameAr: string; fullNameEn?: string | null },
  language: string,
): string {
  return language === 'en' && p.fullNameEn ? p.fullNameEn : p.fullNameAr;
}

export function governorateName(code: string | null | undefined, language: string): string | null {
  if (!code || !(code in GOVERNORATE_CODES)) return null;
  const entry = GOVERNORATE_CODES[code as GovernorateCode];
  return language === 'ar' ? entry.ar : entry.en;
}

/** Localized country names from the platform (no hardcoded translations). */
export function countryName(code: string, language: string): string {
  try {
    return new Intl.DisplayNames([language], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Show only the last 4 digits of a national ID in lists (privacy, A-04). */
export function maskNationalId(last4: string | null | undefined): string | null {
  return last4 ? `••••••••••${last4}` : null;
}
