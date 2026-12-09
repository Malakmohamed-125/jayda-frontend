import { BedDouble, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TodayCard, type TodayAction } from '@/components/layout/today-card';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { useAdmissionList, useBeds } from '../hooks/use-admission-queries';

/** In-patient section of the Today page: free beds, beds to turn over, admissions about to leave. */
export function InpatientToday() {
  const { t } = useTranslation();
  const beds = useBeds();
  const pending = useAdmissionList({ status: 'discharge_pending' });
  const canManage = usePermission(PERMISSIONS.admissionManage);
  const list = beds.data ?? [];
  const bedCount = (status: string) => list.filter((b) => b.status === status).length;
  const readyToExit = (pending.data ?? []).filter(
    (a) => a.clinicalClearance !== null && a.financialClearance !== null,
  ).length;
  const actions: TodayAction[] = [];
  if (canManage)
    actions.push({ label: t('common.today.actions.admit'), to: '/admissions/new', primary: true });
  actions.push({ label: t('common.today.actions.bedBoard'), to: '/admissions/beds' });
  actions.push({ label: t('common.today.actions.admissions'), to: '/admissions' });
  return (
    <TodayCard
      testId="today-inpatients"
      icon={BedDouble}
      title={t('common.today.inpatients.title')}
      purpose={t('common.today.inpatients.purpose')}
      isPending={beds.isPending || pending.isPending}
      error={beds.error ?? pending.error}
      onRetry={() => {
        void beds.refetch();
        void pending.refetch();
      }}
      stats={[
        {
          label: t('common.today.inpatients.vacant'),
          value: bedCount('vacant'),
          to: '/admissions/beds',
        },
        {
          label: t('common.today.inpatients.readyToExit'),
          value: readyToExit,
          to: '/admissions',
          tone: 'attention',
        },
        {
          label: t('common.today.inpatients.awaitingExit'),
          value: bedCount('awaiting_exit'),
          to: '/admissions/beds',
        },
        {
          label: t('common.today.inpatients.cleaning'),
          value: bedCount('cleaning'),
          to: '/admissions/beds',
          tone: 'attention',
        },
      ]}
      actions={actions}
    />
  );
}

/**
 * Billing section (simulated Module 5): admissions waiting for financial clearance.
 * Render only for users with `billing.clearance.simulate` and `admission.read`.
 */
export function BillingToday() {
  const { t } = useTranslation();
  const pending = useAdmissionList({ status: 'discharge_pending' });
  const waiting = (pending.data ?? []).filter(
    (a) => a.clinicalClearance !== null && a.financialClearance === null,
  ).length;
  return (
    <TodayCard
      testId="today-billing"
      icon={Wallet}
      title={t('common.today.billing.title')}
      purpose={t('common.today.billing.purpose')}
      isPending={pending.isPending}
      error={pending.error}
      onRetry={() => void pending.refetch()}
      stats={[
        {
          label: t('common.today.billing.waiting'),
          value: waiting,
          to: '/admissions',
          tone: 'attention',
        },
      ]}
      actions={[{ label: t('common.today.actions.admissions'), to: '/admissions', primary: true }]}
    />
  );
}
