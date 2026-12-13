import type { Schemas } from '@/lib/api/schema';
import type { Permission } from '@/lib/auth/permissions';
import { mockClock } from '../clock';
import { db } from '../db';
import type { MockUser } from '../fixtures/users';
import { authorize, problem } from './http-helpers';

export type FieldErrors = Schemas['FieldError'][];

export const now = () => mockClock.now().toISOString();

/** Name stamp of the acting (simulated) user. */
export function actor(user: MockUser) {
  return { nameAr: user.user.displayNameAr, nameEn: user.user.displayNameEn };
}

export function authorizeAny(...permissions: Permission[]): MockUser | Response {
  const auth = authorize();
  if (auth instanceof Response) return auth;
  if (permissions.length && !permissions.some((p) => auth.permissions.includes(p))) {
    return problem(403, 'FORBIDDEN');
  }
  return auth;
}

export function invalid(errors: FieldErrors): Response {
  return problem(400, 'VALIDATION_FAILED', { errors });
}

/** Small request validator for the mock (the real service validates against the contract). */
export class Checker {
  readonly errors: FieldErrors = [];
  private readonly body: Record<string, unknown>;
  /** The body is untrusted input: it is read as a plain record whatever its declared type. */
  constructor(body: object) {
    this.body = body as Record<string, unknown>;
  }
  private value(field: string): unknown {
    return this.body[field];
  }
  text(field: string, { min = 0, max = 10_000, required = false } = {}): this {
    const v = this.value(field);
    if (v === undefined || v === null || v === '') {
      if (required) this.errors.push({ field, code: 'required' });
      return this;
    }
    if (typeof v !== 'string') this.errors.push({ field, code: 'invalid_format' });
    else if (v.trim().length < min) this.errors.push({ field, code: 'too_short' });
    else if (v.length > max) this.errors.push({ field, code: 'too_long' });
    return this;
  }
  number(
    field: string,
    { min = -Infinity, max = Infinity, required = false, integer = false } = {},
  ): this {
    const v = this.value(field);
    if (v === undefined || v === null) {
      if (required) this.errors.push({ field, code: 'required' });
      return this;
    }
    if (typeof v !== 'number' || Number.isNaN(v) || (integer && !Number.isInteger(v)))
      this.errors.push({ field, code: 'invalid_format' });
    else if (v < min || v > max) this.errors.push({ field, code: 'out_of_range' });
    return this;
  }
  oneOf(field: string, values: readonly unknown[], { required = true } = {}): this {
    const v = this.value(field);
    if (v === undefined || v === null) {
      if (required) this.errors.push({ field, code: 'required' });
      return this;
    }
    if (!values.includes(v)) this.errors.push({ field, code: 'invalid' });
    return this;
  }
  dateTime(field: string, { required = false, notFuture = false } = {}): this {
    const v = this.value(field);
    if (v === undefined || v === null) {
      if (required) this.errors.push({ field, code: 'required' });
      return this;
    }
    if (typeof v !== 'string' || Number.isNaN(Date.parse(v)))
      this.errors.push({ field, code: 'invalid_format' });
    else if (notFuture && Date.parse(v) > mockClock.now().getTime() + 5 * 60_000)
      this.errors.push({ field, code: 'out_of_range' });
    return this;
  }
  response(): Response | null {
    return this.errors.length ? invalid(this.errors) : null;
  }
}

/** Request bodies are untrusted: compare with literal `true` at runtime. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isTrue = (value: unknown): boolean => value === true;

export function encounterById(id: string) {
  return db.clinical.encounters.find((e) => e.id === id);
}

/** 404 for unknown encounters, 409 ENCOUNTER_CLOSED for writes into a completed one. */
export function writableEncounter(id: string): Schemas['Encounter'] | Response {
  const encounter = encounterById(id);
  if (!encounter) return problem(404, 'NOT_FOUND');
  if (encounter.status !== 'open') return problem(409, 'ENCOUNTER_CLOSED');
  return encounter;
}

export function patientExists(id: string): boolean {
  return db.patients.some((p) => p.id === id);
}

export function bump<T extends { rowVersion: number }>(record: T, changes: Partial<T>): T {
  Object.assign(record, changes, { rowVersion: record.rowVersion + 1 });
  return record;
}

/** Next clinical id with a prefix (shared counter of the clinical mock data). */
export function nextIdOf(prefix: string): string {
  db.clinical.seq += 1;
  return `${prefix}-${String(db.clinical.seq).padStart(5, '0')}`;
}
