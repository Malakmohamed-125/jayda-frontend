import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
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
import { fromHospitalLocal } from '@/lib/dates/hospital-time';
import { recordHistory } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useHistory } from '../hooks/use-clinical-queries';
import { HISTORY_CONDITIONS, isInFuture, type HistoryCondition } from '../utils/clinical-rules';
import { useFieldErrorText } from '../utils/form-errors';
import { YesNo } from './yes-no';

type Conditions = Schemas['HistoryConditions'];
type Condition = HistoryCondition;

interface Draft {
  conditions: Partial<Record<Condition, boolean>>;
  reasonForVisit: string;
  regularMedication: string;
  allergyDetails: string;
  previousSurgeries: string;
  previousGeneralAnesthesia: boolean | null;
  smoker: boolean | null;
  lastOralIntakeAt: string;
  answeredBy: 'patient' | 'relative';
  answeredByName: string;
}

function draftFrom(latest: Schemas['HistoryQuestionnaire'] | undefined): Draft {
  return {
    conditions: latest ? { ...latest.conditions } : {},
    reasonForVisit: '',
    regularMedication: latest?.regularMedication ?? '',
    allergyDetails: latest?.allergyDetails ?? '',
    previousSurgeries: latest?.previousSurgeries ?? '',
    previousGeneralAnesthesia: latest?.previousGeneralAnesthesia ?? null,
    smoker: latest?.smoker ?? null,
    lastOralIntakeAt: '',
    answeredBy: 'patient',
    answeredByName: '',
  };
}

