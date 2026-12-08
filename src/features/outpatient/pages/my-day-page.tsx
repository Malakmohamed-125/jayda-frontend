import { Stethoscope } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { PageHeader } from '@/components/feedback/page-header';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { OpenConsultationButton } from '@/features/clinical-care/public';
import { PatientStatusBadges, usePatient } from '@/features/patient-access/public';
import { useSession } from '@/lib/auth/auth-store';
import { ageInYears, formatTime, hospitalDate } from '@/lib/dates/format';
import { FreshnessBar } from '../components/day-filters';
import { QueueEntryActions } from '../components/queue-entry-actions';
import { useMyDay } from '../hooks/use-outpatient-queries';
import type { QueueEntry } from '../types/outpatient.types';
import { APPOINTMENT_TONE, patientName, QUEUE_TONE } from '../utils/display';

/** Patient context for the doctor, with the entry point into the clinical encounter. */
function EncounterContext({ entry }: { entry: QueueEntry | undefined }) {
  const { t, i18n } = useTranslation();
  const patient = usePatient(entry?.patientId ?? '');
  return (
    <Card data-testid="encounter-context">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Stethoscope className="size-5" aria-hidden="true" />
          {t('outpatient.myDay.context')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {!entry ? (
          <p className="text-slate-500">{t('outpatient.myDay.noCurrent')}</p>
        ) : patient.isPending ? (
          <Skeleton className="h-20" />
        ) : patient.data ? (
          <>
            <p className="text-lg font-bold">{patientName(entry, i18n.language)}</p>
            <p>
              <Ltr>{patient.data.mrn}</Ltr> ·{' '}
              {t('patients.search.ageYears', { age: ageInYears(patient.data.birthDate) })} ·{' '}
              {t(`patients.sex.${patient.data.sex}`)}
            </p>
            <PatientStatusBadges
              status={patient.data.status}
              verificationStatus={patient.data.verificationStatus}
            />
            {patient.data.bloodGroup ? (
              <p>
                {t('patients.fields.bloodGroup')}:{' '}
                <bdi dir="ltr" className="font-semibold">
                  {patient.data.bloodGroup}
                </bdi>
              </p>
            ) : null}
            <Button asChild variant="secondary" size="sm">
              <Link to={`/patients/${entry.patientId}`}>{t('outpatient.myDay.openRecord')}</Link>
            </Button>
            {entry.state === 'called' || entry.state === 'in_consultation' ? (
              <OpenConsultationButton queueEntryId={entry.id} />
            ) : null}
          </>
        ) : (
          <ErrorState error={patient.error} />
        )}
      </CardContent>
    </Card>
  );
}

export function MyDayPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const session = useSession();
  const isDoctor = Boolean(session?.user.doctorId);
  const query = useMyDay(hospitalDate(), isDoctor);

  if (!isDoctor) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t('outpatient.myDay.title')} />
        <InlineAlert tone="info" title={t('outpatient.myDay.notDoctor')} />
      </div>
    );
  }

  const current = query.data?.queue.find((e) => e.state === 'in_consultation');
  const activeQueue =
    query.data?.queue.filter((e) => e.state !== 'done' && e.state !== 'left') ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t('outpatient.myDay.title')}
        description={t('outpatient.myDay.description')}
      />
      {query.isPending ? (
        <Skeleton className="h-64" />
      ) : query.isError && !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <FreshnessBar
            updatedAt={query.dataUpdatedAt}
            failed={query.isError}
            fetching={query.isFetching}
            onRefresh={() => void query.refetch()}
          />
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>{t('outpatient.myDay.queue')}</CardTitle>
                </CardHeader>
                <CardContent>
                  {activeQueue.length === 0 ? (
                    <EmptyState title={t('outpatient.queue.empty')} />
                  ) : (
                    <ul className="divide-y divide-slate-100" data-testid="my-queue">
                      {activeQueue.map((entry) => (
                        <li key={entry.id} className="flex flex-wrap items-center gap-3 py-2">
                          <span className="tabular w-8 text-lg font-bold">{entry.queueNo}</span>
                          <span className="font-semibold">{patientName(entry, lang)}</span>
                          <Badge tone={QUEUE_TONE[entry.state]}>
                            {t(`outpatient.queue.states.${entry.state}`)}
                          </Badge>
                          <div className="ms-auto">
                            <QueueEntryActions
                              entry={entry}
                              only={['called', 'in_consultation', 'done']}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>{t('outpatient.myDay.appointments')}</CardTitle>
                </CardHeader>
                <CardContent>
                  {query.data.appointments.length === 0 ? (
                    <EmptyState title={t('outpatient.appointments.empty')} />
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {query.data.appointments.map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                          <span className="tabular font-semibold">
                            {formatTime(a.startsAt, lang)}
                          </span>
                          <span>{patientName(a, lang)}</span>
                          <Badge tone={APPOINTMENT_TONE[a.status]}>
                            {t(`common.appointmentStatus.${a.status}`)}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
            <EncounterContext entry={current} />
          </div>
        </>
      )}
    </div>
  );
}
