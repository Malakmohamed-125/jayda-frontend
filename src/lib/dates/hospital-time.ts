import { HOSPITAL_TIME_ZONE } from './format';

/**
 * Conversions between UTC ISO instants and the hospital-local "YYYY-MM-DDTHH:mm" values used by
 * <input type="datetime-local">. Clinical times are always entered in hospital time
 * (Africa/Cairo), whatever the device time zone is.
 */
function offsetMinutes(instant: Date): number {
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
  return Math.round((asUtc - Math.floor(instant.getTime() / 60_000) * 60_000) / 60_000);
}

/** UTC ISO -> "YYYY-MM-DDTHH:mm" in hospital time. */
export function toHospitalLocal(iso: string): string {
  const instant = new Date(iso);
  const local = new Date(instant.getTime() + offsetMinutes(instant) * 60_000);
  return local.toISOString().slice(0, 16);
}

/** "YYYY-MM-DDTHH:mm" in hospital time -> UTC ISO. Returns null for an invalid value. */
export function fromHospitalLocal(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, y, m, d, hh, mm] = match.map(Number) as [number, number, number, number, number, number];
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  if (Number.isNaN(guess.getTime())) return null;
  return new Date(guess.getTime() - offsetMinutes(guess) * 60_000).toISOString();
}

export function nowHospitalLocal(): string {
  return toHospitalLocal(new Date().toISOString());
}
