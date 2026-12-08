import { AlertTriangle, Baby, BedDouble, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { gestationalWeeks } from '@/lib/clinical/scores';
import { ageInYears, hospitalDate } from '@/lib/dates/format';
import { useClinicalSummary } from '../hooks/use-clinical-queries';
import { SEVERITY_TONE } from '../utils/display';

/**
 * Patient identity and safety banner shown on every clinical screen: name, MRN, age, sex,
 * location and, most prominently, active allergies (FAP B2). "No allergies recorded" is
 * not the same as "no known allergies" and is worded that way on purpose.
 */
export function ClinicalPatientBanner({
  patientId,
  name,
  mrn,
  sex,
  birthDate,
  location,
  extra,
}: {
  patientId: string;
  name: string;
  mrn: string;
  sex: 'male' | 'female';
  birthDate: string;
  location?: string | null;
  extra?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const summary = useClinicalSummary(patientId);
  const allergies = summary.data?.allergies ?? [];
  const pregnancy = summary.data?.activePregnancy;
  return (
    <section
      className="sticky top-0 z-10 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      aria-label={t('clinical.banner.label')}
      data-testid="clinical-patient-banner"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h1 className="text-xl font-bold text-slate-900">{name}</h1>
        <span className="text-sm text-slate-700">
          <Ltr>{mrn}</Ltr> · {t('patients.search.ageYears', { age: ageInYears(birthDate) })} ·{' '}
          {t(`patients.sex.${sex}`)}
        </span>
        {location ? (
          <span className="inline-flex items-center gap-1 text-sm text-slate-700">
            <BedDouble className="size-4" aria-hidden="true" />
            {location}
          </span>
        ) : null}
        {pregnancy?.lmp ? (
          <span className="inline-flex items-center gap-1 text-sm text-slate-700">
            <Baby className="size-4" aria-hidden="true" />
            {t('clinical.banner.gestation', {
              weeks: gestationalWeeks(pregnancy.lmp, hospitalDate()),
            })}
          </span>
        ) : null}
        {extra}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="allergy-banner">
        {summary.isPending ? (
          <Skeleton className="h-6 w-48" />
        ) : summary.isError ? (
          <Badge tone="warning">
            <AlertTriangle aria-hidden="true" />
            {t('clinical.banner.allergiesUnavailable')}
          </Badge>
        ) : allergies.length === 0 ? (
          <Badge tone="neutral">
            <ShieldCheck aria-hidden="true" />
            {t('clinical.banner.noAllergiesRecorded')}
          </Badge>
        ) : (
          <>
            <span className="text-danger text-sm font-bold">{t('clinical.banner.allergies')}:</span>
            {allergies.map((a) => (
              <Badge key={a.id} tone={SEVERITY_TONE[a.severity]}>
                <AlertTriangle aria-hidden="true" />
                {a.substance} ({t(`clinical.allergies.severity.${a.severity}`)})
              </Badge>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
