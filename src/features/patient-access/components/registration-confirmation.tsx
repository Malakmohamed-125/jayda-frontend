import { CalendarPlus, CheckCircle2, UserPlus, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Ltr } from '@/components/patient/bidi-text';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { useRelatedPersons } from '../hooks/use-patient-queries';
import type { Patient } from '../types/patient.types';
import { patientDisplayName } from '../utils/display';

/** Shown ONLY after the (mock) server confirmed the registration (no optimistic success). */
export function RegistrationConfirmation({
  patient,
  onRegisterAnother,
}: {
  patient: Patient;
  onRegisterAnother: () => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <Card className="border-emerald-200">
      <CardContent className="space-y-4 p-6">
        <div role="status" className="flex items-start gap-3">
          <CheckCircle2 className="text-success size-8 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t('patients.registration.confirmed.title')}
            </h2>
            <p className="mt-1 text-slate-700">{patientDisplayName(patient, i18n.language)}</p>
            <p className="mt-2 text-sm text-slate-600">
              {t('patients.registration.confirmed.description')}{' '}
              <Ltr className="text-xl font-bold text-teal-800" data-testid="registered-mrn">
                {patient.mrn}
              </Ltr>
            </p>
          </div>
        </div>
        <SavedRelatedPersons patientId={patient.id} />
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to={`/patients/${patient.id}`}>
              <UserRound aria-hidden="true" />
              {t('patients.registration.confirmed.viewProfile')}
            </Link>
          </Button>
          <Can permission={PERMISSIONS.appointmentBook}>
            <Button asChild variant="soft">
              <Link to={`/outpatient/book?patientId=${patient.id}`}>
                <CalendarPlus aria-hidden="true" />
                {t('patients.registration.confirmed.book')}
              </Link>
            </Button>
          </Can>
          <Button variant="secondary" onClick={onRegisterAnother}>
            <UserPlus aria-hidden="true" />
            {t('patients.registration.confirmed.another')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** The related persons saved with the registration, read back from the server. */
function SavedRelatedPersons({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  const people = useRelatedPersons(patientId);
  if (!people.data || people.data.length === 0) return null;
  return (
    <div data-testid="registered-related-persons">
      <h3 className="text-sm font-semibold text-slate-800">
        {t('patients.registration.sections.relatedPersons')}
      </h3>
      <ul className="mt-1 space-y-1 text-sm text-slate-700">
        {people.data.map((p) => (
          <li key={p.id}>
            <span className="font-medium">{t(`patients.related.relations.${p.relation}`)}</span>:{' '}
            {p.fullName}
            {p.nationalId ? (
              <>
                {' · '}
                <Ltr>{p.nationalId}</Ltr>
              </>
            ) : null}
            {p.phone ? (
              <>
                {' · '}
                <Ltr>{p.phone}</Ltr>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
