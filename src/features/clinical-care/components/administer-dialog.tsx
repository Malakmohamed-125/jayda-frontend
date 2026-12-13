import { ScanBarcode } from 'lucide-react';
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
import type { Schemas } from '@/lib/api/schema';
import { formatTime } from '@/lib/dates/format';
import { givePrnDose, recordAdministration } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useFieldErrorText } from '../utils/form-errors';
import { ProvisionalNote } from './provisional-note';

type Outcome = Schemas['AdministrationRecord']['status'];

/**
 * Records one dose (scheduled or PRN). The barcode check compares the scanned code with the
 * catalogue barcode; a mismatch blocks "given". Giving without a scan is allowed but recorded
 * as unconfirmed (provisional C-33, until the hospital decides whether scanning is mandatory).
 */
export function AdministerDialog({
  order,
  dose,
  item,
  onClose,
}: {
  order: Schemas['MedicationOrder'];
  dose: Schemas['MedicationAdministration'] | null;
  item: Schemas['MedicationItem'] | undefined;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const errorText = useFieldErrorText();
  const [status, setStatus] = useState<Outcome>('given');
  const [scan, setScan] = useState('');
  const [batchRef, setBatchRef] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const scanned = scan.trim();
  const expected = item?.barcode ?? null;
  const mismatch = scanned !== '' && expected !== null && scanned !== expected;
  const confirmed = scanned !== '' && expected !== null && scanned === expected;
  const command = useClinicalCommand({
    run: (_: null, key) =>
      dose
        ? recordAdministration(
            dose.id,
            {
              status,
              rowVersion: dose.rowVersion,
              reason: reason.trim() || null,
              batchRef: batchRef.trim() || null,
              barcodeConfirmed: status === 'given' && confirmed,
            },
            key,
          )
        : givePrnDose(
            order.id,
            {
              reason: reason.trim(),
              batchRef: batchRef.trim() || null,
              barcodeConfirmed: confirmed,
            },
            key,
          ),
    invalidate: [[...clinicalKeys.all, 'medication-chart'], clinicalKeys.patient(order.patientId)],
    onDone: onClose,
  });
  const name = i18n.language === 'en' ? order.itemNameEn : order.itemNameAr;
  const findErrors = () => {
    const next: Record<string, string> = {};
    const needsReason = !dose || status !== 'given';
    if (needsReason && reason.trim().length < 2) next.reason = 'required';
    if ((status === 'given' || !dose) && mismatch) next.scan = 'mismatch';
    return next;
  };
  const readiness = formReadiness(findErrors());
  return (
    <Dialog open onOpenChange={(o) => !o && !command.isPending && onClose()}>
      <DialogContent
        title={dose ? t('clinical.meds.recordDose') : t('clinical.meds.givePrn')}
        description={`${name} · ${order.dose} ${order.doseUnit} · ${order.route}${dose?.scheduledAt ? ` · ${formatTime(dose.scheduledAt, i18n.language)}` : ''}`}
      >
        <form
          noValidate
          className="space-y-3"
          data-testid="administer-form"
          onSubmit={(e) => {
            e.preventDefault();
            const next = findErrors();
            setErrors(next);
            if (Object.keys(next).length) return;
            void command.submit(null).then((r) => {
              if (r.status === 'rejected')
                setErrors(Object.fromEntries(r.error.fieldErrors.map((f) => [f.field, f.code])));
            });
          }}
        >
          {dose ? (
            <FormField label={t('clinical.meds.outcome')}>
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as Outcome)}>
                {(['given', 'held', 'refused', 'missed'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(`clinical.meds.adminStatus.${s}`)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          ) : null}
          {status === 'given' || !dose ? (
            <>
              <FormField
                label={
                  <span className="flex items-center gap-1">
                    <ScanBarcode aria-hidden="true" className="size-4" />
                    {t('clinical.meds.scan')}
                  </span>
                }
                hint={expected ? t('clinical.meds.scanHint') : t('clinical.meds.noBarcode')}
                error={mismatch ? t('clinical.meds.scanMismatch') : undefined}
              >
                <Input
                  dir="ltr"
                  value={scan}
                  onChange={(e) => setScan(e.target.value)}
                  autoComplete="off"
                  data-testid="barcode-input"
                />
              </FormField>
              {confirmed ? <InlineAlert tone="success" title={t('clinical.meds.scanOk')} /> : null}
              {!confirmed && !mismatch && expected ? (
                <p className="text-xs text-amber-800">{t('clinical.meds.unconfirmed')}</p>
              ) : null}
              <FormField label={t('clinical.meds.batchRef')}>
                <Input
                  dir="ltr"
                  value={batchRef}
                  maxLength={60}
                  onChange={(e) => setBatchRef(e.target.value)}
                />
              </FormField>
            </>
          ) : null}
          {!dose || status !== 'given' ? (
            <FormField
              label={dose ? t('clinical.common.reason') : t('clinical.meds.prnReason')}
              required
              error={errorText(errors.reason)}
            >
              <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
            </FormField>
          ) : null}
          {errors.status === 'out_of_range' ? (
            <InlineAlert tone="warning" title={t('clinical.meds.tooEarly')} />
          ) : null}
          <ProvisionalNote assumption="C-31" />
          <MutationOutcomeAlert
            outcome={command.outcome}
            onVerify={() => void command.verify()}
            hideKinds={['validation']}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common.actions.close')}
            </Button>
            <SubmitButton
              {...readiness}
              pending={command.isPending}
              pendingLabel={t('common.states.saving')}
              disabled={command.isPending || command.isBlocked}
            >
              {t('clinical.meds.record')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
