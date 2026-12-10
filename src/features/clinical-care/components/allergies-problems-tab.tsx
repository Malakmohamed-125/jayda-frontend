import { Search } from 'lucide-react';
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
import { DateInput } from '@/components/forms/date-input';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import type { Schemas } from '@/lib/api/schema';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatDate, hospitalDate, isIsoDate } from '@/lib/dates/format';
import {
  changeAllergyStatus,
  changeProblemStatus,
  recordAllergy,
  recordProblem,
} from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useAllergies, useIcd10Search, useProblems } from '../hooks/use-clinical-queries';
import { SEVERITY_TONE } from '../utils/display';
import { useFieldErrorText } from '../utils/form-errors';
import { ReasonDialog } from './reason-dialog';

type Severity = Schemas['Allergy']['severity'];

function AllergyForm({ patientId }: { patientId: string }) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const [substance, setSubstance] = useState('');
  const [reaction, setReaction] = useState('');
  const [severity, setSeverity] = useState<Severity>('unknown');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useClinicalCommand({
    run: (body: Schemas['AllergyCreate'], key) => recordAllergy(patientId, body, key),
    invalidate: [clinicalKeys.patient(patientId)],
    onDone: () => {
      setSubstance('');
      setReaction('');
      setSeverity('unknown');
    },
  });
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (substance.trim().length < 2) next.substance = substance.trim() ? 'too_short' : 'required';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <form
      noValidate
      data-testid="allergy-form"
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const next = findErrors();
        setErrors(next);
        if (Object.keys(next).length) return;
        void command
          .submit({ substance: substance.trim(), reaction: reaction.trim() || null, severity })
          .then((r) => {
            if (r.status === 'rejected')
              setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
          });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField
          label={t('clinical.allergies.substance')}
          required
          error={errorText(errors.substance)}
        >
          <Input value={substance} maxLength={120} onChange={(e) => setSubstance(e.target.value)} />
        </FormField>
        <FormField label={t('clinical.allergies.reaction')} error={errorText(errors.reaction)}>
          <Input value={reaction} maxLength={300} onChange={(e) => setReaction(e.target.value)} />
        </FormField>
        <FormField label={t('clinical.allergies.severityLabel')}>
          <NativeSelect value={severity} onChange={(e) => setSeverity(e.target.value as Severity)}>
            {(['mild', 'moderate', 'severe', 'unknown'] as const).map((s) => (
              <option key={s} value={s}>
                {t(`clinical.allergies.severity.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>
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
          {t('clinical.allergies.add')}
        </SubmitButton>
      </div>
    </form>
  );
}

function StatusAction({
  item,
  status,
  label,
  destructive,
  patientId,
  change,
}: {
  item: { id: string; rowVersion: number };
  status: string;
  label: string;
  destructive?: boolean;
  patientId: string;
  change: (id: string, body: Schemas['StatusChange'], key: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const command = useClinicalCommand({
    run: (reason: string, key) =>
      change(item.id, { status, rowVersion: item.rowVersion, reason }, key),
    invalidate: [clinicalKeys.patient(patientId)],
  });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? (
        <ReasonDialog
          title={label}
          label={t('clinical.common.reason')}
          submitLabel={label}
          destructive={destructive}
          command={command}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function AllergiesCard({ patientId, open }: { patientId: string; open: boolean }) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.allergyWrite) && open;
  const allergies = useAllergies(patientId);
  const [showAll, setShowAll] = useState(false);
  const list = (allergies.data ?? []).filter((a) => showAll || a.status === 'active');
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{t('clinical.allergies.title')}</CardTitle>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          {t('clinical.common.showInactive')}
        </label>
      </CardHeader>
      <CardContent className="space-y-4">
        {allergies.isPending ? (
          <Skeleton className="h-16" />
        ) : allergies.isError ? (
          <ErrorState error={allergies.error} onRetry={() => void allergies.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState title={t('clinical.allergies.empty')} />
        ) : (
          <ul className="divide-y divide-slate-100" data-testid="allergy-list">
            {list.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span
                  className={
                    a.status === 'active' ? 'font-semibold' : 'text-slate-400 line-through'
                  }
                >
                  {a.substance}
                </span>
                <Badge tone={SEVERITY_TONE[a.severity]}>
                  {t(`clinical.allergies.severity.${a.severity}`)}
                </Badge>
                {a.reaction ? <span className="text-slate-600">{a.reaction}</span> : null}
                {a.status !== 'active' ? (
                  <Badge tone="neutral">{t(`clinical.common.status.${a.status}`)}</Badge>
                ) : null}
                <span className="text-xs text-slate-500">
                  {formatDate(a.recordedAt, i18n.language)} ·{' '}
                  {i18n.language === 'en' ? a.recordedByNameEn : a.recordedByNameAr}
                </span>
                {canWrite && a.status === 'active' ? (
                  <span className="ms-auto flex gap-1">
                    <StatusAction
                      item={a}
                      status="inactive"
                      label={t('clinical.allergies.deactivate')}
                      patientId={patientId}
                      change={changeAllergyStatus}
                    />
                    <StatusAction
                      item={a}
                      status="entered_in_error"
                      destructive
                      label={t('clinical.common.enteredInError')}
                      patientId={patientId}
                      change={changeAllergyStatus}
                    />
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canWrite ? <AllergyForm patientId={patientId} /> : null}
      </CardContent>
    </Card>
  );
}

function ProblemForm({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation();
  const errorText = useFieldErrorText();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 300);
  const search = useIcd10Search(debounced);
  const [code, setCode] = useState<Schemas['Icd10Code'] | null>(null);
  const [description, setDescription] = useState('');
  const [onset, setOnset] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useClinicalCommand({
    run: (body: Schemas['ProblemCreate'], key) => recordProblem(patientId, body, key),
    invalidate: [clinicalKeys.patient(patientId)],
    onDone: () => {
      setCode(null);
      setQuery('');
      setDescription('');
      setOnset('');
    },
  });
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (!code) next.icd10Code = 'required';
    if (description.trim().length < 2) next.description = 'required';
    if (onset && !isIsoDate(onset)) next.onset = 'invalid_format';
    else if (onset && onset > hospitalDate()) next.onset = 'out_of_range';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <form
      noValidate
      className="space-y-3"
      data-testid="problem-form"
      onSubmit={(e) => {
        e.preventDefault();
        const next = findErrors();
        setErrors(next);
        if (Object.keys(next).length || !code) return;
        void command
          .submit({ icd10Code: code.code, description: description.trim(), onset: onset || null })
          .then((r) => {
            if (r.status === 'rejected')
              setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
          });
      }}
    >
      {code ? (
        <div className="flex items-center gap-2 text-sm">
          <Badge tone="primary">
            <span dir="ltr">{code.code}</span>
          </Badge>
          <span>{i18n.language === 'en' ? code.descriptionEn : code.descriptionAr}</span>
          <Button type="button" size="sm" variant="link" onClick={() => setCode(null)}>
            {t('clinical.common.change')}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <FormField
            label={t('clinical.problems.searchIcd')}
            required
            error={errorText(errors.icd10Code)}
            hint={t('clinical.problems.icdHint')}
          >
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </FormField>
          {debounced.trim().length >= 2 ? (
            <ul
              className="max-h-48 overflow-y-auto rounded-md border border-slate-200"
              role="listbox"
              aria-label={t('clinical.problems.searchIcd')}
            >
              {(search.data ?? []).length === 0 && !search.isFetching ? (
                <li className="px-3 py-2 text-sm text-slate-500">{t('clinical.problems.noIcd')}</li>
              ) : (
                (search.data ?? []).map((c) => (
                  <li key={c.code} role="option" aria-selected={false}>
                    <button
                      type="button"
                      className="flex w-full gap-2 px-3 py-2 text-start text-sm hover:bg-slate-50 focus:bg-slate-100 focus:outline-none"
                      onClick={() => {
                        setCode(c);
                        if (!description)
                          setDescription(
                            i18n.language === 'en' ? c.descriptionEn : c.descriptionAr,
                          );
                      }}
                    >
                      <Search aria-hidden="true" className="size-4 text-slate-400" />
                      <span dir="ltr" className="font-mono">
                        {c.code}
                      </span>
                      <span>{i18n.language === 'en' ? c.descriptionEn : c.descriptionAr}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          ) : null}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <FormField
          label={t('clinical.problems.description')}
          required
          error={errorText(errors.description)}
        >
          <Input
            value={description}
            maxLength={300}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
        <FormField label={t('clinical.problems.onset')} error={errorText(errors.onset)}>
          <DateInput value={onset} onChange={setOnset} />
        </FormField>
      </div>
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
          {t('clinical.problems.add')}
        </SubmitButton>
      </div>
    </form>
  );
}

function ProblemsCard({ patientId, open }: { patientId: string; open: boolean }) {
  const { t, i18n } = useTranslation();
  const canWrite = usePermission(PERMISSIONS.problemWrite) && open;
  const problems = useProblems(patientId);
  const [showAll, setShowAll] = useState(false);
  const list = (problems.data ?? []).filter((p) => showAll || p.status === 'active');
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{t('clinical.problems.title')}</CardTitle>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          {t('clinical.common.showInactive')}
        </label>
      </CardHeader>
      <CardContent className="space-y-4">
        {problems.isPending ? (
          <Skeleton className="h-16" />
        ) : problems.isError ? (
          <ErrorState error={problems.error} onRetry={() => void problems.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState title={t('clinical.problems.empty')} />
        ) : (
          <ul className="divide-y divide-slate-100" data-testid="problem-list">
            {list.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <Badge tone="primary">
                  <span dir="ltr">{p.icd10Code}</span>
                </Badge>
                <span
                  className={
                    p.status === 'entered_in_error' ? 'text-slate-400 line-through' : 'font-medium'
                  }
                >
                  {p.description}
                </span>
                {p.status !== 'active' ? (
                  <Badge tone="neutral">{t(`clinical.common.status.${p.status}`)}</Badge>
                ) : null}
                {p.onset ? (
                  <span className="text-xs text-slate-500">
                    {t('clinical.problems.onset')}: {formatDate(p.onset, i18n.language)}
                  </span>
                ) : null}
                {canWrite && p.status === 'active' ? (
                  <span className="ms-auto flex gap-1">
                    <StatusAction
                      item={p}
                      status="resolved"
                      label={t('clinical.problems.resolve')}
                      patientId={patientId}
                      change={changeProblemStatus}
                    />
                    <StatusAction
                      item={p}
                      status="entered_in_error"
                      destructive
                      label={t('clinical.common.enteredInError')}
                      patientId={patientId}
                      change={changeProblemStatus}
                    />
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canWrite ? <ProblemForm patientId={patientId} /> : null}
      </CardContent>
    </Card>
  );
}

export function AllergiesProblemsTab({ encounter }: { encounter: Schemas['Encounter'] }) {
  const open = encounter.status === 'open';
  return (
    <div className="space-y-4">
      <AllergiesCard patientId={encounter.patientId} open={open} />
      <ProblemsCard patientId={encounter.patientId} open={open} />
    </div>
  );
}
