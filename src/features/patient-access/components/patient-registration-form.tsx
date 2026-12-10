import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { useFormReadiness } from '@/components/forms/use-form-readiness';
import { useTranslation } from 'react-i18next';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { useUnsavedChangesGuard } from '@/components/forms/use-unsaved-changes-guard';
import { Checkbox } from '@/components/ui/checkbox';
import { applyFieldErrors } from '@/lib/api/apply-field-errors';
import { hospitalDate } from '@/lib/dates/format';
import { useDuplicateCheck } from '../hooks/use-duplicate-check';
import { useRegisterPatient } from '../hooks/use-register-patient';
import {
  createPatientFormSchema,
  emptyPatientForm,
  type PatientFormInput,
  type PatientFormValues,
} from '../schemas/patient.schema';
import type { DuplicateCandidate, Patient } from '../types/patient.types';
import {
  toPatientFields,
  toRelatedPersonInputs,
  toVerificationStatus,
} from '../utils/patient-form-mapper';
import { DuplicateCandidatesPanel } from './duplicate-candidates-panel';
import { PatientDemographicsFields } from './patient-demographics-fields';
import { RegistrationRelatedPersons } from './registration-related-persons';

const FORM_FIELDS = Object.keys(emptyPatientForm);

/**
 * Registration form: React Hook Form + Zod + live duplicate check + safe submission.
 * Business rules live in the schema; networking lives in hooks; this component wires them.
 */
export function PatientRegistrationForm({
  onRegistered,
}: {
  onRegistered: (patient: Patient) => void;
}) {
  const { t } = useTranslation();
  const schema = useMemo(() => createPatientFormSchema(hospitalDate()), []);
  const form = useForm<PatientFormInput, unknown, PatientFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyPatientForm,
    mode: 'onTouched',
  });
  const [confirmedDifferent, setConfirmedDifferent] = useState(false);
  const [confirmError, setConfirmError] = useState(false);

  const registration = useRegisterPatient((patient) => {
    form.reset(emptyPatientForm); // clears dirty state before navigation away
    onRegistered(patient);
  });

  const [nationalId, fullNameAr, phone, birthDate, identityVerified] = useWatch({
    control: form.control,
    name: ['nationalId', 'fullNameAr', 'phone', 'birthDate', 'identityVerified'],
  });
  const liveCheck = useDuplicateCheck({ nationalId, fullNameAr, phone, birthDate });

  const serverDuplicates: DuplicateCandidate[] =
    registration.outcome.state === 'rejected' &&
    registration.outcome.error.code === 'DUPLICATE_PATIENT'
      ? registration.outcome.error.duplicates
      : [];
  const duplicateRejection = serverDuplicates.length > 0;
  const candidates = serverDuplicates.length > 0 ? serverDuplicates : (liveCheck.data ?? []);
  const hasBlocking = candidates.some((c) => c.severity === 'block');
  const warnIds = candidates.filter((c) => c.severity === 'warn').map((c) => c.patient.id);

  const unsavedDialog = useUnsavedChangesGuard(
    form.formState.isDirty && registration.outcome.state !== 'confirmed',
  );

  const onSubmit = form.handleSubmit(async (values) => {
    if (hasBlocking) return;
    if (warnIds.length > 0 && !confirmedDifferent) {
      setConfirmError(true);
      return;
    }
    setConfirmError(false);
    const result = await registration.submit({
      ...toPatientFields(values),
      verificationStatus: toVerificationStatus(values),
      ...(values.relatedPersons.length > 0
        ? { relatedPersons: toRelatedPersonInputs(values) }
        : {}),
      ...(warnIds.length > 0
        ? { duplicateOverride: { confirmed: true, candidateIds: warnIds } }
        : {}),
    });
    // Map server validation errors onto fields. Values are preserved (the form is not reset).
    if (result.status === 'rejected' && result.error.kind === 'validation') {
      applyFieldErrors(result.error, form.setError, FORM_FIELDS);
    }
  });

  // When a blocking duplicate appears, bring the warning at the top of the page into view.
  const duplicatesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = duplicatesRef.current;
    // jsdom (tests) has no scrollIntoView.
    if (hasBlocking && el && typeof el.scrollIntoView === 'function')
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hasBlocking]);
  const readiness = useFormReadiness(schema, form.control);
  const submitDisabled = registration.isPending || registration.isBlocked || hasBlocking;

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      noValidate
      aria-busy={registration.isPending}
      className="space-y-4"
    >
      {/* Duplicate warning first, at the top of the page (Malak, 10 Dec). */}
      {liveCheck.isFetching && candidates.length === 0 ? (
        <p role="status" className="text-sm text-slate-500">
          {t('patients.duplicates.checking')}
        </p>
      ) : null}
      <div ref={duplicatesRef} className="scroll-mt-24">
        <DuplicateCandidatesPanel
          candidates={candidates}
          confirmedDifferent={confirmedDifferent}
          onConfirmedDifferentChange={(value) => {
            setConfirmedDifferent(value);
            if (value) setConfirmError(false);
          }}
          showConfirmError={confirmError}
        />
      </div>
      <p className="text-xs text-slate-500">{t('common.requiredHint')}</p>
      <PatientDemographicsFields form={form} />
      <RegistrationRelatedPersons form={form} />

      <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <Checkbox
          id="identity-verified"
          checked={identityVerified}
          onCheckedChange={(v) =>
            form.setValue('identityVerified', v === true, { shouldDirty: true })
          }
        />
        <div>
          <label htmlFor="identity-verified" className="text-sm font-semibold text-slate-800">
            {t('patients.registration.identityVerified')}
          </label>
          <p className="text-xs text-slate-500">
            {t('patients.registration.identityVerifiedHint')}
          </p>
        </div>
      </div>

      <MutationOutcomeAlert
        outcome={registration.outcome}
        onVerify={() => void registration.verify()}
        hideKinds={duplicateRejection ? ['validation', 'conflict'] : ['validation']}
      />

      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:-mx-6 lg:px-6">
        <SubmitButton
          size="lg"
          ready={readiness.ready}
          missing={readiness.missing}
          disabled={submitDisabled}
          pending={registration.isPending}
          pendingLabel={t('patients.registration.submitting')}
          icon={<Save aria-hidden="true" />}
        >
          {t('patients.registration.submit')}
        </SubmitButton>
      </div>
      {unsavedDialog}
    </form>
  );
}
