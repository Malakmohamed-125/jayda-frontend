import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Ltr } from '@/components/patient/bidi-text';
import { formatDate, formatDateTime } from '@/lib/dates/format';
import type { Patient } from '../types/patient.types';
import { countryName, governorateName } from '../utils/display';

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{children ?? '—'}</dd>
    </div>
  );
}

export function PatientOverview({ patient }: { patient: Patient }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const ltr = (value: string | null | undefined) => (value ? <Ltr>{value}</Ltr> : null);
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Item label={t('patients.fields.nationalId')}>{ltr(patient.nationalId)}</Item>
      <Item label={t('patients.fields.birthDate')}>{formatDate(patient.birthDate, lang)}</Item>
      <Item label={t('patients.fields.nationality')}>{countryName(patient.nationality, lang)}</Item>
      <Item label={t('patients.fields.maritalStatus')}>
        {patient.maritalStatus ? t(`patients.maritalStatus.${patient.maritalStatus}`) : null}
      </Item>
      <Item label={t('patients.fields.bloodGroup')}>
        {/* Proportional font: in monospace the letter O reads like zero. */}
        {patient.bloodGroup ? (
          <Ltr className="font-sans font-semibold">{patient.bloodGroup}</Ltr>
        ) : null}
      </Item>
      <Item label={t('patients.fields.religion')}>{patient.religion}</Item>
      <Item label={t('patients.fields.whatsapp')}>{ltr(patient.whatsapp)}</Item>
      <Item label={t('patients.fields.email')}>{ltr(patient.email)}</Item>
      <Item label={t('patients.fields.governorate')}>
        {governorateName(patient.governorate, lang)}
      </Item>
      <Item label={t('patients.fields.address')}>{patient.address}</Item>
      <Item label={t('patients.fields.occupation')}>{patient.occupation}</Item>
      <Item label={t('patients.fields.referralSource')}>{patient.referralSource}</Item>
      {patient.identifiers.map((identifier) => (
        <Item
          key={`${identifier.system}:${identifier.value}`}
          label={t(`patients.identifierSystems.${identifier.system}`)}
        >
          <Ltr>{identifier.value}</Ltr>
          {identifier.documentImage ? (
            <img
              src={identifier.documentImage}
              alt={t('patients.identifierPhoto.altFor', {
                system: t(`patients.identifierSystems.${identifier.system}`),
              })}
              className="mt-1 block h-24 max-w-[12rem] rounded-md border border-slate-300 object-contain"
            />
          ) : null}
        </Item>
      ))}
      <Item label={t('patients.profile.registeredAt')}>
        {formatDateTime(patient.createdAt, lang)}
      </Item>
      <Item label={t('patients.profile.updatedAt')}>{formatDateTime(patient.updatedAt, lang)}</Item>
    </dl>
  );
}