function HistoryForm({
  encounter,
  latest,
  onClose,
}: {
  encounter: Schemas['Encounter'];
  latest: Schemas['HistoryQuestionnaire'] | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const [draft, setDraft] = useState<Draft>(() => draftFrom(latest));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useClinicalCommand({
    run: (body: Schemas['HistoryCreate'], key) => recordHistory(encounter.patientId, body, key),
    invalidate: [clinicalKeys.patient(encounter.patientId)],
    onDone: onClose,
  });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const findErrors = () => {
    const next: Record<string, string> = {};
    HISTORY_CONDITIONS.forEach((c) => {
      if (typeof draft.conditions[c] !== 'boolean') next[`conditions.${c}`] = 'required';
    });
    if (draft.answeredByName.trim().length < 2) next.answeredByName = 'required';
    if (draft.conditions.allergy === true && draft.allergyDetails.trim().length < 2)
      next.allergyDetails = 'required';
    if (draft.lastOralIntakeAt) {
      const intake = fromHospitalLocal(draft.lastOralIntakeAt);
      if (!intake) next.lastOralIntakeAt = 'invalid_format';
      else if (isInFuture(intake)) next.lastOralIntakeAt = 'out_of_range';
    }
    return next;
  };
  const readiness = formReadiness(findErrors());

  const submit = async () => {
    const next = findErrors();
    setErrors(next);
    if (Object.keys(next).length) return;
    const intake = draft.lastOralIntakeAt ? fromHospitalLocal(draft.lastOralIntakeAt) : null;
    const result = await command.submit({
      encounterId: encounter.id,
      conditions: draft.conditions as Conditions,
      reasonForVisit: draft.reasonForVisit.trim() || null,
      regularMedication: draft.regularMedication.trim() || null,
      allergyDetails: draft.conditions.allergy ? draft.allergyDetails.trim() || null : null,
      previousSurgeries: draft.previousSurgeries.trim() || null,
      previousGeneralAnesthesia: draft.previousGeneralAnesthesia,
      smoker: draft.smoker,
      lastOralIntakeAt: intake,
      answeredBy: draft.answeredBy,
      answeredByName: draft.answeredByName.trim(),
    });
    if (result.status === 'rejected' && result.error.fieldErrors.length) {
      setErrors(Object.fromEntries(result.error.fieldErrors.map((f) => [f.field, f.code])));
    }
  };

  return (
    <form
      noValidate
      className="space-y-4"
      data-testid="history-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <FormField label={t('clinical.history.reasonForVisit')}>
        <Input
          value={draft.reasonForVisit}
          onChange={(e) => set('reasonForVisit', e.target.value)}
          maxLength={300}
        />
      </FormField>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t('clinical.history.conditionsTitle')}</legend>
        <div className="grid gap-2 md:grid-cols-2">
          {HISTORY_CONDITIONS.map((c) => (
            <YesNo
              key={c}
              name={c}
              label={t(`clinical.history.conditions.${c}`)}
              value={draft.conditions[c]}
              invalid={Boolean(errors[`conditions.${c}`])}
              onChange={(v) => set('conditions', { ...draft.conditions, [c]: v ?? false })}
            />
          ))}
        </div>
        {Object.keys(errors).some((k) => k.startsWith('conditions.')) ? (
          <p role="alert" className="text-sm text-red-700">
            {t('clinical.history.answerAll')}
          </p>
        ) : null}
      </fieldset>
      {draft.conditions.allergy === true ? (
        <FormField
          label={t('clinical.history.allergyDetails')}
          required
          hint={t('clinical.history.allergyDetailsHint')}
          error={errorText(errors.allergyDetails)}
        >
          <Input
            data-testid="allergy-details"
            value={draft.allergyDetails}
            maxLength={300}
            onChange={(e) => set('allergyDetails', e.target.value)}
          />
        </FormField>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        <FormField
          label={t('clinical.history.regularMedication')}
          error={errorText(errors.regularMedication)}
        >
          <Textarea
            rows={2}
            maxLength={500}
            value={draft.regularMedication}
            onChange={(e) => set('regularMedication', e.target.value)}
          />
        </FormField>
        <FormField
          label={t('clinical.history.previousSurgeries')}
          error={errorText(errors.previousSurgeries)}
        >
          <Textarea
            rows={2}
            maxLength={500}
            value={draft.previousSurgeries}
            onChange={(e) => set('previousSurgeries', e.target.value)}
          />
        </FormField>
        <YesNo
          name="previousGeneralAnesthesia"
          allowUnknown
          label={t('clinical.history.previousGeneralAnesthesia')}
          value={draft.previousGeneralAnesthesia}
          onChange={(v) => set('previousGeneralAnesthesia', v)}
        />
        <YesNo
          name="smoker"
          allowUnknown
          label={t('clinical.history.smoker')}
          value={draft.smoker}
          onChange={(v) => set('smoker', v)}
        />
        <FormField
          label={t('clinical.history.lastOralIntakeAt')}
          error={errorText(errors.lastOralIntakeAt)}
        >
          <Input
            type="datetime-local"
            value={draft.lastOralIntakeAt}
            onChange={(e) => set('lastOralIntakeAt', e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-[10rem_1fr] gap-2">
          <FormField label={t('clinical.history.answeredBy')}>
            <NativeSelect
              value={draft.answeredBy}
              onChange={(e) => set('answeredBy', e.target.value as Draft['answeredBy'])}
            >
              <option value="patient">{t('clinical.history.answeredByPatient')}</option>
              <option value="relative">{t('clinical.history.answeredByRelative')}</option>
            </NativeSelect>
          </FormField>
          <FormField
            label={t('clinical.history.answeredByName')}
            required
            error={errorText(errors.answeredByName)}
          >
            <Input
              value={draft.answeredByName}
              maxLength={120}
              onChange={(e) => set('answeredByName', e.target.value)}
            />
          </FormField>
        </div>
      </div>
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        hideKinds={['validation']}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.actions.cancel')}
        </Button>
        <SubmitButton
          {...readiness}
          pending={command.isPending}
          pendingLabel={t('common.states.saving')}
          disabled={command.isPending || command.isBlocked}
        >
          {t('clinical.history.save')}
        </SubmitButton>
      </div>
    </form>
  );
}

function HistoryView({ record }: { record: Schemas['HistoryQuestionnaire'] }) {
  const { t, i18n } = useTranslation();
  const positives = HISTORY_CONDITIONS.filter((c) => record.conditions[c]);
  const yn = (v: boolean | null) =>
    t(`clinical.common.${v === null ? 'unknown' : v ? 'yes' : 'no'}`);
  return (
    <div className="space-y-3 text-sm" data-testid="history-view">
      <p className="text-slate-500">
        {t('clinical.history.recordedLine', {
          by: i18n.language === 'en' ? record.recordedByNameEn : record.recordedByNameAr,
          at: formatDateTime(record.recordedAt, i18n.language),
          answeredBy: record.answeredByName,
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        {positives.length === 0 ? (
          <span>{t('clinical.history.noPositive')}</span>
        ) : (
          positives.map((c) => (
            <Badge key={c} tone="warning">
              {t(`clinical.history.conditions.${c}`)}
            </Badge>
          ))
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
        {record.reasonForVisit ? (
          <>
            <dt className="text-slate-500">{t('clinical.history.reasonForVisit')}</dt>
            <dd>{record.reasonForVisit}</dd>
          </>
        ) : null}
        {record.allergyDetails ? (
          <>
            <dt className="text-slate-500">{t('clinical.history.allergyDetails')}</dt>
            <dd className="font-semibold text-red-700" data-testid="history-allergy">
              {record.allergyDetails}
            </dd>
          </>
        ) : null}
        <dt className="text-slate-500">{t('clinical.history.regularMedication')}</dt>
        <dd>{record.regularMedication ?? '—'}</dd>
        <dt className="text-slate-500">{t('clinical.history.previousSurgeries')}</dt>
        <dd>{record.previousSurgeries ?? '—'}</dd>
        <dt className="text-slate-500">{t('clinical.history.previousGeneralAnesthesia')}</dt>
        <dd>{yn(record.previousGeneralAnesthesia)}</dd>
        <dt className="text-slate-500">{t('clinical.history.smoker')}</dt>
        <dd>{yn(record.smoker)}</dd>
        <dt className="text-slate-500">{t('clinical.history.lastOralIntakeAt')}</dt>
        <dd>
          {record.lastOralIntakeAt ? formatDateTime(record.lastOralIntakeAt, i18n.language) : '—'}
        </dd>
      </dl>
    </div>
  );
}

export function HistoryTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.historyWrite);
  const history = useHistory(encounter.patientId);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const list = [...(history.data ?? [])].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const latest = list[0];
  const shown = list.find((h) => h.id === selected) ?? latest;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>{t('clinical.history.title')}</CardTitle>
        <div className="flex items-center gap-2">
          {list.length > 1 && !editing ? (
            <NativeSelect
              aria-label={t('clinical.history.version')}
              className="w-56"
              value={shown?.id}
              onChange={(e) => setSelected(e.target.value)}
            >
              {list.map((h) => (
                <option key={h.id} value={h.id}>
                  {formatDateTime(h.recordedAt, i18n.language)}
                </option>
              ))}
            </NativeSelect>
          ) : null}
          {canWrite && encounter.status === 'open' && !editing ? (
            <Button onClick={() => setEditing(true)}>
              {latest ? t('clinical.history.update') : t('clinical.history.record')}
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        {editing ? (
          <HistoryForm encounter={encounter} latest={latest} onClose={() => setEditing(false)} />
        ) : history.isPending ? (
          <Skeleton className="h-32" />
        ) : history.isError ? (
          <ErrorState error={history.error} onRetry={() => void history.refetch()} />
        ) : shown ? (
          <HistoryView record={shown} />
        ) : (
          <EmptyState title={t('clinical.history.empty')} />
        )}
      </CardContent>
    </Card>
  );
}
