/** Normalization for Arabic name search/comparison (alef/yaa/taa-marbuta variants, diacritics). */
export function normalizeArabicName(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[ً-ْٰـ]/g, '') // harakat, superscript alef, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Arabic letters (incl. hamza forms, taa marbuta, alef maqsura, tatweel and diacritics) and
 * spaces only: no Latin letters and no digits (change log 6 Dec, CL-03).
 */
export const ARABIC_NAME = /^[\u0621-\u065F\u0670-\u06D3\s]+$/u;
