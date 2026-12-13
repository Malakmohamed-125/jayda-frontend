import { CalendarClock, Stethoscope } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TodayCard, type TodayAction } from '@/components/layout/today-card';
import { usePermission, useSession } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hospitalDate } from '@/lib/dates/format';
import { useAppointmentDay, useMyDay, useQueue } from '../hooks/use-outpatient-queries';

/** Front desk section of the Today page: who is expected, who is waiting, who is done. */
export function FrontDeskToday() {
  const { t } = useTranslation();
  const date = hospitalDate();
  const appointments = useAppointmentDay({ date });
  const queue = useQueue({ date });
  const canBook = usePermission(PERMISSIONS.appointmentBook);
  const canCheckIn = usePermission(PERMISSIONS.queueCheckIn);
  const items = appointments.data ?? [];
  const count = (status: string) => items.filter((a) => a.status === status).length;
  const waiting = (queue.data?.items ?? []).filter(
    (q) => q.state === 'waiting' || q.state === 'called',
  ).length;
  const actions: TodayAction[] = [];
  if (canBook)
    actions.push({ label: t('common.today.actions.book'), to: '/outpatient/book', primary: true });
  if (canCheckIn)
    actions.push({
      label: t('common.today.actions.checkIn'),
      to: '/outpatient/appointments?status=booked',
    });
  actions.push({ label: t('common.today.actions.queue'), to: '/outpatient/queue' });
  return (
    <TodayCard
      testId="today-front-desk"
      icon={CalendarClock}
      title={t('common.today.frontDesk.title')}
      purpose={t('common.today.frontDesk.purpose')}
      isPending={appointments.isPending || queue.isPending}
      error={appointments.error ?? queue.error}
      onRetry={() => {
        void appointments.refetch();
        void queue.refetch();
      }}
      stats={[
        {
          label: t('common.today.frontDesk.expected'),
          value: count('booked'),
          to: '/outpatient/appointments?status=booked',
          tone: 'attention',
        },
        { label: t('common.today.frontDesk.waiting'), value: waiting, to: '/outpatient/queue' },
        {
          label: t('common.today.frontDesk.inConsultation'),
          value: count('in_consultation'),
          to: '/outpatient/appointments?status=in_consultation',
        },
        {
          label: t('common.today.frontDesk.completed'),
          value: count('completed'),
          to: '/outpatient/appointments?status=completed',
        },
      ]}
      actions={actions}
    />
  );
}

/** Doctor section of the Today page: my waiting patients and the next one to see. */
export function DoctorToday() {
  const { t } = useTranslation();
  const session = useSession();
  const isDoctor = Boolean(session?.user.doctorId);
  const day = useMyDay(hospitalDate(), isDoctor);
  if (!isDoctor) return null;
  // My clinic day was removed (10 Dec, Malak): the doctor works from the waiting queue,
  // filtered to their own patients.
  const myQueue = `/outpatient/queue?doctorId=${encodeURIComponent(session?.user.doctorId ?? '')}`;
  const queue = day.data?.queue ?? [];
  const waiting = queue.filter((q) => q.state === 'waiting' || q.state === 'called').length;
  const inConsultation = queue.filter((q) => q.state === 'in_consultation').length;
  const done = queue.filter((q) => q.state === 'done').length;
  return (
    <TodayCard
      testId="today-doctor"
      icon={Stethoscope}
      title={t('common.today.doctor.title')}
      purpose={t('common.today.doctor.purpose')}
      isPending={day.isPending}
      error={day.error}
      onRetry={() => void day.refetch()}
      stats={[
        {
          label: t('common.today.doctor.waiting'),
          value: waiting,
          to: myQueue,
          tone: 'attention',
        },
        {
          label: t('common.today.doctor.inConsultation'),
          value: inConsultation,
          to: myQueue,
        },
        { label: t('common.today.doctor.done'), value: done, to: myQueue },
      ]}
      actions={[{ label: t('common.today.actions.openMyDay'), to: myQueue, primary: true }]}
    />
  );
}
