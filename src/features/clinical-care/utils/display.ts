import type { BadgeTone } from '@/components/ui/badge';
import type { Schemas } from '@/lib/api/schema';

type S = Schemas;

/** Pick the Arabic or English variant of a bilingual name pair. */
export function bi(
  value: { nameAr?: string | null; nameEn?: string | null } | null | undefined,
  language: string,
): string {
  if (!value) return '';
  return (language === 'en' ? value.nameEn || value.nameAr : value.nameAr || value.nameEn) ?? '';
}

export function patientName(
  p: { patientNameAr: string; patientNameEn?: string | null },
  language: string,
): string {
  return language === 'en' && p.patientNameEn ? p.patientNameEn : p.patientNameAr;
}

export const ADMIN_TONE: Record<S['AdministrationStatus'], BadgeTone> = {
  due: 'info',
  given: 'success',
  held: 'warning',
  refused: 'warning',
  missed: 'danger',
};

export const CASE_TONE: Record<S['SurgicalCase']['status'], BadgeTone> = {
  planned: 'neutral',
  in_or: 'primary',
  in_pacu: 'info',
  done: 'success',
  cancelled: 'danger',
};

export const FORM_TONE: Record<S['FormInstance']['status'], BadgeTone> = {
  draft: 'neutral',
  partially_signed: 'warning',
  signed: 'success',
  superseded: 'neutral',
};

export const SEVERITY_TONE: Record<S['Allergy']['severity'], BadgeTone> = {
  mild: 'warning',
  moderate: 'warning',
  severe: 'danger',
  unknown: 'warning',
};

/** Form field label/option text in the current language. */
export function labelOf(entry: { labelAr: string; labelEn: string }, language: string): string {
  return language === 'en' ? entry.labelEn : entry.labelAr;
}
