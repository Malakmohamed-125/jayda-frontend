/**
 * Robson Ten-Group Classification (WHO 2017 implementation manual), derived from five
 * obstetric variables. The hospital's paper Robson form (PF p.20) uses the same groups.
 * PROVISIONAL use in Jayda (C-41): the derived group is shown for the clinician to confirm.
 */
export interface RobsonInput {
  /** Number of previous births (0 = nulliparous). */
  parity: number;
  previousCsCount: number;
  fetusCount: number;
  presentation: 'cephalic' | 'breech' | 'transverse_oblique';
  gestationalWeeks: number;
  laborOnset: 'spontaneous' | 'induced' | 'pre_labor_cs';
}

export type RobsonGroup = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export function robsonGroup(input: RobsonInput): RobsonGroup {
  const nulliparous = input.parity === 0;
  if (input.fetusCount > 1) return 8;
  if (input.presentation === 'transverse_oblique') return 9;
  if (input.presentation === 'breech') return nulliparous ? 6 : 7;
  if (input.gestationalWeeks < 37) return 10;
  if (input.previousCsCount > 0) return 5;
  if (nulliparous) return input.laborOnset === 'spontaneous' ? 1 : 2;
  return input.laborOnset === 'spontaneous' ? 3 : 4;
}
