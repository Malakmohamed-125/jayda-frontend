import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/feedback/error-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Schemas } from '@/lib/api/schema';
import { vitalFlag } from '@/lib/clinical/vitals';
import { formatDateTime } from '@/lib/dates/format';
import { useClinicalReference, useClinicalSummary } from '../hooks/use-clinical-queries';
import { HISTORY_CONDITIONS } from '../utils/clinical-rules';

/** One-screen overview: active problems, latest vitals (flagged) and the history positives. */
export function SummaryTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t, i18n } = useTranslation();
  const summary = useClinicalSummary(encounter.patientId);
  const reference = useClinicalReference();
  if (summary.isPending) return <Skeleton className="h-48" />;
  if (summary.isError)
    return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />;
  const { problems, latestVitals, latestHistory } = summary.data;
  const ranges = reference.data?.vitalRanges ?? [];
  const active = problems.filter((p) => p.status === 'active');
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="clinical-summary">
      <Card>
        <CardHeader>
          <CardTitle>{t('clinical.problems.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          {active.length === 0 ? (
            <p className="text-sm text-slate-500">{t('clinical.problems.empty')}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {active.map((p) => (
                <li key={p.id} className="flex gap-2">
                  <span dir="ltr" className="font-mono text-slate-500">
                    {p.icd10Code}
                  </span>
                  {p.description}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t('clinical.summary.latestVitals')}</CardTitle>
        </CardHeader>
        <CardContent>
          {!latestVitals ? (
            <p className="text-sm text-slate-500">{t('clinical.vitals.empty')}</p>
          ) : (
            <>
              <p className="mb-2 text-xs text-slate-500">
                {formatDateTime(latestVitals.takenAt, i18n.language)}
              </p>
              <dl className="grid grid-cols-3 gap-2 text-sm">
                {(['tempC', 'pulse', 'bpSys', 'bpDia', 'rr', 'spo2'] as const).map((m) => {
                  const flag = vitalFlag(m, latestVitals[m], ranges);
                  return (
                    <div key={m}>
                      <dt className="text-slate-500">{t(`clinical.vitals.measures.${m}`)}</dt>
                      <dd className={flag ? 'font-bold text-red-700' : 'font-semibold'}>
                        <span dir="ltr">{latestVitals[m] ?? '—'}</span>
                        {flag ? ` (${t(`clinical.vitals.flag.${flag}`)})` : null}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </>
          )}
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t('clinical.history.title')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-sm">
          {!latestHistory ? (
            <span className="text-slate-500">{t('clinical.history.empty')}</span>
          ) : HISTORY_CONDITIONS.filter((c) => latestHistory.conditions[c]).length === 0 ? (
            <span>{t('clinical.history.noPositive')}</span>
          ) : (
            HISTORY_CONDITIONS.filter((c) => latestHistory.conditions[c]).map((c) => (
              <Badge key={c} tone="warning">
                {t(`clinical.history.conditions.${c}`)}
              </Badge>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
