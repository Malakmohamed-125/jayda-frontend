/**
 * Locale-aware formatting. Display time zone is Africa/Cairo (A-13 / D-13); API values are ISO UTC.
 * Latin digits are used for identifiers and times in both languages for unambiguous reading;
 * this is a PROVISIONAL presentation choice pending UI/UX review.
 */
export const HOSPITAL_TIME_ZONE = 'Africa/Cairo';

function locale(language: string): string {
  return language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
}

/**
 * Dates are shown DD/MM/YYYY in both languages (CL-01), always left-to-right with Latin digits
 * so a date reads the same on every screen and on paper.
 */
export function formatDate(iso: string, _language?: string): string {
  const day = iso.length === 10 ? iso : hospitalDate(new Date(iso));
  return isoToDmy(day);
}

/** True for a complete calendar date in API form (YYYY-MM-DD), as DateInput emits it. */
export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** "2026-12-07" → "07/12/2026". Returns the input unchanged if it is not a calendar date. */
export function isoToDmy(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : isoDate;
}

/**
 * "07/12/2026" → "2026-12-07". Returns null unless the text is a complete, real calendar date
 * (rejects 31/02/2026). Accepts 1-digit day or month and "-" or "." as separators.
 */
export function dmyToIso(text: string): string | null {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    year < 1900
  )
    return null;
  return date.toISOString().slice(0, 10);
}

export function formatTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    timeZone: HOSPITAL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, language: string): string {
  return `${formatDate(iso, language)} ${formatTime(iso, language)}`;
}

/** Calendar date (YYYY-MM-DD) in the hospital time zone. */
export function hospitalDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: HOSPITAL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return parts; // en-CA formats as YYYY-MM-DD
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole years between a YYYY-MM-DD birth date and a reference calendar date. */
export function ageInYears(birthDate: string, today: string = hospitalDate()): number {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return Math.max(0, age);
}
