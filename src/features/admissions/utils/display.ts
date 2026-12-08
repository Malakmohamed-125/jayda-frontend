import type { BadgeTone } from '@/components/ui/badge';
import type { Schemas } from '@/lib/api/schema';

type S = Schemas;

/** Arabic or English value with Arabic as the fallback. */
export const bi = (ar: string | null | undefined, en: string | null | undefined, lang: string) =>
  (lang === 'en' ? en : ar) ?? ar ?? '—';

export const BED_STATUSES: S['BedStatus'][] = [
  'vacant',
  'occupied',
  'awaiting_exit',
  'cleaning',
  'out_of_service',
];

export const BED_TONE: Record<S['BedStatus'], BadgeTone> = {
  vacant: 'success',
  occupied: 'info',
  awaiting_exit: 'warning',
  cleaning: 'neutral',
  out_of_service: 'danger',
};

/** Tile colours of the bed board; status is also written as text (never colour alone). */
export const BED_TILE: Record<S['BedStatus'], string> = {
  vacant: 'border-s-4 border-s-emerald-600 bg-white',
  occupied: 'border-s-4 border-s-sky-600 bg-white',
  awaiting_exit: 'border-s-4 border-s-amber-500 bg-white',
  cleaning: 'border-s-4 border-s-slate-500 bg-white',
  out_of_service: 'border-s-4 border-s-rose-600 bg-white',
};

export const ADMISSION_TONE: Record<S['AdmissionStatus'], BadgeTone> = {
  admitted: 'info',
  discharge_pending: 'warning',
  discharged: 'neutral',
};

/** Same label as the clinical encounter's location. */
export function bedText(
  bed: { roomNameAr: string; roomNameEn: string; roomType: S['RoomType'] },
  code: string,
  lang: string,
): string {
  const room = bi(bed.roomNameAr, bed.roomNameEn, lang);
  return bed.roomType === 'shared' || bed.roomType === 'nursery' ? `${room} · ${code}` : room;
}

export const assignmentText = (a: S['BedAssignment'], lang: string) => bedText(a, a.bedCode, lang);
