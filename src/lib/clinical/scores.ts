/** Modified Aldrete score: five items scored 0 to 2 (total 0 to 10). */
export interface AldreteItems {
  activity: number;
  respiration: number;
  circulation: number;
  consciousness: number;
  oxygenSaturation: number;
}

export function aldreteTotal(items: AldreteItems): number {
  return (
    items.activity +
    items.respiration +
    items.circulation +
    items.consciousness +
    items.oxygenSaturation
  );
}

/** Naegele's rule: estimated due date = last menstrual period + 280 days. */
export function eddFromLmp(lmp: string): string {
  const date = new Date(`${lmp}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 280);
  return date.toISOString().slice(0, 10);
}

/** Completed gestational weeks on `onDate` from the LMP. */
export function gestationalWeeks(lmp: string, onDate: string): number {
  const days = (Date.parse(`${onDate}T00:00:00Z`) - Date.parse(`${lmp}T00:00:00Z`)) / 86_400_000;
  return Math.max(0, Math.floor(days / 7));
}
