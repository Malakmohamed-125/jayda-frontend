import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api/schema';
import { addCompanion, recordExit, transferAdmission } from '../api/admissions.api';
import { useAdmissionCommand } from '../hooks/use-admission-command';
import { useFieldErrorText } from '../utils/form-errors';
import { BedPicker } from './bed-picker';

type Admission = Schemas['Admission'];
const fieldMap = (errors: Schemas['FieldError'][]) =>
  Object.fromEntries(errors.map((f) => [f.field, f.code]));

function Actions({
  onClose,
  pending,
  blocked,
  label,
  testId,
  readiness,
}: {
  onClose: () => void;
  pending: boolean;
  blocked: boolean;
  label: string;
  testId: string;
  readiness: { ready: boolean; missing: number };
}) {
  const { t } = useTranslation();
  return (
    <div className="mt-4 flex justify-end gap-2">
      <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
        {t('common.actions.close')}
      </Button>
      <SubmitButton
        {...readiness}
        pending={pending}
        pendingLabel={t('common.states.saving')}
        disabled={pending || blocked}
        data-testid={testId}
      >
        {label}
      </SubmitButton>
    </div>
  );
}

/** Bed transfer: the server closes the current assignment and opens a new one. */
export function TransferDialog({
  admission,
  onClose,
}: {
  admission: Admission;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const [bedId, setBed] = useState('');
  const [reason, setReason] = useState('');
  const [requestedBy, setRequestedBy] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useAdmissionCommand({
    run: (body: Schemas['TransferInput'], key) => transferAdmission(admission.id, body, key),
    onDone: onClose,
  });
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (!bedId) next.toBedId = 'required';
    if (reason.trim().length < 3) next.reason = reason.trim() ? 'too_short' : 'required';
    if (requestedBy.trim().length < 2)
      next.requestedByName = requestedBy.trim() ? 'too_short' : 'required';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent title={t('admissions.detail.transferTitle')} className="max-w-2xl">
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const next = findErrors();
            setErrors(next);
            if (Object.keys(next).length) return;
            void command
              .submit({
                toBedId: bedId,
                reason: reason.trim(),
                requestedByName: requestedBy.trim(),
                rowVersion: admission.rowVersion,
              })
              .then((r) => {
                if (r.status === 'rejected') setErrors(fieldMap(r.error.fieldErrors));
              });
          }}
        >
          <BedPicker
            value={bedId}
            onChange={setBed}
            excludeBedId={admission.currentBed?.bedId ?? null}
            includeNursery={admission.currentBed?.roomType === 'nursery'}
            error={errorText(errors.toBedId)}
          />
          <FormField
            label={t('admissions.detail.transferReason')}
            required
            error={errorText(errors.reason)}
          >
            <Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          <FormField
            label={t('admissions.detail.requestedBy')}
            hint={t('admissions.detail.requestedByHint')}
            required
            error={errorText(errors.requestedByName)}
          >
            <Input
              value={requestedBy}
              maxLength={120}
              onChange={(e) => setRequestedBy(e.target.value)}
              data-testid="transfer-requested-by"
            />
          </FormField>
          <MutationOutcomeAlert
            outcome={command.outcome}
            onVerify={() => void command.verify()}
            hideKinds={['validation']}
          />
          <Actions
            onClose={onClose}
            readiness={readiness}
            pending={command.isPending}
            blocked={command.isBlocked}
            label={t('admissions.detail.transfer')}
            testId="confirm-transfer"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CompanionDialog({
  admission,
  onClose,
}: {
  admission: Admission;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const [value, setValue] = useState<Schemas['CompanionInput']>({
    fullNameAr: '',
    nationalId: null,
    phone: '',
    relationship: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useAdmissionCommand({
    run: (body: Schemas['CompanionInput'], key) => addCompanion(admission.id, body, key),
    onDone: onClose,
  });
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (value.fullNameAr.trim().length < 2) next.fullNameAr = 'required';
    if (!/^01[0125][0-9]{8}$/.test(value.phone)) next.phone = 'invalid_format';
    if (value.nationalId && !/^[23][0-9]{13}$/.test(value.nationalId))
      next.nationalId = 'invalid_format';
    if (value.relationship.trim().length < 2) next.relationship = 'required';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent title={t('admissions.form.addCompanion')}>
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const next = findErrors();
            setErrors(next);
            if (Object.keys(next).length) return;
            void command.submit(value).then((r) => {
              if (r.status === 'rejected') setErrors(fieldMap(r.error.fieldErrors));
            });
          }}
        >
          <FormField
            label={t('admissions.form.companionName')}
            required
            error={errorText(errors.fullNameAr)}
          >
            <Input
              value={value.fullNameAr}
              maxLength={120}
              onChange={(e) => setValue({ ...value, fullNameAr: e.target.value })}
            />
          </FormField>
          <FormField
            label={t('admissions.form.companionPhone')}
            required
            error={errorText(errors.phone)}
          >
            <Input
              dir="ltr"
              inputMode="tel"
              maxLength={11}
              value={value.phone}
              onChange={(e) => setValue({ ...value, phone: e.target.value.trim() })}
            />
          </FormField>
          <FormField
            label={t('admissions.form.companionRelation')}
            required
            error={errorText(errors.relationship)}
          >
            <Input
              value={value.relationship}
              maxLength={60}
              onChange={(e) => setValue({ ...value, relationship: e.target.value })}
            />
          </FormField>
          <FormField
            label={t('admissions.form.companionNationalId')}
            error={errorText(errors.nationalId)}
          >
            <Input
              dir="ltr"
              inputMode="numeric"
              maxLength={14}
              value={value.nationalId ?? ''}
              onChange={(e) => setValue({ ...value, nationalId: e.target.value.trim() || null })}
            />
          </FormField>
          <MutationOutcomeAlert
            outcome={command.outcome}
            onVerify={() => void command.verify()}
            hideKinds={['validation']}
          />
          <Actions
            onClose={onClose}
            readiness={readiness}
            pending={command.isPending}
            blocked={command.isBlocked}
            label={t('admissions.form.addCompanion')}
            testId="confirm-companion"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Conditions reception may record at exit; "deceased" needs its own workflow (open question). */
const EXIT_CONDITIONS = ['improved', 'stable', 'referred', 'against_advice'] as const;
type ExitCondition = (typeof EXIT_CONDITIONS)[number];

/** Records that the patient left. Routine exit needs both clearances (J-10). */
export function ExitDialog({ admission, onClose }: { admission: Admission; onClose: () => void }) {
  const { t } = useTranslation();
  const errorText = useFieldErrorText();
  const cleared = Boolean(admission.clinicalClearance && admission.financialClearance);
  const [type, setType] = useState<Schemas['DischargeType']>(
    cleared ? 'routine' : 'against_medical_advice',
  );
  const [reason, setReason] = useState('');
  // '' = routine exit takes the condition from the doctor's signed discharge summary.
  const [condition, setCondition] = useState<ExitCondition | ''>(cleared ? '' : 'against_advice');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const command = useAdmissionCommand({
    run: (body: Schemas['ExitInput'], key) => recordExit(admission.id, body, key),
    onDone: onClose,
  });
  const blockedRoutine = type === 'routine' && !cleared;
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (type !== 'routine' && reason.trim().length < 5) next.reason = 'required';
    if (type === 'against_medical_advice' && condition === '')
      next.conditionAtDischarge = 'required';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent title={t('admissions.detail.exitTitle')}>
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const next = findErrors();
            setErrors(next);
            if (Object.keys(next).length || blockedRoutine) return;
            void command
              .submit({
                dischargeType: type,
                reason: reason.trim() || null,
                conditionAtDischarge: type === 'absconded' || condition === '' ? null : condition,
                rowVersion: admission.rowVersion,
              })
              .then((r) => {
                if (r.status === 'rejected') setErrors(fieldMap(r.error.fieldErrors));
              });
          }}
        >
          <FormField label={t('admissions.detail.exitType')} required>
            <NativeSelect
              value={type}
              onChange={(e) => {
                const v = e.target.value;
                setType(v === 'routine' || v === 'absconded' ? v : 'against_medical_advice');
              }}
            >
              {(['routine', 'against_medical_advice', 'absconded'] as const).map((d) => (
                <option key={d} value={d}>
                  {t(`admissions.dischargeTypes.${d}`)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {type !== 'absconded' ? (
            <FormField
              label={t('admissions.detail.condition')}
              required={type === 'against_medical_advice'}
              hint={t('admissions.detail.conditionHint')}
              error={errorText(errors.conditionAtDischarge)}
            >
              <NativeSelect
                data-testid="exit-condition"
                value={condition}
                onChange={(e) => {
                  setCondition(EXIT_CONDITIONS.find((c) => c === e.target.value) ?? '');
                }}
              >
                <option value="">
                  {type === 'routine'
                    ? t('admissions.detail.conditionFromSummary')
                    : t('patients.placeholders.select')}
                </option>
                {EXIT_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {t(`admissions.dischargeConditions.${c}`)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          ) : null}
          {blockedRoutine ? (
            <InlineAlert tone="warning" title={t('admissions.detail.exitBlocked')} />
          ) : null}
          {type === 'against_medical_advice' ? (
            <p className="text-xs text-slate-600">{t('admissions.detail.amaHint')}</p>
          ) : null}
          <FormField
            label={t('admissions.detail.exitReason')}
            required={type !== 'routine'}
            hint={t('admissions.detail.exitReasonHint')}
            error={errorText(errors.reason)}
          >
            <Textarea
              rows={2}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
          <MutationOutcomeAlert
            outcome={command.outcome}
            onVerify={() => void command.verify()}
            hideKinds={['validation']}
          />
          <Actions
            onClose={onClose}
            readiness={readiness}
            pending={command.isPending}
            blocked={command.isBlocked || blockedRoutine}
            label={t('admissions.detail.recordExit')}
            testId="confirm-exit"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
