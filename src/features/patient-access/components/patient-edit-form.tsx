import { zodResolver } from '@hookform/resolvers/zod';
import { RotateCw, Save } from 'lucide-react';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { useFormReadiness } from '@/components/forms/use-form-readiness';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/feedback/error-state';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { useUnsavedChangesGuard } from '@/components/forms/use-unsaved-changes-guard';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { applyFieldErrors } from '@/lib/api/apply-field-errors';
import { toApiError } from '@/lib/api/api-error';
import { hospitalDate } from '@/lib/dates/format';
import { useUpdatePatient } from '../hooks/use-update-patient';
import {
  createPatientFormSchema,
  emptyPatientForm,
  type PatientFormInput,
  type PatientFormValues,
} from '../schemas/patient.schema';
import type { Patient } from '../types/patient.types';
import {
  toPatientFields,
  toPatientFormValues,
  toVerificationStatus,
} from '../utils/patient-form-mapper';
import { DuplicateCandidatesPanel } from './duplicate-candidates-panel';
import { PatientDemographicsFields } from './patient-demographics-fields';

const FORM_FIELDS = Object.keys(emptyPatientForm);

/** Edit demographics of an existing patient. Keyed by rowVersion by the page. */
export function PatientEditForm({
  patient,
  onSaved,
  onReloadLatest,
}: {
  patient: Patient;
  onSaved: (patient: Patient) => void;
  onReloadLatest: () => void;
}) {
  const { t } = useTranslation();
  const schema = useMemo(() => createPatientFormSchema(hospitalDate()), []);
  const form = useForm<PatientFormInput, unknown, PatientFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toPatientFormValues(patient),
    mode: 'onTouched',
  });
  const update = useUpdatePatient(patient.id);
  const readiness = useFormReadiness(schema, form.control);
  const identityVerified = useWatch({ control: form.control, name: 'identityVerified' });
  const error = update.isError ? toApiError(update.error) : null;
  const conflict = error?.code === 'VERSION_CONFLICT';
  const duplicates = error?.code === 'DUPLICATE_PATIENT' ? error.duplicates : [];
  const unsavedDialog = useUnsavedChangesGuard(form.formState.isDirty && !update.isSuccess);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = await update.mutateAsync({
        ...toPatientFields(values),
        verificationStatus: toVerificationStatus(values),
        rowVersion: patient.rowVersion,
      });
      form.reset(toPatientFormValues(saved));
      onSaved(saved);
    } catch (e) {
      const apiError = toApiError(e);
      if (apiError.kind === 'validation') applyFieldErrors(apiError, form.setError, FORM_FIELDS);
    }
  });

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      noValidate
      aria-busy={update.isPending}
      className="space-y-4"
    >
      <PatientDemographicsFields form={form} />
      <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <Checkbox
          id="identity-verified"
          checked={identityVerified}
          onCheckedChange={(v) => {
            form.setValue('identityVerified', v === true, { shouldDirty: true });
          }}
        />
        <label htmlFor="identity-verified" className="text-sm font-semibold text-slate-800">
          {t('patients.registration.identityVerified')}
        </label>
      </div>

      {conflict ? (
        <InlineAlert
          tone="danger"
          title={t('patients.edit.conflictTitle')}
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                form.reset(undefined, { keepValues: false });
                onReloadLatest();
              }}
            >
              <RotateCw aria-hidden="true" />
              {t('patients.edit.reload')}
            </Button>
          }
        >
          {t('patients.edit.conflictDescription')}
        </InlineAlert>
      ) : duplicates.length > 0 ? (
        <DuplicateCandidatesPanel
          candidates={duplicates}
          confirmedDifferent={false}
          onConfirmedDifferentChange={() => undefined}
          showConfirmError={false}
        />
      ) : error && error.kind !== 'validation' ? (
        <ErrorState error={update.error} />
      ) : null}

      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:-mx-6 lg:px-6">
        <SubmitButton
          size="lg"
          ready={readiness.ready}
          missing={readiness.missing}
          disabled={update.isPending || conflict}
          pending={update.isPending}
          pendingLabel={t('common.states.saving')}
          icon={<Save aria-hidden="true" />}
        >
          {t('patients.edit.submit')}
        </SubmitButton>
      </div>
      {unsavedDialog}
    </form>
  );
}
