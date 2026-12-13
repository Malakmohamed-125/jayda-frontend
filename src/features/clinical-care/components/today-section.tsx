import { HeartPulse } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TodayCard } from '@/components/layout/today-card';
import { hospitalDate } from '@/lib/dates/format';
import { useCases, useEncounterList, useOrderWorklist } from '../hooks/use-clinical-queries';
import { PacuOverdueList } from './pacu-reminder';

/** Clinical section of the Today page: in-patients under care, critical results, today's OR list. */
export function ClinicalToday() {
  const { t } = useTranslation();
  const encounters = useEncounterList({ status: 'open' });
  const critical = useOrderWorklist({ criticalUnacknowledged: true });
  const cases = useCases({ date: hospitalDate() });
  // Recovery reminders for any case still in PACU, whatever day it was planned (13 Dec).
  const inPacu = useCases({ status: 'in_pacu' });
  const inpatients = (encounters.data ?? []).filter((e) => e.encounterType !== 'outpatient').length;
  const all = [encounters, critical, cases, inPacu];
  return (
    <TodayCard
      testId="today-clinical"
      icon={HeartPulse}
      title={t('common.today.clinical.title')}
      purpose={t('common.today.clinical.purpose')}
      isPending={all.some((q) => q.isPending)}
      error={all.find((q) => q.isError)?.error ?? null}
      onRetry={() => all.forEach((q) => void q.refetch())}
      stats={[
        { label: t('common.today.clinical.inpatients'), value: inpatients, to: '/clinical/ward' },
        {
          label: t('common.today.clinical.critical'),
          value: (critical.data ?? []).length,
          to: '/clinical/results',
          tone: 'attention',
        },
        {
          label: t('common.today.clinical.orCases'),
          value: (cases.data ?? []).length,
          to: '/clinical/or',
        },
      ]}
      actions={[
        { label: t('common.today.actions.ward'), to: '/clinical/ward', primary: true },
        { label: t('common.today.actions.results'), to: '/clinical/results' },
        // Not in the sidebar since 9 Dec: the OR board opens from here.
        { label: t('common.today.actions.surgery'), to: '/clinical/or' },
      ]}
    >
      <PacuOverdueList cases={inPacu.data ?? []} />
    </TodayCard>
  );
}
