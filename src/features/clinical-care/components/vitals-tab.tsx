import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import {
  KeepOnDeviceButton,
  OfflineCaptureNotice,
} from '@/components/feedback/offline-capture-notice';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, THead, Td, Th, Tr } from '@/components/ui/table';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hasRange, vitalFlag, type VitalMeasure } from '@/lib/clinical/vitals';
import { formatDateTime } from '@/lib/dates/format';
import { fromHospitalLocal, nowHospitalLocal } from '@/lib/dates/hospital-time';
import { useOfflineCommand } from '@/lib/offline/use-offline-command';
import { recordVitals } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useClinicalReference, useVitals } from '../hooks/use-clinical-queries';
import { isInFuture } from '../utils/clinical-rules';
import { useFieldErrorText } from '../utils/form-errors';
import {
  ENTRY_MEASURES,
  VITAL_ENTRY,
  vitalEntryError,
  type EntryMeasure,
} from '../utils/vital-limits';
import { ProvisionalNote } from './provisional-note';
import { VitalsTrend } from './vitals-trend';

type Ranges = Schemas['VitalRange'][];
type Values = Record<EntryMeasure, string>;
const EMPTY: Values = { tempC: '', pulse: '', bpSys: '', bpDia: '', rr: '', spo2: '', urineMl: '' };

function FlagBadge({ flag }: { flag: 'low' | 'high' | null }) {
  const { t } = useTranslation();
  if (!flag) return null;
  return (
    <Badge tone="danger" data-testid="vital-flag">
      <AlertTriangle aria-hidden="true" className="size-3" />
      {t(`clinical.vitals.flag.${flag}`)}
    </Badge>
  );
}

/** Shown when reference data has no approved range, so the value is not checked. */
function NoRange() {
  const { t } = useTranslation();
  return (
    <span className="text-xs font-normal text-amber-800" data-testid="no-range">
      {t('clinical.vitals.noRange')}
    </span>
  );
}

function defaultContext(type: Schemas['EncounterType']): Schemas['VitalContext'] {
  return type === 'outpatient' ? 'clinic' : 'ward';
}

