import { HOSPITAL_TIME_ZONE, hospitalDate } from '@/lib/dates/format';

/** Mock server clock. Tests pin it for determinism; dev uses real time. */
let fixedNow: Date | null = null;

export const mockClock = {
  now(): Date {
    return fixedNow ? new Date(fixedNow) : new Date();
  },
  today(): string {
    return hospitalDate(this.now());
  },
  set(date: Date | null): void {
    fixedNow = date;
  },
};

/** Offset (minutes) of Africa/Cairo from UTC at a given instant (handles DST). */
function cairoOffsetMinutes(instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: HOSPITAL_TIME_ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** Convert a hospital-local date + HH:mm into a UTC ISO string. */
export function cairoLocalToUtcIso(date: string, time: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const offset = cairoOffsetMinutes(guess);
  return new Date(guess.getTime() - offset * 60_000).toISOString();
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}
