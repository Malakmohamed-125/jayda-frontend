import { useTranslation } from 'react-i18next';
import { Ltr } from '@/components/patient/bidi-text';
import { ageInYears } from '@/lib/dates/format';
import type { Patient } from '../types/patient.types';
import { patientDisplayName } from '../utils/display';
import { PatientStatusBadges } from './patient-status-badges';

/**
 * Persistent identity header (FAP: "patient identity always visible"): name in both scripts,
 * MRN, age/sex and status, so staff can confirm they have the right patient.
 */
export function PatientIdentityBanner({ patient }: { patient: Patient }) {
  const { t, i18n } = useTranslation();
  const other = i18n.language === 'en' ? patient.fullNameAr : patient.fullNameEn;
  return (
    <section
      aria-label={t('patients.fields.mrn')}
      data-testid="patient-identity-banner"
      className="border-primary-border bg-primary-soft flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border p-4"
    >
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          {patientDisplayName(patient, i18n.language)}
        </h1>
        {other ? <p className="text-sm text-slate-600">{other}</p> : null}
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <div>
          <dt className="text-slate-500">{t('patients.fields.mrn')}</dt>
          <dd className="font-bold">
            <Ltr>{patient.mrn}</Ltr>
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">{t('patients.fields.age')}</dt>
          <dd>
            {t('patients.search.ageYears', { age: ageInYears(patient.birthDate) })} ·{' '}
            {t(`patients.sex.${patient.sex}`)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">{t('patients.fields.phone')}</dt>
          <dd>
            <Ltr>{patient.phone}</Ltr>
          </dd>
        </div>
      </dl>
      <div className="ms-auto">
        <PatientStatusBadges
          status={patient.status}
          verificationStatus={patient.verificationStatus}
        />
      </div>
    </section>
  );
}
