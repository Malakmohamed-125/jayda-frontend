import { Timer } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/dates/format';
import { fromHospitalLocal, nowHospitalLocal } from '@/lib/dates/hospital-time';
import { recordMilestone } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { MILESTONE_ORDER, MILESTONE_TIME, nextMilestones } from '../utils/clinical-rules';
import { CaseSafetyCheck, SafetyWarningList } from './case-safety';
import { ProvisionalNote } from './provisional-note';

type Milestone = Schemas['CaseMilestone'];

export function CaseMilestones({
  record,
  writable,
}: {
  record: Schemas['SurgicalCase'];
  writable: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [at, setAt] = useState(nowHospitalLocal());
  const [override, setOverride] = useState('');
  // A documented override is asked for after the server answers with a warning: the count at
  // closure (C-50), or the safety checks before entering the OR (13 Dec, requirement 10).
  const [pending, setPending] = useState<{
    milestone: 'closure' | 'inOr';
    warnings: { code: string; detail: string }[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const command = useClinicalCommand({
    run: (vars: { milestone: Milestone; at: string; overrideReason: string | null }, key) =>
      recordMilestone(record.id, { ...vars, rowVersion: record.rowVersion }, key),
    invalidate: [clinicalKeys.cases()],
    onDone: () => {
      setPending(null);
      setOverride('');
      setAt(nowHospitalLocal());
    },
  });
  const candidates = writable ? nextMilestones(record.times) : [];
  const submit = async (milestone: Milestone) => {
    const iso = fromHospitalLocal(at);
    if (!iso) {
      setError('invalid_format');
      return;
    }
    const overriding = pending?.milestone === milestone;
    if (overriding && override.trim().length < 3) {
      setError('override');
      return;
    }
    setError(null);
    const result = await command.submit({
      milestone,
      at: iso,
      overrideReason: overriding ? override.trim() : null,
    });
    if (result.status === 'rejected' && result.error.code === 'COUNT_NOT_RECONCILED')
      setPending({ milestone: 'closure', warnings: [] });
    if (result.status === 'rejected' && result.error.code === 'SAFETY_CHECK_FAILED')
      setPending({ milestone: 'inOr', warnings: result.error.warnings });
    if (result.status === 'rejected' && result.error.fieldErrors.some((f) => f.field === 'at'))
      setError('out_of_range');
  };
  return (
    <div className="space-y-3" data-testid="case-milestones">
      <ol className="grid gap-2 sm:grid-cols-5">
        {MILESTONE_ORDER.map((m) => {
          const value = record.times[MILESTONE_TIME[m]];
          return (
            <li
              key={m}
              className={`rounded-lg border p-2 text-sm ${value ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200'}`}
            >
              <p className="font-medium">{t(`clinical.surgery.milestones.${m}`)}</p>
              <p className="text-xs text-slate-600">
                {value ? formatDateTime(value, i18n.language) : '—'}
              </p>
            </li>
          );
        })}
      </ol>
      {record.closureOverrideReason ? (
        <InlineAlert tone="warning" title={t('clinical.surgery.closureOverridden')}>
          {record.closureOverrideReason}
        </InlineAlert>
      ) : null}
      {candidates.includes('inOr') ? <CaseSafetyCheck caseId={record.id} step="in_or" /> : null}
      {candidates.length ? (
        <div className="flex flex-wrap items-end gap-2">
          <FormField
            label={t('clinical.surgery.milestoneTime')}
            error={
              error === 'invalid_format' || error === 'out_of_range'
                ? t(`errors.field.${error}`)
                : undefined
            }
          >
            <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
          </FormField>
          {candidates.map((m) => (
            <Button
              key={m}
              variant={m === 'anesthesiaStart' ? 'secondary' : 'primary'}
              disabled={command.isPending || command.isBlocked}
              onClick={() => void submit(m)}
              data-testid={`milestone-${m}`}
            >
              <Timer aria-hidden="true" />
              {t('clinical.surgery.record', { milestone: t(`clinical.surgery.milestones.${m}`) })}
            </Button>
          ))}
        </div>
      ) : null}
      {pending?.milestone === 'inOr' ? (
        <div className="space-y-2" data-testid="inor-override">
          <InlineAlert tone="danger" title={t('clinical.safety.overrideTitle')}>
            <SafetyWarningList warnings={pending.warnings} />
          </InlineAlert>
          <FormField
            label={t('clinical.safety.overrideLabel')}
            required
            error={error === 'override' ? t('clinical.common.reasonRequired') : undefined}
          >
            <Textarea
              rows={2}
              maxLength={500}
              value={override}
              onChange={(e) => setOverride(e.target.value)}
            />
          </FormField>
        </div>
      ) : null}
      {pending?.milestone === 'closure' ? (
        <div className="space-y-2" data-testid="closure-override">
          <InlineAlert tone="danger" title={t('clinical.surgery.countNotReconciled')} />
          <FormField
            label={t('clinical.surgery.overrideReason')}
            required
            error={error === 'override' ? t('clinical.common.reasonRequired') : undefined}
          >
            <Textarea
              rows={2}
              maxLength={500}
              value={override}
              onChange={(e) => setOverride(e.target.value)}
            />
          </FormField>
          <ProvisionalNote assumption="C-50" />
        </div>
      ) : null}
      <MutationOutcomeAlert
        outcome={command.outcome}
        onVerify={() => void command.verify()}
        hideKinds={['validation']}
      />
    </div>
  );
}
