import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/feedback/page-header';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatTime, hospitalDate } from '@/lib/dates/format';
import { pollIntervals } from '@/lib/query/query-client';
import { OpenConsultationButton } from '@/features/clinical-care/public';
import { ClinicDoctorSelects, FreshnessBar } from '../components/day-filters';
import { QueueEntryActions } from '../components/queue-entry-actions';
import { WalkInDialog } from '../components/walk-in-dialog';
import { useOutpatientReference, useQueue } from '../hooks/use-outpatient-queries';
import { clinicName, doctorName, patientName, QUEUE_TONE } from '../utils/display';

export function QueuePage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [params, setParams] = useSearchParams();
  const clinicId = params.get('clinicId') ?? '';
  const doctorId = params.get('doctorId') ?? '';
  const ref = useOutpatientReference();
  const query = useQueue({
    date: hospitalDate(),
    clinicId: clinicId || undefined,
    doctorId: doctorId || undefined,
  });
  const [walkInOpen, setWalkInOpen] = useState(false);
  const items = query.data?.items ?? [];
  const waiting = items.filter((e) => e.state === 'waiting').length;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t('outpatient.queue.title')}
        description={t('outpatient.queue.description', { seconds: pollIntervals.queue / 1000 })}
        actions={
          <Can permission={PERMISSIONS.queueCheckIn}>
            <Button
              onClick={() => {
                setWalkInOpen(true);
              }}
            >
              <UserPlus aria-hidden="true" />
              {t('outpatient.queue.walkIn.add')}
            </Button>
          </Can>
        }
      />
      <Card className="grid gap-3 p-4 md:grid-cols-2">
        <ClinicDoctorSelects
          clinics={ref.clinics}
          doctors={ref.doctors}
          clinicId={clinicId}
          doctorId={doctorId}
          onChange={(next) => {
            const p = new URLSearchParams();
            if (next.clinicId) p.set('clinicId', next.clinicId);
            if (next.doctorId) p.set('doctorId', next.doctorId);
            setParams(p, { replace: true });
          }}
        />
      </Card>
      {query.isPending ? (
        <Skeleton className="h-64" />
      ) : query.isError && !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2">
            <p role="status" className="text-sm font-semibold text-slate-700">
              {t('outpatient.queue.waitingCount', { count: waiting })}
            </p>
            <FreshnessBar
              updatedAt={query.dataUpdatedAt}
              failed={query.isError}
              fetching={query.isFetching}
              onRefresh={() => void query.refetch()}
            />
          </div>
          {items.length === 0 ? (
            <EmptyState title={t('outpatient.queue.empty')} />
          ) : (
            <div className="overflow-x-auto">
              <Table data-testid="queue-table">
                <THead>
                  <Tr>
                    <Th>{t('outpatient.common.queueNo')}</Th>
                    <Th>{t('outpatient.common.patient')}</Th>
                    <Th>{t('outpatient.common.clinic')}</Th>
                    <Th>{t('outpatient.common.status')}</Th>
                    <Th />
                  </Tr>
                </THead>
                <TBody>
                  {items.map((entry) => (
                    <Tr key={entry.id} data-testid={`queue-${entry.id}`}>
                      <Td className="tabular text-lg font-bold">{entry.queueNo}</Td>
                      <Td>
                        <Link
                          to={`/patients/${entry.patientId}`}
                          className="font-semibold text-teal-800 hover:underline"
                        >
                          {patientName(entry, lang)}
                        </Link>
                        <div className="text-xs text-slate-500">
                          <Ltr>{entry.patientMrn}</Ltr> ·{' '}
                          {t('outpatient.queue.checkedInAt', {
                            time: formatTime(entry.checkedInAt, lang),
                          })}
                          {entry.isWalkIn ? (
                            <Badge tone="neutral" className="ms-1">
                              {t('outpatient.common.walkIn')}
                            </Badge>
                          ) : null}
                        </div>
                      </Td>
                      <Td>
                        {clinicName(entry, lang)}
                        <div className="text-xs text-slate-500">{doctorName(entry, lang)}</div>
                      </Td>
                      <Td>
                        <Badge tone={QUEUE_TONE[entry.state]}>
                          {t(`outpatient.queue.states.${entry.state}`)}
                        </Badge>
                      </Td>
                      <Td>
                        <div className="flex flex-wrap items-start gap-2">
                          <Can permission={PERMISSIONS.queueTransition}>
                            <QueueEntryActions entry={entry} />
                          </Can>
                          {entry.state === 'called' || entry.state === 'in_consultation' ? (
                            <OpenConsultationButton queueEntryId={entry.id} />
                          ) : null}
                        </div>
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </Card>
      )}
      {walkInOpen ? (
        <WalkInDialog
          clinics={ref.clinics}
          doctors={ref.doctors}
          onClose={() => {
            setWalkInOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
