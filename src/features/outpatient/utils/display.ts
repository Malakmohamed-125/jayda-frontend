import type { BadgeTone } from '@/components/ui/badge';
import type { AppointmentStatus, QueueState } from '../types/outpatient.types';

/** Pick the Arabic or English variant of a bilingual name. */
export function localName(item: { nameAr: string; nameEn: string }, language: string): string {
  return language === 'en' ? item.nameEn : item.nameAr;
}

export function doctorName(
  item:
    | { displayNameAr: string; displayNameEn: string }
    | { doctorNameAr: string; doctorNameEn: string },
  language: string,
): string {
  if ('displayNameAr' in item) return language === 'en' ? item.displayNameEn : item.displayNameAr;
  return language === 'en' ? item.doctorNameEn : item.doctorNameAr;
}

export function clinicName(item: { clinicNameAr: string; clinicNameEn: string }, language: string) {
  return language === 'en' ? item.clinicNameEn : item.clinicNameAr;
}

export function patientName(
  item: { patientNameAr: string; patientNameEn?: string | null },
  language: string,
) {
  return language === 'en' && item.patientNameEn ? item.patientNameEn : item.patientNameAr;
}

export const APPOINTMENT_TONE: Record<AppointmentStatus, BadgeTone> = {
  booked: 'info',
  arrived: 'primary',
  in_consultation: 'warning',
  completed: 'success',
  no_show: 'danger',
  cancelled: 'neutral',
};

export const QUEUE_TONE: Record<QueueState, BadgeTone> = {
  waiting: 'info',
  called: 'warning',
  in_consultation: 'primary',
  done: 'success',
  left: 'neutral',
};

/**
 * Allowed queue moves (PROVISIONAL, A-06). The server enforces the same table; the UI only
 * offers valid next steps.
 */
export const QUEUE_NEXT: Record<QueueState, QueueState[]> = {
  waiting: ['called', 'left'],
  called: ['in_consultation', 'waiting', 'left'],
  in_consultation: ['done'],
  done: [],
  left: [],
};
