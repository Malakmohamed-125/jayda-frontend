import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { useFormReadiness } from '@/components/forms/use-form-readiness';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ErrorState } from '@/components/feedback/error-state';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { applyFieldErrors } from '@/lib/api/apply-field-errors';
import { toApiError } from '@/lib/api/api-error';
import { hospitalDate } from '@/lib/dates/format';
import { normalizeDigits } from '@/lib/validation/egyptian-national-id';
import { useAddRelatedPerson, useUpdateRelatedPerson } from '../hooks/use-related-person-mutations';
import {
  createRelatedPersonSchema,
  emptyRelatedPerson,
  RELATIONS,
  type RelatedPersonFormInput,
  type RelatedPersonFormValues,
} from '../schemas/related-person.schema';
import type { RelatedPerson, RelatedPersonInput } from '../types/patient.types';
import { validationMessage } from '../utils/validation-message';
import { usePatient } from '../hooks/use-patient-queries';

const FIELDS = Object.keys(emptyRelatedPerson);

function toInput(values: RelatedPersonFormValues): RelatedPersonInput {
  return {
    relation: values.relation,
    fullName: values.fullName.replace(/\s+/g, ' '),
    nationalId: values.nationalId ? normalizeDigits(values.nationalId) : null,
    phone: values.phone ? normalizeDigits(values.phone) : null,
    isGuarantor: values.isGuarantor,
    isConsentSignatory: values.isConsentSignatory,
    linkedPatientId: null,
  };
}

function toForm(person: RelatedPerson): RelatedPersonFormInput {
  return {
    relation: person.relation,
    fullName: person.fullName,
    nationalId: person.nationalId ?? '',
    phone: person.phone ?? '',
    isGuarantor: person.isGuarantor,
    isConsentSignatory: person.isConsentSignatory,
  };
}

/** Add or edit a related person. Rendered only while open so each opening starts clean. */
export function RelatedPersonDialog({
  patientId,
  person,
  onClose,
}: {
  patientId: string;
  person: RelatedPerson | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // The patient's own national ID may not be reused by a relative (CL-12); the server checks too.
  const patientNationalId = usePatient(patientId).data?.nationalId ?? null;
  const schema = useMemo(
    () => createRelatedPersonSchema(hospitalDate(), patientNationalId),
    [patientNationalId],
  );
  const form = useForm<RelatedPersonFormInput, unknown, RelatedPersonFormValues>({
    resolver: zodResolver(schema),
    defaultValues: person ? toForm(person) : emptyRelatedPerson,
  });
  const add = useAddRelatedPerson(patientId, () => {
    toast.success(t('patients.related.saved'));
    onClose();
  });
  const update = useUpdateRelatedPerson(patientId);
  const err = (code: string | undefined) => validationMessage(t, code);
  const { errors } = form.formState;
  const pending = add.isPending || update.isPending;
  const readiness = useFormReadiness(schema, form.control);

  const onSubmit = form.handleSubmit(async (values) => {
    const body = toInput(values);
    if (person) {
      try {
        await update.mutateAsync({ personId: person.id, body: { ...person, ...body } });
        toast.success(t('patients.related.saved'));
        onClose();
      } catch (error) {
        applyFieldErrors(toApiError(error), form.setError, FIELDS);
      }
      return;
    }
    const result = await add.submit(body);
    if (result.status === 'rejected') applyFieldErrors(result.error, form.setError, FIELDS);
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        title={person ? t('patients.related.dialogEdit') : t('patients.related.dialogAdd')}
      >
        <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-3">
          <FormField
            label={t('patients.related.relation')}
            error={err(errors.relation?.message)}
            required
          >
            <NativeSelect {...form.register('relation')}>
              <option value="">{t('patients.placeholders.select')}</option>
              {RELATIONS.map((r) => (
                <option key={r} value={r}>
                  {t(`patients.related.relations.${r}`)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField
            label={t('patients.related.fullName')}
            error={err(errors.fullName?.message)}
            required
          >
            <Input {...form.register('fullName')} autoComplete="off" />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label={t('patients.related.nationalId')}
              error={err(errors.nationalId?.message)}
            >
              <Input
                {...form.register('nationalId')}
                dir="ltr"
                inputMode="numeric"
                maxLength={14}
              />
            </FormField>
            <FormField label={t('patients.related.phone')} error={err(errors.phone?.message)}>
              <Input {...form.register('phone')} dir="ltr" inputMode="tel" />
            </FormField>
          </div>
          {(['isGuarantor', 'isConsentSignatory'] as const).map((name) => (
            <Controller
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(v) => {
                      field.onChange(v === true);
                    }}
                  />
                  {t(`patients.related.${name}`)}
                </label>
              )}
            />
          ))}
          {person && update.isError && toApiError(update.error).kind !== 'validation' ? (
            <ErrorState error={update.error} />
          ) : null}
          {!person ? (
            <MutationOutcomeAlert
              outcome={add.outcome}
              onVerify={() => void add.verify()}
              hideKinds={['validation']}
            />
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
              {t('common.actions.cancel')}
            </Button>
            <SubmitButton
              ready={readiness.ready}
              missing={readiness.missing}
              disabled={pending || add.isBlocked}
              pending={pending}
              pendingLabel={t('common.states.saving')}
            >
              {t('common.actions.save')}
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
