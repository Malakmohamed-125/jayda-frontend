import { BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, THead, Td, Th, Tr } from '@/components/ui/table';
import type { Schemas } from '@/lib/api/schema';
import { aldreteTotal, type AldreteItems } from '@/lib/clinical/scores';
import { formatTime } from '@/lib/dates/format';
import { fromHospitalLocal, nowHospitalLocal } from '@/lib/dates/hospital-time';
import { recordPacu } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference, usePacu } from '../hooks/use-clinical-queries';
import { isInFuture, minutesUntilNextAssessment } from '../utils/clinical-rules';
import { ProvisionalNote } from './provisional-note';

const ITEMS: (keyof AldreteItems)[] = [
  'activity',
  'respiration',
  'circulation',
  'consciousness',
  'oxygenSaturation',
];
const VITALS = ['pulse', 'bpSys', 'bpDia', 'spo2', 'rr', 'painScore'] as const;
const LIMIT: Record<(typeof VITALS)[number], number> = {
  pulse: 300,
  bpSys: 300,
  bpDia: 250,
  spo2: 100,
  rr: 100,
  painScore: 10,
};

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Recovery room: Modified Aldrete every N minutes (C-51), discharge threshold from reference data. */
export function PacuPanel({
  record,
  writable,
}: {
  record: Schemas['SurgicalCase'];
  writable: boolean;
}) {
  const { t, i18n } = useTranslation();
  const reference = useClinicalReference();
  const pacu = usePacu(record.id);
  const now = useNow();
  const [scores, setScores] = useState<Partial<AldreteItems>>({});
  const [vitals, setVitals] = useState<Record<(typeof VITALS)[number], string>>({
    pulse: '',
    bpSys: '',
    bpDia: '',
    spo2: '',
    rr: '',
    painScore: '',
  });
  const [at, setAt] = useState(nowHospitalLocal());
  const [error, setError] = useState(false);
  const command = useClinicalCommand({
    run: (body: Schemas['PacuAssessmentCreate'], key) => recordPacu(record.id, body, key),
    invalidate: [clinicalKeys.pacu(record.id)],
    onDone: () => {
      setScores({});
      setVitals({ pulse: '', bpSys: '', bpDia: '', spo2: '', rr: '', painScore: '' });
      setAt(nowHospitalLocal());
    },
  });
  const interval = reference.data?.pacuIntervalMinutes ?? 15;
  const threshold = reference.data?.aldreteDischargeMin ?? 9;
  const rows = [...(pacu.data ?? [])].sort((a, b) => a.assessedAt.localeCompare(b.assessedAt));
  const last = rows.at(-1);
  const due = minutesUntilNextAssessment(last?.assessedAt, interval, now);
  const complete = ITEMS.every((k) => typeof scores[k] === 'number');
  // Grey Save until every Aldrete item is scored, vitals are in range and the time is valid.
  const readiness = (() => {
    const iso = fromHospitalLocal(at);
    const missing =
      ITEMS.filter((k) => typeof scores[k] !== 'number').length +
      VITALS.filter((k) => {
        const raw = vitals[k].trim();
        const n = raw === '' ? null : Number(raw);
        return n !== null && (!Number.isInteger(n) || n < 0 || n > LIMIT[k]);
      }).length +
      (!iso || isInFuture(iso) ? 1 : 0);
    return { ready: missing === 0, missing };
  })();
  const total = complete ? aldreteTotal(scores as AldreteItems) : null;
  const inPacu = record.status === 'in_pacu';
  return (
    <div className="space-y-4" data-testid="pacu-panel">
      <ProvisionalNote assumption="C-51" />
      {inPacu && due !== null ? (
        due <= 0 ? (
          <InlineAlert tone="warning" title={t('clinical.pacu.overdue', { minutes: -due })}>
            <BellRing aria-hidden="true" className="inline size-4" />
          </InlineAlert>
        ) : (
          <p className="text-sm text-slate-600" role="status">
            {t('clinical.pacu.nextIn', { minutes: due })}
          </p>
        )
      ) : null}
      {last ? (
        <p className="text-sm">
          {t('clinical.pacu.latest')}:{' '}
          <Badge
            tone={last.total >= threshold ? 'success' : 'warning'}
          >{`${last.total} / 10`}</Badge>{' '}
          {last.total >= threshold
            ? t('clinical.pacu.meetsThreshold', { min: threshold })
            : t('clinical.pacu.belowThreshold', { min: threshold })}
        </p>
      ) : null}
      {pacu.isPending ? (
        <Skeleton className="h-24" />
      ) : pacu.isError ? (
        <ErrorState error={pacu.error} onRetry={() => void pacu.refetch()} />
      ) : rows.length ? (
        <Table data-testid="pacu-table" scrollLabel={t('clinical.pacu.total')}>
          <THead>
            <Tr>
              <Th>{t('clinical.pacu.time')}</Th>
              {ITEMS.map((k) => (
                <Th key={k}>{t(`clinical.pacu.items.${k}`)}</Th>
              ))}
              <Th>{t('clinical.pacu.total')}</Th>
              <Th>{t('clinical.vitals.measures.pulse')}</Th>
              <Th>{t('clinical.pacu.bp')}</Th>
              <Th>{t('clinical.vitals.measures.spo2')}</Th>
              <Th>{t('clinical.pacu.pain')}</Th>
              {rows.some((r) => r.painIntervention) ? (
                <Th>{t('clinical.pacu.painIntervention')}</Th>
              ) : null}
            </Tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.id}>
                <Td dir="ltr">{formatTime(r.assessedAt, i18n.language)}</Td>
                {ITEMS.map((k) => (
                  <Td key={k}>{r[k]}</Td>
                ))}
                <Td className="font-bold">{r.total}</Td>
                <Td>{r.pulse ?? '—'}</Td>
                <Td dir="ltr">{r.bpSys !== null ? `${r.bpSys}/${r.bpDia ?? '—'}` : '—'}</Td>
                <Td>{r.spo2 ?? '—'}</Td>
                <Td>{r.painScore ?? '—'}</Td>
                {rows.some((x) => x.painIntervention) ? <Td>{r.painIntervention ?? '—'}</Td> : null}
              </Tr>
            ))}
          </TBody>
        </Table>
      ) : (
        <p className="text-sm text-slate-500">{t('clinical.pacu.empty')}</p>
      )}
      {writable && inPacu ? (
        <form
          noValidate
          className="space-y-3 rounded-lg border border-slate-200 p-3"
          data-testid="pacu-form"
          onSubmit={(e) => {
            e.preventDefault();
            const iso = fromHospitalLocal(at);
            const nums = Object.fromEntries(
              VITALS.map((k) => [k, vitals[k].trim() === '' ? null : Number(vitals[k])]),
            ) as Record<(typeof VITALS)[number], number | null>;
            const bad = VITALS.some((k) => {
              const n = nums[k];
              return n !== null && (!Number.isInteger(n) || n < 0 || n > LIMIT[k]);
            });
            if (!complete || !iso || bad || isInFuture(iso)) {
              setError(true);
              return;
            }
            setError(false);
            void command.submit({ ...(scores as AldreteItems), ...nums, assessedAt: iso });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {ITEMS.map((k) => (
              <FormField key={k} label={t(`clinical.pacu.items.${k}`)} required>
                <NativeSelect
                  value={scores[k]?.toString() ?? ''}
                  onChange={(e) =>
                    setScores((s) => ({
                      ...s,
                      [k]: e.target.value === '' ? undefined : Number(e.target.value),
                    }))
                  }
                >
                  <option value="">—</option>
                  {([2, 1, 0] as const).map((n) => (
                    <option key={n} value={n}>
                      {n} · {t(`clinical.pacu.levels.${k}.l${n}`)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            ))}
          </div>
          <p className="text-sm font-semibold" data-testid="aldrete-total">
            {t('clinical.pacu.total')}:{' '}
            <span dir="ltr">{total === null ? '—' : `${total} / 10`}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
            {VITALS.map((k) => (
              <FormField
                key={k}
                label={
                  k === 'painScore' ? t('clinical.pacu.pain') : t(`clinical.vitals.measures.${k}`)
                }
              >
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={vitals[k]}
                  onChange={(e) => setVitals((v) => ({ ...v, [k]: e.target.value }))}
                />
              </FormField>
            ))}
            <FormField label={t('clinical.pacu.time')}>
              <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
            </FormField>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {t('clinical.pacu.invalid')}
            </p>
          ) : null}
          <MutationOutcomeAlert
            outcome={command.outcome}
            onVerify={() => void command.verify()}
            hideKinds={['validation']}
          />
          <div className="flex justify-end">
            <SubmitButton
              {...readiness}
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked}
            >
              {t('clinical.pacu.save')}
            </SubmitButton>
          </div>
        </form>
      ) : null}
    </div>
  );
}