function VitalsForm({ encounter, ranges }: { encounter: Schemas['Encounter']; ranges: Ranges }) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const [values, setValues] = useState<Values>(EMPTY);
  const [takenAt, setTakenAt] = useState(nowHospitalLocal());
  const [context, setContext] = useState<Schemas['VitalContext']>(
    defaultContext(encounter.encounterType),
  );
  const [errors, setErrors] = useState<Partial<Record<EntryMeasure | 'takenAt' | 'form', string>>>(
    {},
  );
  const command = useClinicalCommand({
    run: (body: Schemas['VitalCreate'], key) => recordVitals(encounter.id, body, key),
    invalidate: [clinicalKeys.patient(encounter.patientId)],
    onDone: () => clear(),
  });
  const offline = useOfflineCommand('vitals', { encounterId: encounter.id }, command);
  function clear() {
    setValues(EMPTY);
    setTakenAt(nowHospitalLocal());
  }

  const findErrors = () => {
    const next: typeof errors = {};
    ENTRY_MEASURES.forEach((m) => {
      const code = vitalEntryError(m, values[m]);
      if (code) next[m] = code;
    });
    const iso = fromHospitalLocal(takenAt);
    if (!iso) next.takenAt = 'invalid_format';
    else if (isInFuture(iso)) next.takenAt = 'out_of_range';
    if (ENTRY_MEASURES.every((m) => values[m].trim() === '')) next.form = 'atLeastOne';
    if ((values.bpSys.trim() === '') !== (values.bpDia.trim() === ''))
      next[values.bpSys.trim() === '' ? 'bpSys' : 'bpDia'] = 'required';
    if (
      !next.bpSys &&
      !next.bpDia &&
      values.bpSys &&
      values.bpDia &&
      Number(values.bpDia) >= Number(values.bpSys)
    )
      next.bpDia = 'mismatch';
    return next;
  };
  const readiness = formReadiness(findErrors());
  const validate = () => {
    const next = findErrors();
    setErrors(next);
    return Object.keys(next).length === 0 ? fromHospitalLocal(takenAt) : null;
  };

  const set = (m: EntryMeasure, v: string) => setValues((prev) => ({ ...prev, [m]: v }));

  return (
    <form
      noValidate
      className="space-y-3"
      data-testid="vitals-form"
      onSubmit={(e) => {
        e.preventDefault();
        const iso = validate();
        if (!iso) return;
        const body: Schemas['VitalCreate'] = { takenAt: iso, context };
        ENTRY_MEASURES.forEach((m) => {
          body[m] = values[m].trim() === '' ? null : Number(values[m]);
        });
        void offline.submit(body).then((result) => {
          if (result === 'kept') clear();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ENTRY_MEASURES.map((m) => {
          const n = values[m].trim() === '' ? null : Number(values[m]);
          // Every measure, urine output included (13 Dec), is flagged from reference data only.
          const flag = vitalFlag(m, n, ranges);
          return (
            <FormField
              key={m}
              label={
                <span className="flex items-center gap-2">
                  {t(`clinical.vitals.measures.${m}`)}
                  <span className="text-xs font-normal text-slate-500">{VITAL_ENTRY[m].unit}</span>
                  <FlagBadge flag={flag} />
                  {hasRange(m, ranges) ? null : <NoRange />}
                </span>
              }
              error={errorText(errors[m])}
            >
              <Input
                inputMode="decimal"
                dir="ltr"
                value={values[m]}
                onChange={(e) => set(m, e.target.value)}
                name={m}
              />
            </FormField>
          );
        })}
        <FormField label={t('clinical.vitals.takenAt')} required error={errorText(errors.takenAt)}>
          <Input
            type="datetime-local"
            value={takenAt}
            onChange={(e) => setTakenAt(e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.vitals.context')}>
          <NativeSelect
            value={context}
            onChange={(e) => setContext(e.target.value as Schemas['VitalContext'])}
          >
            {(['clinic', 'ward', 'or', 'pacu'] as const).map((c) => (
              <option key={c} value={c}>
                {t(`clinical.vitals.contexts.${c}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      {errors.form ? (
        <p role="alert" className="text-sm text-red-700">
          {t('clinical.vitals.atLeastOne')}
        </p>
      ) : null}
      <OfflineCaptureNotice
        online={offline.online}
        kept={offline.kept}
        keepError={offline.keepError}
      />
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        uncertainAction={
          offline.canKeepUncertain ? (
            <KeepOnDeviceButton
              onKeep={() =>
                void offline.keepUncertain().then((ok) => {
                  if (ok) clear();
                })
              }
            />
          ) : null
        }
      />
      <div className="flex justify-end">
        <SubmitButton
          {...readiness}
          pending={command.isPending}
          pendingLabel={t('common.states.saving')}
          disabled={command.isPending || command.isBlocked}
        >
          {t('clinical.vitals.save')}
        </SubmitButton>
      </div>
    </form>
  );
}

function Cell({
  value,
  measure,
  ranges,
}: {
  value: number | null;
  measure: VitalMeasure;
  ranges: Ranges;
}) {
  const { t } = useTranslation();
  const flag = vitalFlag(measure, value, ranges);
  if (value === null) return <Td className="text-slate-400">—</Td>;
  return (
    <Td className={flag ? 'font-semibold text-red-700' : undefined}>
      <span dir="ltr">{value}</span>
      {flag ? (
        <span className="ms-1 text-xs" data-testid="vital-cell-flag">
          {flag === 'high' ? '↑' : '↓'} {t(`clinical.vitals.flag.${flag}`)}
        </span>
      ) : null}
    </Td>
  );
}

export function VitalsTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.nursingWrite);
  const reference = useClinicalReference();
  const vitals = useVitals(encounter.patientId, encounter.id);
  const ranges = reference.data?.vitalRanges ?? [];
  const rows = [...(vitals.data ?? [])].sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  return (
    <div className="space-y-4">
      <ProvisionalNote assumption="C-01" />
      {canWrite && encounter.status === 'open' ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('clinical.vitals.new')}</CardTitle>
          </CardHeader>
          <CardContent>
            <VitalsForm encounter={encounter} ranges={ranges} />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t('clinical.vitals.title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {vitals.isPending ? (
            <Skeleton className="h-40" />
          ) : vitals.isError ? (
            <ErrorState error={vitals.error} onRetry={() => void vitals.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState title={t('clinical.vitals.empty')} />
          ) : (
            <>
              <VitalsTrend vitals={rows} ranges={ranges} />
              <Table data-testid="vitals-table" scrollLabel={t('clinical.vitals.title')}>
                <caption className="sr-only">{t('clinical.vitals.title')}</caption>
                <THead>
                  <Tr>
                    <Th>{t('clinical.vitals.takenAt')}</Th>
                    {(['tempC', 'pulse', 'bpSys', 'bpDia', 'rr', 'spo2'] as const).map((m) => (
                      <Th key={m}>{t(`clinical.vitals.measures.${m}`)}</Th>
                    ))}
                    <Th>
                      {t('clinical.vitals.measures.urineMl')}
                      {hasRange('urineMl', ranges) ? null : (
                        <span className="block">
                          <NoRange />
                        </span>
                      )}
                    </Th>
                    <Th>{t('clinical.vitals.recordedBy')}</Th>
                  </Tr>
                </THead>
                <TBody>
                  {rows.map((v) => (
                    <Tr key={v.id}>
                      <Td className="whitespace-nowrap">
                        {formatDateTime(v.takenAt, i18n.language)}
                      </Td>
                      {(['tempC', 'pulse', 'bpSys', 'bpDia', 'rr', 'spo2'] as const).map((m) => (
                        <Cell key={m} value={v[m]} measure={m} ranges={ranges} />
                      ))}
                      <Cell value={v.urineMl} measure="urineMl" ranges={ranges} />
                      <Td>{i18n.language === 'en' ? v.recordedByNameEn : v.recordedByNameAr}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
