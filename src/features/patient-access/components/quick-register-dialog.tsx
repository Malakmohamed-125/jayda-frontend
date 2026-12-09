import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { useFormReadiness } from '@/components/forms/use-form-readiness';
import { useTranslation } from 'react-i18next';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { Ltr } from '@/components/patient/bidi-text';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { FormDateInput } from '@/components/forms/date-input';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { applyFieldErrors } from '@/lib/api/apply-field-errors';
import { hospitalDate } from '@/lib/dates/format';
import { useRegisterPatient } from '../hooks/use-register-patient';
import {
  createPatientFormSchema,
  emptyPatientForm,
  type PatientFormInput,
  type PatientFormValues,
} from '../schemas/patient.schema';
import type { DuplicateCandidate } from '../types/patient.types';
import { patientDisplayName } from '../utils/display';
import { toPatientFields } from '../utils/patient-form-mapper';
import { validationMessage } from '../utils/validation-message';

const FIELDS = Object.keys(emptyPatientForm);

/**
 * Quick registration while booking (FAP B3 fallback: "book with name and phone marked
 * unverified"). Uses the same provisional rules as full registration (A-01); the record is
 * always saved as unverified and must be completed at check-in.
 */
export function QuickRegisterDialog({
  initialText,
  onRegistered,
  onClose,
}: {
  initialText: string;
  onRegistered: (patientId: string) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const schema = useMemo(() => createPatientFormSchema(hospitalDate(), 'quick'), []);
  const looksLikePhone = /^[\d٠-٩+]{6,}$/.test(initialText.trim());
  const form = useForm<PatientFormInput, unknown, PatientFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      ...emptyPatientForm,
      fullNameAr: looksLikePhone ? '' : initialText.trim(),
      phone: looksLikePhone ? initialText.trim() : '',
    },
  });
  const readiness = useFormReadiness(schema, form.control);
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const registration = useRegisterPatient((patient) => {
    onRegistered(patient.id);
  });
  const err = (code: string | undefined) => validationMessage(t, code);
  const { errors } = form.formState;
  const blocked = duplicates.some((d) => d.severity === 'block');

  const submit = (override: boolean) =>
    form.handleSubmit(async (values) => {
      const result = await registration.submit({
        ...toPatientFields(values),
        verificationStatus: 'unverified',
        ...(override
          ? {
              duplicateOverride: {
                confirmed: true,
                candidateIds: duplicates.map((d) => d.patient.id),
              },
            }
          : {}),
      });
      if (result.status !== 'rejected') return;
      if (result.error.code === 'DUPLICATE_PATIENT') setDuplicates(result.error.duplicates);
      else if (result.error.kind === 'validation')
        applyFieldErrors(result.error, form.setError, FIELDS);
    });

  return (
    <Dialog open onOpenChange={(open) => !open && !registration.isPending && onClose()}>
      <DialogContent
        title={t('patients.quick.title')}
        description={t('patients.quick.description')}
      >
        <form className="space-y-3" noValidate onSubmit={(e) => void submit(false)(e)}>
          <FormField
            label={t('patients.fields.fullNameAr')}
            error={err(errors.fullNameAr?.message)}
            required
          >
            <Input {...form.register('fullNameAr')} autoComplete="off" />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label={t('patients.fields.phone')}
              error={err(errors.phone?.message)}
              required
            >
              <Input {...form.register('phone')} dir="ltr" inputMode="tel" autoComplete="off" />
            </FormField>
            <FormField
              label={t('patients.fields.nationalId')}
              error={err(errors.nationalId?.message)}
            >
              <Input
                {...form.register('nationalId')}
                dir="ltr"
                inputMode="numeric"
                maxLength={14}
              />
            </FormField>
            <FormField
              label={t('patients.fields.birthDate')}
              error={err(errors.birthDate?.message)}
              required
            >
              <FormDateInput control={form.control} name="birthDate" />
            </FormField>
            <FormField label={t('patients.fields.sex')} error={err(errors.sex?.message)} required>
              <NativeSelect {...form.register('sex')}>
                <option value="">{t('patients.placeholders.select')}</option>
                <option value="female">{t('patients.sex.female')}</option>
                <option value="male">{t('patients.sex.male')}</option>
              </NativeSelect>
            </FormField>
          </div>

          {duplicates.length > 0 ? (
            <InlineAlert
              tone={blocked ? 'danger' : 'warning'}
              title={blocked ? t('patients.quick.blocked') : t('patients.quick.duplicatesTitle')}
            >
              <ul className="mt-2 space-y-2" data-testid="quick-duplicates">
                {duplicates.map((d) => (
                  <li key={d.patient.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {patientDisplayName(d.patient, i18n.language)}
                    </span>
                    <Ltr>{d.patient.mrn}</Ltr>
                    <span className="text-xs">{t(`patients.duplicates.match.${d.matchType}`)}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="ms-auto"
                      onClick={() => {
                        onRegistered(d.patient.id);
                      }}
                    >
                      {t('patients.quick.useExisting')}
                    </Button>
                  </li>
                ))}
              </ul>
              {!blocked ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-2"
                  disabled={registration.isPending}
                  onClick={() => void submit(true)()}
                >
                  {t('patients.quick.registerAnyway')}
                </Button>
              ) : null}
            </InlineAlert>
          ) : null}

          <MutationOutcomeAlert
            outcome={registration.outcome}
            onVerify={() => void registration.verify()}
            hideKinds={['validation', 'conflict']}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={registration.isPending}
            >
              {t('common.actions.cancel')}
            </Button>
            <SubmitButton
              ready={readiness.ready}
              missing={readiness.missing}
              disabled={registration.isPending || registration.isBlocked || duplicates.length > 0}
              pending={registration.isPending}
              pendingLabel={t('common.states.saving')}
            >
              {t('patients.quick.submit')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
