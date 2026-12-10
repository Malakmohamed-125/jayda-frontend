import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import type { PatientFormInput, PatientFormValues } from '../schemas/patient.schema';
import { REGISTRATION_RELATIONS } from '../schemas/related-person.schema';
import { validationMessage } from '../utils/validation-message';

type PatientForm = UseFormReturn<PatientFormInput, unknown, PatientFormValues>;

const MAX_PEOPLE = 5;

/**
 * Related persons on Register patient (Malak, 10 Dec): spouse, guarantor, guardian or consent
 * signatory, with their name, national ID and mobile. Saved with the patient in one request;
 * more can be added later from the profile's Related persons tab.
 */
export function RegistrationRelatedPersons({ form }: { form: PatientForm }) {
  const { t } = useTranslation();
  const { register, control, formState } = form;
  const people = useFieldArray({ control, name: 'relatedPersons' });
  const errors = formState.errors.relatedPersons;
  const err = (code: string | undefined) => validationMessage(t, code);
  return (
    <Card data-testid="registration-related-persons">
      <CardHeader>
        <div>
          <CardTitle>{t('patients.registration.sections.relatedPersons')}</CardTitle>
          <p className="text-xs text-slate-500">{t('patients.registration.relatedHint')}</p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => people.append({ relation: '', fullName: '', nationalId: '', phone: '' })}
          disabled={people.fields.length >= MAX_PEOPLE}
        >
          <Plus aria-hidden="true" />
          {t('patients.registration.addRelated')}
        </Button>
      </CardHeader>
      {people.fields.length > 0 ? (
        <CardContent>
          <ul className="space-y-3">
            {people.fields.map((field, index) => (
              <li
                key={field.id}
                className="grid items-end gap-3 border-b border-slate-200 pb-3 last:border-b-0 sm:grid-cols-[1fr_1.5fr_1fr_1fr_auto]"
                data-testid={`related-person-${String(index)}`}
              >
                <FormField
                  label={t('patients.related.relation')}
                  required
                  error={err(errors?.[index]?.relation?.message)}
                >
                  <NativeSelect {...register(`relatedPersons.${index}.relation`)}>
                    <option value="">{t('patients.placeholders.select')}</option>
                    {REGISTRATION_RELATIONS.map((r) => (
                      <option key={r} value={r}>
                        {t(`patients.related.relations.${r}`)}
                      </option>
                    ))}
                  </NativeSelect>
                </FormField>
                <FormField
                  label={t('patients.related.fullName')}
                  required
                  error={err(errors?.[index]?.fullName?.message)}
                >
                  <Input {...register(`relatedPersons.${index}.fullName`)} autoComplete="off" />
                </FormField>
                <FormField
                  label={t('patients.related.nationalId')}
                  error={err(errors?.[index]?.nationalId?.message)}
                >
                  <Input
                    {...register(`relatedPersons.${index}.nationalId`)}
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={14}
                  />
                </FormField>
                <FormField
                  label={t('patients.related.phone')}
                  error={err(errors?.[index]?.phone?.message)}
                >
                  <Input {...register(`relatedPersons.${index}.phone`)} dir="ltr" inputMode="tel" />
                </FormField>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('patients.registration.removeRelated', { index: index + 1 })}
                  onClick={() => people.remove(index)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      ) : null}
    </Card>
  );
}
