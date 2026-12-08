import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/feedback/page-header';
import { PatientRegistrationForm } from '../components/patient-registration-form';
import { RegistrationConfirmation } from '../components/registration-confirmation';
import type { Patient } from '../types/patient.types';

/** Page composition only (CHK D reference architecture). */
export function PatientRegistrationPage() {
  const { t } = useTranslation();
  const [registered, setRegistered] = useState<Patient | null>(null);
  const [formKey, setFormKey] = useState(0);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={t('patients.registration.title')}
        description={t('patients.registration.description')}
      />
      {registered ? (
        <RegistrationConfirmation
          patient={registered}
          onRegisterAnother={() => {
            setRegistered(null);
            setFormKey((k) => k + 1);
          }}
        />
      ) : (
        <PatientRegistrationForm key={formKey} onRegistered={setRegistered} />
      )}
    </div>
  );
}
