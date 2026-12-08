import { CalendarPlus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/feedback/page-header';
import { Ltr } from '@/components/patient/bidi-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { usePermission } from '@/lib/auth/auth-store';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatTime, hospitalDate } from '@/lib/dates/format';
import {
  AppointmentDetailsDialog,
  CancelDialog,
  CheckInDialog,
  NoShowDialog,
  RescheduleDialog,
} from '../components/appointment-dialogs';
import { ClinicDoctorSelects, DateNavigator, FreshnessBar } from '../components/day-filters';
import { useAppointmentDay, useOutpatientReference } from '../hooks/use-outpatient-queries';
import type { Appointment, AppointmentStatus } from '../types/outpatient.types';
import { APPOINTMENT_TONE, doctorName, patientName } from '../utils/display';

const STATUSES: AppointmentStatus[] = [
  'booked',
  'arrived',
  'in_consultation',
  'completed',
  'no_show',
  'cancelled',
];
type Action = 'checkIn' | 'cancel' | 'reschedule' | 'noShow' | 'details';

export function AppointmentsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const statusId = useId();
  const [params, setParams] = useSearchParams();
  const dateParam = params.get('date') ?? '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : hospitalDate();
  const clinicId = params.get('clinicId') ?? '';
  const doctorId = params.get('doctorId') ?? '';
  const status = STATUSES.find((s) => s === params.get('status'));
  const ref = useOutpatientReference();
  const query = useAppointmentDay({
    date,
    clinicId: clinicId || undefined,
    doctorId: doctorId || undefined,
    status,
  });
  const [action, setAction] = useState<{ kind: Action; appointment: Appointment } | null>(null);
  const can = {
    checkIn: usePermission(PERMISSIONS.queueCheckIn),
    cancel: usePermission(PERMISSIONS.appointmentCancel),
    reschedule: usePermission(PERMISSIONS.appointmentReschedule),
  };
  const isToday = date === hospitalDate();

  const update = (patch: Record<string, string | undefined>) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );
  };
  const close = () => {
    setAction(null);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={t('outpatient.appointments.title')}
        description={t('outpatient.appointments.description')}
        actions={
          <Can permission={PERMISSIONS.appointmentBook}>
            <Button asChild>
              <Link to="/outpatient/book">
                <CalendarPlus aria-hidden="true" />
                {t('common.nav.book')}
              </Link>
            </Button>
          </Can>
        }
      />
      <Card className="grid gap-3 p-4 md:grid-cols-[auto_1fr_1fr_1fr]">
        <DateNavigator date={date} onChange={(d) => update({ date: d })} />
        <ClinicDoctorSelects
          clinics={ref.clinics}
          doctors={ref.doctors}
          clinicId={clinicId}
          doctorId={doctorId}
          onChange={(next) => update(next)}
        />
        <div>
          <Label htmlFor={statusId}>{t('outpatient.common.status')}</Label>
          <NativeSelect
            id={statusId}
            className="mt-1"
            value={status ?? ''}
            onChange={(e) => update({ status: e.target.value || undefined })}
          >
            <option value="">{t('outpatient.common.allStatuses')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`common.appointmentStatus.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </Card>

      {query.isPending ? (
        <Skeleton className="h-64" />
      ) : query.isError && !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2">
            <p role="status" className="text-sm text-slate-600">
              {t('outpatient.appointments.count', { count: query.data.length })}
            </p>
            <FreshnessBar
              updatedAt={query.dataUpdatedAt}
              failed={query.isError}
              fetching={query.isFetching}
              onRefresh={() => void query.refetch()}
            />
          </div>
          {query.data.length === 0 ? (
            <EmptyState title={t('outpatient.appointments.empty')} />
          ) : (
            <div className="overflow-x-auto">
              <Table data-testid="appointments-table">
                <THead>
                  <Tr>
                    <Th>{t('outpatient.common.time')}</Th>
                    <Th>{t('outpatient.common.patient')}</Th>
                    <Th>{t('outpatient.common.doctor')}</Th>
                    <Th>{t('outpatient.common.status')}</Th>
                    <Th>{t('outpatient.common.queueNo')}</Th>
                    <Th />
                  </Tr>
                </THead>
                <TBody>
                  {query.data.map((a) => {
                    const name = patientName(a, lang);
                    const label = (key: Action) =>
                      `${t(`outpatient.appointments.actions.${key}`)}: ${name}`;
                    return (
                      <Tr key={a.id} data-testid={`appointment-${a.id}`}>
                        <Td className="tabular font-semibold">{formatTime(a.startsAt, lang)}</Td>
                        <Td>
                          <Link
                            to={`/patients/${a.patientId}`}
                            className="font-semibold text-teal-800 hover:underline"
                          >
                            {name}
                          </Link>
                          <div className="text-xs text-slate-500">
                            <Ltr>{a.patientMrn}</Ltr>
                            {a.isOverbook ? (
                              <Badge tone="warning" className="ms-1">
                                {t('outpatient.common.overbook')}
                              </Badge>
                            ) : null}
                          </div>
                        </Td>
                        <Td>{doctorName(a, lang)}</Td>
                        <Td>
                          <Badge tone={APPOINTMENT_TONE[a.status]}>
                            {t(`common.appointmentStatus.${a.status}`)}
                          </Badge>
                        </Td>
                        <Td className="tabular">{a.queueNo ?? '—'}</Td>
                        <Td>
                          <div className="flex flex-wrap justify-end gap-1">
                            {a.status === 'booked' && isToday && can.checkIn ? (
                              <Button
                                size="sm"
                                aria-label={label('checkIn')}
                                onClick={() => setAction({ kind: 'checkIn', appointment: a })}
                              >
                                {t('outpatient.appointments.actions.checkIn')}
                              </Button>
                            ) : null}
                            {a.status === 'booked' && can.reschedule ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                aria-label={label('reschedule')}
                                onClick={() => setAction({ kind: 'reschedule', appointment: a })}
                              >
                                {t('outpatient.appointments.actions.reschedule')}
                              </Button>
                            ) : null}
                            {a.status === 'booked' && can.cancel ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={label('cancel')}
                                onClick={() => setAction({ kind: 'cancel', appointment: a })}
                              >
                                {t('outpatient.appointments.actions.cancel')}
                              </Button>
                            ) : null}
                            {a.status === 'booked' &&
                            can.cancel &&
                            a.startsAt < new Date().toISOString() ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={label('noShow')}
                                onClick={() => setAction({ kind: 'noShow', appointment: a })}
                              >
                                {t('outpatient.appointments.actions.noShow')}
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={label('details')}
                              onClick={() => setAction({ kind: 'details', appointment: a })}
                            >
                              {t('outpatient.appointments.actions.details')}
                            </Button>
                          </div>
                        </Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </Table>
            </div>
          )}
        </Card>
      )}

      {action?.kind === 'checkIn' ? (
        <CheckInDialog appointment={action.appointment} onClose={close} />
      ) : null}
      {action?.kind === 'cancel' ? (
        <CancelDialog appointment={action.appointment} onClose={close} />
      ) : null}
      {action?.kind === 'noShow' ? (
        <NoShowDialog appointment={action.appointment} onClose={close} />
      ) : null}
      {action?.kind === 'reschedule' ? (
        <RescheduleDialog appointment={action.appointment} onClose={close} />
      ) : null}
      {action?.kind === 'details' ? (
        <AppointmentDetailsDialog appointmentId={action.appointment.id} onClose={close} />
      ) : null}
    </div>
  );
}
