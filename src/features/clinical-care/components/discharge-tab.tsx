import { CheckCircle2, Circle, LogOut, PenLine } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDateTime } from '@/lib/dates/format';
import {
  checkClearanceItem,
  completeClinicalDischarge,
  saveDischargeSummary,
  signDischargeSummary,
} from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useDischarge } from '../hooks/use-clinical-queries';
import { labelOf } from '../utils/display';
import { useFieldErrorText } from '../utils/form-errors';
import { ProvisionalNote } from './provisional-note';

type Condition = Schemas['DischargeSummary']['dischargeCondition'];
type State = Schemas['DischargeState'];

function scopeKeys(encounterId: string) {
  return [[...clinicalKeys.all, 'discharge', encounterId], clinicalKeys.encounter(encounterId)];
}

function SummaryForm({
  encounterId,
  summary,
  editable,
}: {
  encounterId: string;
  summary: Schemas['DischargeSummary'] | null;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const [v, setV] = useState({
    diagnosis: summary?.diagnosis ?? '',
    procedures: summary?.procedures ?? '',
    instructions: summary?.instructions ?? '',
    prescriptions: summary?.prescriptions ?? '',
    sickLeaveDays: summary?.sickLeaveDays != null ? String(summary.sickLeaveDays) : '',
    dischargeCondition: summary?.dischargeCondition ?? 'improved',
    consultantInformed: summary?.consultantInformed ?? false,
    followUp: summary?.followUp ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useClinicalCommand({
    run: (body: Schemas['DischargeSummaryInput'], key) =>
      saveDischargeSummary(encounterId, body, key),
    invalidate: scopeKeys(encounterId),
  });
  const sign = useClinicalCommand({
    run: (_: null, key) => signDischargeSummary(encounterId, summary?.rowVersion ?? 0, key),
    invalidate: scopeKeys(encounterId),
  });
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) =>
    setV((p) => ({ ...p, [k]: value }));
  const locked = !editable || summary?.status === 'signed';
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (v.diagnosis.trim().length < 2) next.diagnosis = 'required';
    const days = v.sickLeaveDays.trim() === '' ? null : Number(v.sickLeaveDays);
    if (days !== null && (!Number.isInteger(days) || days < 0 || days > 90))
      next.sickLeaveDays = 'out_of_range';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <form
      noValidate
      className="space-y-3"
      data-testid="discharge-summary-form"
      onSubmit={(e) => {
        e.preventDefault();
        const days = v.sickLeaveDays.trim() === '' ? null : Number(v.sickLeaveDays);
        const next = findErrors();
        setErrors(next);
        if (Object.keys(next).length) return;
        void save
          .submit({
            diagnosis: v.diagnosis.trim(),
            procedures: v.procedures.trim() || null,
            instructions: v.instructions.trim() || null,
            prescriptions: v.prescriptions.trim() || null,
            sickLeaveDays: days,
            dischargeCondition: v.dischargeCondition,
            consultantInformed: v.consultantInformed,
            followUp: v.followUp.trim() || null,
            rowVersion: summary?.rowVersion ?? null,
          })
          .then((r) => {
            if (r.status === 'rejected')
              setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
          });
      }}
    >
      <fieldset disabled={locked} className="grid gap-3 md:grid-cols-2">
        <FormField
          label={t('clinical.discharge.diagnosis')}
          required
          error={errorText(errors.diagnosis)}
          className="md:col-span-2"
        >
          <Textarea
            rows={2}
            maxLength={1000}
            value={v.diagnosis}
            onChange={(e) => set('diagnosis', e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.discharge.procedures')}>
          <Textarea
            rows={2}
            maxLength={1000}
            value={v.procedures}
            onChange={(e) => set('procedures', e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.discharge.prescriptions')}>
          <Textarea
            rows={2}
            maxLength={4000}
            value={v.prescriptions}
            onChange={(e) => set('prescriptions', e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.discharge.instructions')} className="md:col-span-2">
          <Textarea
            rows={3}
            maxLength={4000}
            value={v.instructions}
            onChange={(e) => set('instructions', e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.discharge.condition')}>
          <NativeSelect
            value={v.dischargeCondition}
            onChange={(e) => set('dischargeCondition', e.target.value as Condition)}
          >
            {(['improved', 'stable', 'referred', 'against_advice', 'deceased'] as const).map(
              (c) => (
                <option key={c} value={c}>
                  {t(`clinical.discharge.conditions.${c}`)}
                </option>
              ),
            )}
          </NativeSelect>
        </FormField>
        <FormField
          label={t('clinical.discharge.sickLeaveDays')}
          error={errorText(errors.sickLeaveDays)}
        >
          <Input
            dir="ltr"
            inputMode="numeric"
            value={v.sickLeaveDays}
            onChange={(e) => set('sickLeaveDays', e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.discharge.followUp')}>
          <Input
            maxLength={500}
            value={v.followUp}
            onChange={(e) => set('followUp', e.target.value)}
          />
        </FormField>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input
            type="checkbox"
            checked={v.consultantInformed}
            onChange={(e) => set('consultantInformed', e.target.checked)}
          />
          {t('clinical.discharge.consultantInformed')}
        </label>
      </fieldset>
      <MutationOutcomeAlert
        outcome={save.outcome}
        onVerify={() => void save.verify()}
        hideKinds={['validation']}
      />
      <MutationOutcomeAlert outcome={sign.outcome} onVerify={() => void sign.verify()} />
      {!locked ? (
        <div className="flex justify-end gap-2">
          <SubmitButton
            {...readiness}
            variant="secondary"
            pending={save.isPending}
            pendingLabel={t('common.states.saving')}
            disabled={save.isPending || save.isBlocked}
          >
            {t('clinical.discharge.saveSummary')}
          </SubmitButton>
          {summary ? (
            <Button
              type="button"
              disabled={sign.isPending || sign.isBlocked}
              onClick={() => void sign.submit(null)}
              data-testid="sign-summary"
            >
              <PenLine aria-hidden="true" />
              {t('clinical.discharge.signSummary')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

function ClearanceItem({
  encounterId,
  item,
  canCheck,
}: {
  encounterId: string;
  item: Schemas['ClearanceItem'];
  canCheck: boolean;
}) {
  const { t, i18n } = useTranslation();
  const command = useClinicalCommand({
    run: (_: null, key) => checkClearanceItem(encounterId, item.code, key),
    invalidate: scopeKeys(encounterId),
  });
  return (
    <li
      className="flex flex-wrap items-center gap-2 py-2 text-sm"
      data-testid={`clearance-${item.code}`}
    >
      {item.done ? (
        <CheckCircle2 aria-hidden="true" className="size-5 text-emerald-600" />
      ) : (
        <Circle aria-hidden="true" className="size-5 text-slate-300" />
      )}
      <span className={item.done ? 'font-medium' : ''}>{labelOf(item, i18n.language)}</span>
      {item.done && item.doneAt ? (
        <span className="text-xs text-slate-500">
          {formatDateTime(item.doneAt, i18n.language)} ·{' '}
          {(i18n.language === 'en' ? item.doneByNameEn : item.doneByNameAr) ?? ''}
        </span>
      ) : null}
      {!item.done && canCheck && item.code !== 'summary_signed' ? (
        <Button
          size="sm"
          variant="secondary"
          className="ms-auto"
          disabled={command.isPending || command.isBlocked}
          onClick={() => void command.submit(null)}
        >
          {t('clinical.discharge.markDone')}
        </Button>
      ) : null}
      <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
    </li>
  );
}

function Clearance({
  encounterId,
  state,
  writable,
}: {
  encounterId: string;
  state: State;
  writable: boolean;
}) {
  const { t, i18n } = useTranslation();
  const canClear = usePermission(PERMISSIONS.clearanceWrite) && writable;
  const complete = useClinicalCommand({
    run: (_: null, key) => completeClinicalDischarge(encounterId, key),
    invalidate: scopeKeys(encounterId),
  });
  const allDone = state.clearance.every((i) => i.done);
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-100">
        {state.clearance.map((item) => (
          <ClearanceItem
            key={item.code}
            encounterId={encounterId}
            item={item}
            canCheck={canClear && !state.clinicallyClearedAt}
          />
        ))}
      </ul>
      {state.clinicallyClearedAt ? (
        <InlineAlert
          tone="success"
          title={t('clinical.discharge.cleared', {
            at: formatDateTime(state.clinicallyClearedAt, i18n.language),
          })}
        >
          <p>{t('clinical.discharge.financialSimulated')}</p>
        </InlineAlert>
      ) : canClear ? (
        <div className="flex flex-col items-end gap-2">
          <MutationOutcomeAlert
            outcome={complete.outcome}
            onVerify={() => void complete.verify()}
          />
          <Button
            disabled={!allDone || complete.isPending || complete.isBlocked}
            onClick={() => void complete.submit(null)}
            data-testid="complete-discharge"
          >
            <LogOut aria-hidden="true" />
            {t('clinical.discharge.complete')}
          </Button>
          {!allDone ? (
            <p className="text-xs text-slate-500">{t('clinical.discharge.completeHint')}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function DischargeTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.dischargeWrite);
  const discharge = useDischarge(encounter.id, true);
  if (discharge.isPending) return <Skeleton className="h-48" />;
  if (discharge.isError)
    return <ErrorState error={discharge.error} onRetry={() => void discharge.refetch()} />;
  const state = discharge.data;
  const summary = state.summary;
  const writable = encounter.status === 'open' && !state.clinicallyClearedAt;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{t('clinical.discharge.summary')}</CardTitle>
          {summary ? (
            <Badge tone={summary.status === 'signed' ? 'success' : 'neutral'}>
              {summary.status === 'signed'
                ? t('clinical.discharge.signedBy', {
                    by:
                      (i18n.language === 'en' ? summary.signedByNameEn : summary.signedByNameAr) ??
                      '',
                    at: summary.signedAt ? formatDateTime(summary.signedAt, i18n.language) : '',
                  })
                : t('clinical.forms.status.draft')}
            </Badge>
          ) : null}
        </CardHeader>
        <CardContent>
          <SummaryForm
            key={summary?.rowVersion ?? 0}
            encounterId={encounter.id}
            summary={summary}
            editable={canWrite && writable}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t('clinical.discharge.clearance')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <ProvisionalNote assumption="C-70" />
          <Clearance encounterId={encounter.id} state={state} writable={writable} />
        </CardContent>
      </Card>
    </div>
  );
}
