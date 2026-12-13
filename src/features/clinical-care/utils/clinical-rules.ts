import type { Schemas } from '@/lib/api/schema';

export type HistoryCondition = keyof Schemas['HistoryConditions'];

/** The 15 yes/no questions of the paper admission questionnaire, in display order. */
export const HISTORY_CONDITIONS: HistoryCondition[] = [
  'hypertension',
  'diabetes',
  'heartDisease',
  'liverDisease',
  'chestDisease',
  'kidneyDisease',
  'anemia',
  'bleedingTendency',
  'thrombosis',
  'allergy',
  'anesthesiaProblem',
  'pacemaker',
  'contactLenses',
  'dentures',
  'hearingAid',
];

/** True when an ISO instant is more than a minute in the future (clock-skew tolerance). */
export function isInFuture(iso: string, now = Date.now()): boolean {
  return Date.parse(iso) > now + 60_000;
}

/** A due dose is overdue once its scheduled time plus the provisional window (C-31) has passed. */
export function isOverdue(
  dose: Schemas['MedicationAdministration'],
  overdueMinutes: number,
  now = Date.now(),
): boolean {
  return (
    dose.status === 'due' &&
    dose.scheduledAt !== null &&
    Date.parse(dose.scheduledAt) + overdueMinutes * 60_000 < now
  );
}

/** Minutes until the next PACU assessment is due (negative when overdue; C-51). */
export function minutesUntilNextAssessment(
  lastAt: string | undefined,
  intervalMinutes: number,
  now = Date.now(),
): number | null {
  if (!lastAt) return null;
  return Math.round((Date.parse(lastAt) + intervalMinutes * 60_000 - now) / 60_000);
}

type Milestone = Schemas['CaseMilestone'];
export const MILESTONE_ORDER: Milestone[] = [
  'inOr',
  'anesthesiaStart',
  'incision',
  'closure',
  'outOr',
];
export const MILESTONE_TIME: Record<Milestone, keyof Schemas['CaseTimes']> = {
  inOr: 'inOrAt',
  anesthesiaStart: 'anesthesiaStartAt',
  incision: 'incisionAt',
  closure: 'closureAt',
  outOr: 'outOrAt',
};

/** Milestones that may be recorded next; anaesthesia start may be skipped (local anaesthesia). */
export function nextMilestones(times: Schemas['CaseTimes']): Milestone[] {
  const firstOpen = MILESTONE_ORDER.findIndex(
    (m) => m !== 'anesthesiaStart' && times[MILESTONE_TIME[m]] === null,
  );
  const next = MILESTONE_ORDER[firstOpen];
  if (!next) return [];
  return next === 'incision' && times.anesthesiaStartAt === null
    ? ['anesthesiaStart', next]
    : [next];
}

/**
 * PACU reminder for a case in recovery (13 Dec, requirement 8): minutes until the next Aldrete
 * assessment, counted from the latest one, or from leaving the OR when none is recorded yet.
 * Negative when overdue; null when the case is not in recovery.
 */
export function pacuMinutesUntilDue(
  record: Pick<Schemas['SurgicalCase'], 'status' | 'lastPacuAssessedAt' | 'times'>,
  intervalMinutes: number,
  now = Date.now(),
): number | null {
  if (record.status !== 'in_pacu') return null;
  const anchor = record.lastPacuAssessedAt ?? record.times.outOrAt;
  return minutesUntilNextAssessment(anchor ?? undefined, intervalMinutes, now);
}
