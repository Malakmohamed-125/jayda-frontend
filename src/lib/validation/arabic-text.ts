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
