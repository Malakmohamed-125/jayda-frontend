/**
 * Locale-aware formatting. Display time zone is Africa/Cairo (A-13 / D-13); API values are ISO UTC.
 * Latin digits are used for identifiers and times in both languages for unambiguous reading;
 * this is a PROVISIONAL presentation choice pending UI/UX review.
 */
export const HOSPITAL_TIME_ZONE = 'Africa/Cairo';

function locale(language: string): string {
  return language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
}

export function formatDate(iso: string, language: string): string {
  const date = iso.length === 10 ? new Date(`${iso}T00:00:00Z`) : new Date(iso);
  return new Intl.DateTimeFormat(locale(language), {
    timeZone: iso.length === 10 ? 'UTC' : HOSPITAL_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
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
