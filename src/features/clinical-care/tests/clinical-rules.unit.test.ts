import { describe, expect, it } from 'vitest';
import type { Schemas } from '@/lib/api/schema';
import {
  isInFuture,
  isOverdue,
  minutesUntilNextAssessment,
  nextMilestones,
} from '../utils/clinical-rules';
import { readUiSchema, requiredFields, scoreTotal, validatePayload } from '../utils/form-template';
import { vitalEntryError } from '../utils/vital-limits';
import { formTemplates } from '@/mocks/fixtures/clinical-reference';

const NOW = Date.parse('2026-12-07T07:00:00.000Z');
const dose = (scheduledAt: string | null, status: Schemas['AdministrationStatus'] = 'due') =>
  ({
    id: 'd',
    orderId: 'o',
    scheduledAt,
    status,
    givenAt: null,
    recordedByNameAr: null,
    recordedByNameEn: null,
    reason: null,
    batchRef: null,
    barcodeConfirmed: false,
    usageId: null,
    rowVersion: 1,
  }) satisfies Schemas['MedicationAdministration'];
const times = (patch: Partial<Schemas['CaseTimes']> = {}): Schemas['CaseTimes'] => ({
  inOrAt: null,
  anesthesiaStartAt: null,
  incisionAt: null,
  closureAt: null,
  outOrAt: null,
  ...patch,
});

describe('clinical rules (provisional)', () => {
  it('treats a due dose as overdue only after the window has passed', () => {
    expect(isOverdue(dose('2026-12-07T05:59:00.000Z'), 60, NOW)).toBe(true);
    expect(isOverdue(dose('2026-12-07T06:01:00.000Z'), 60, NOW)).toBe(false);
    expect(isOverdue(dose('2026-12-07T01:00:00.000Z', 'given'), 60, NOW)).toBe(false);
    expect(isOverdue(dose(null), 60, NOW)).toBe(false);
  });

  it('counts down to the next recovery assessment', () => {
    expect(minutesUntilNextAssessment(undefined, 15, NOW)).toBeNull();
    expect(minutesUntilNextAssessment('2026-12-07T06:50:00.000Z', 15, NOW)).toBe(5);
    expect(minutesUntilNextAssessment('2026-12-07T06:30:00.000Z', 15, NOW)).toBe(-15);
  });

  it('tolerates one minute of clock skew for future times', () => {
    expect(isInFuture('2026-12-07T07:00:30.000Z', NOW)).toBe(false);
    expect(isInFuture('2026-12-07T07:02:00.000Z', NOW)).toBe(true);
  });

  it('offers milestones in order and lets anaesthesia start be skipped', () => {
    expect(nextMilestones(times())).toEqual(['inOr']);
    expect(nextMilestones(times({ inOrAt: 'x' }))).toEqual(['anesthesiaStart', 'incision']);
    expect(nextMilestones(times({ inOrAt: 'x', anesthesiaStartAt: 'x' }))).toEqual(['incision']);
    expect(nextMilestones(times({ inOrAt: 'x', incisionAt: 'x' }))).toEqual(['closure']);
    expect(
      nextMilestones(times({ inOrAt: 'x', incisionAt: 'x', closureAt: 'x', outOrAt: 'x' })),
    ).toEqual([]);
  });

  it('checks typed vital values against entry limits only', () => {
    expect(vitalEntryError('pulse', '')).toBeNull();
    expect(vitalEntryError('pulse', '72')).toBeNull();
    expect(vitalEntryError('pulse', '72.5')).toBe('invalid_format');
    expect(vitalEntryError('tempC', '38.4')).toBeNull();
    expect(vitalEntryError('tempC', '50')).toBe('out_of_range');
    expect(vitalEntryError('spo2', 'abc')).toBe('invalid_format');
  });
});

describe('form templates', () => {
  const preAnesthesia = formTemplates.find((t) => t.code === 'pre_anesthesia')!;
  const checklist = formTemplates.find((t) => t.code === 'preop_checklist')!;

  it('reads sections, fields and scores from the uiSchema', () => {
    const ui = readUiSchema(preAnesthesia);
    expect(ui.sections.length).toBeGreaterThan(1);
    expect(ui.fields.asaClass?.widget).toBe('radio');
    expect(ui.scores[0]).toMatchObject({ id: 'elGanzouri', max: 12 });
  });

  it('validates payloads with the precompiled validator and maps error codes', () => {
    expect(requiredFields(checklist)).toContain('identityConfirmed');
    const missing = validatePayload('preop_checklist', 1, {});
    expect(missing.identityConfirmed).toBe('required');
    const ok = validatePayload('preop_checklist', 1, {
      identityConfirmed: true,
      jewelleryDenturesRemoved: true,
      fastingConfirmed: true,
      consentSigned: false,
    });
    expect(ok).toEqual({});
    const badTime = validatePayload('preop_checklist', 1, {
      identityConfirmed: true,
      jewelleryDenturesRemoved: true,
      fastingConfirmed: true,
      consentSigned: true,
      lastOralIntakeAt: 'yesterday',
    });
    expect(badTime.lastOralIntakeAt).toBe('invalid_format');
    expect(validatePayload('unknown_template', 1, {})).toEqual({ _form: 'invalid' });
  });

  it('totals a score only when every item is answered', () => {
    const score = readUiSchema(preAnesthesia).scores[0]!;
    const answers = Object.fromEntries(score.fields.map((f) => [f, 1]));
    expect(scoreTotal(score, answers)).toBe(score.fields.length);
    expect(scoreTotal(score, { ...answers, [score.fields[0]!]: undefined })).toBeNull();
  });
});
