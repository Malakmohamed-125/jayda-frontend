import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { formReadiness } from '@/components/forms/use-form-readiness';
import { Ltr } from '@/components/patient/bidi-text';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api/schema';
import { formatDate } from '@/lib/dates/format';
import { mergePatient } from '../api/patients.api';
import { usePatient } from '../hooks/use-patient-queries';
import { usePatientCommand } from '../hooks/use-patient-links';
import type { Patient } from '../types/patient.types';
import { validationMessage } from '../utils/validation-message';
import { PatientPicker } from './patient-picker';

/**
 * Merge a duplicate into this record (J-01, J-02, J-03). Irreversible: the user compares both
 * records side by side, gives a reason and retypes the duplicate's file number.
 */
export function MergeDialog({ survivor, onClose }: { survivor: Patient; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [duplicateId, setDuplicate] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const duplicate = usePatient(duplicateId ?? '');
  const command = usePatientCommand({
    run: (body: Schemas['PatientMergeInput'], key) => mergePatient(survivor.id, body, key),
    onDone: onClose,
  });
  const row = (label: string, a: string | null | undefined, b: string | null | undefined) => (
    <tr className={a !== b ? 'bg-amber-50' : undefined}>
      <th scope="row" className="py-1 pe-2 text-start font-normal text-slate-500">
        {label}
      </th>
      <td className="py-1 pe-2">{a ?? '—'}</td>
      <td className="py-1">{b ?? '—'}</td>
    </tr>
  );
  const d = duplicate.data;
  const findErrors = () => {
    const next: Record<string, string> = {};
    if (!duplicateId) next.duplicatePatientId = 'required';
    if (reason.trim().length < 10) next.reason = reason.trim() ? 'too_short' : 'required';
    if (!d || confirm.trim().toUpperCase() !== d.mrn.toUpperCase()) next.confirmMrn = 'mismatch';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent
        title={t('patients.merge.title')}
        description={t('patients.merge.description')}
        className="max-w-3xl"
      >
        <form
          noValidate
          className="space-y-3"
          data-testid="merge-form"
          onSubmit={(e) => {
            e.preventDefault();
            const next = findErrors();
            setErrors(next);
            if (Object.keys(next).length || !duplicateId) return;
            void command
              .submit({
                duplicatePatientId: duplicateId,
                reason: reason.trim(),
                confirmMrn: confirm.trim(),
                rowVersion: survivor.rowVersion,
              })
              .then((r) => {
                if (r.status === 'rejected')
                  setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
              });
          }}
        >
          <PatientPicker
            patientId={duplicateId}
            onChange={setDuplicate}
            labels={{
              label: t('patients.merge.duplicate'),
              placeholder: t('patients.merge.placeholder'),
              noResults: t('patients.merge.noResults'),
              change: t('patients.merge.change'),
              notActive: t('patients.merge.notActive'),
            }}
          />
          {errors.duplicatePatientId ? (
            <p className="text-xs text-red-700">
              {validationMessage(t, errors.duplicatePatientId)}
            </p>
          ) : null}
          {d ? (
            <table className="w-full text-sm" data-testid="merge-compare">
              <caption className="mb-1 text-start font-semibold">
                {t('patients.merge.compare')}
              </caption>
              <thead>
                <tr className="text-xs text-slate-500">
                  <th scope="col" />
                  <th scope="col" className="text-start">
                    {t('patients.merge.keep')}
                  </th>
                  <th scope="col" className="text-start">
                    {t('patients.merge.remove')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {row(t('patients.fields.fullNameAr'), survivor.fullNameAr, d.fullNameAr)}
                {row('MRN', survivor.mrn, d.mrn)}
                {row(t('patients.fields.nationalId'), survivor.nationalId, d.nationalId)}
                {row(
                  t('patients.fields.birthDate'),
                  formatDate(survivor.birthDate, i18n.language),
                  formatDate(d.birthDate, i18n.language),
                )}
                {row(t('patients.fields.phone'), survivor.phone, d.phone)}
              </tbody>
            </table>
          ) : null}
          <InlineAlert tone="danger" title={t('patients.merge.description')} />
          <FormField
            label={t('patients.merge.reason')}
            required
            error={validationMessage(t, errors.reason)}
          >
            <Textarea
              rows={2}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
          <FormField
            label={t('patients.merge.confirmMrn')}
            required
            hint={d ? <Ltr>{d.mrn}</Ltr> : undefined}
            error={validationMessage(t, errors.confirmMrn)}
          >
            <Input dir="ltr" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </FormField>
          <MutationOutcomeAlert
            outcome={command.outcome}
            onVerify={() => void command.verify()}
            hideKinds={['validation']}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={command.isPending}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              {...readiness}
              variant="danger"
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked}
              data-testid="confirm-merge"
            >
              {t('patients.merge.submit')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
