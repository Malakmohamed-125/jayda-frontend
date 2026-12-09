import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormDateInput } from '@/components/forms/date-input';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ageInYears, formatDate, hospitalDate } from '@/lib/dates/format';
import { GOVERNORATE_CODES, parseNationalId } from '@/lib/validation/egyptian-national-id';
import {
  BLOOD_GROUPS,
  IDENTIFIER_SYSTEMS,
  MARITAL_STATUSES,
  NATIONALITIES,
  PASSPORT_LENGTH,
  type PatientFormInput,
  type PatientFormValues,
} from '../schemas/patient.schema';
import { countryName, governorateName } from '../utils/display';
import { IdentifierDocumentPhoto } from './identifier-document-photo';
import { validationMessage } from '../utils/validation-message';

type PatientForm = UseFormReturn<PatientFormInput, unknown, PatientFormValues>;

/**
 * Demographic fields shared by registration and editing. Presentation + field wiring only:
 * no networking. National ID entry auto-fills birth date, sex and governorate.
 */
export function PatientDemographicsFields({ form }: { form: PatientForm }) {
  const { t, i18n } = useTranslation();
  const { register, formState, setValue, control } = form;
  const { errors } = formState;
  const identifiers = useFieldArray({ control, name: 'identifiers' });
  const today = hospitalDate();
  const [nationalId, birthDate] = useWatch({ control, name: ['nationalId', 'birthDate'] });
  const identifierValues = useWatch({ control, name: 'identifiers' });
  const parsed = nationalId ? parseNationalId(nationalId, today) : null;
  const err = (code: string | undefined) => validationMessage(t, code);

  const onNationalIdChange = (value: string) => {
    const result = parseNationalId(value, today);
    if (!result.ok) return;
    const options = { shouldValidate: true, shouldDirty: true } as const;
    setValue('birthDate', result.value.birthDate, options);
    setValue('sex', result.value.sex, options);
    setValue('governorate', result.value.governorate, options);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t('patients.registration.sections.identity')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            label={t('patients.fields.fullNameAr')}
            error={err(errors.fullNameAr?.message)}
            required
          >
            <Input
              autoComplete="off"
              placeholder={t('patients.placeholders.fullNameAr')}
              {...register('fullNameAr')}
            />
          </FormField>
          <FormField
            label={t('patients.fields.fullNameEn')}
            error={err(errors.fullNameEn?.message)}
            required
          >
            <Input dir="ltr" autoComplete="off" {...register('fullNameEn')} />
          </FormField>
          <FormField
            label={t('patients.fields.nationalId')}
            error={err(errors.nationalId?.message)}
            required
            hint={
              parsed?.ok
                ? t('patients.registration.derived', {
                    birthDate: formatDate(parsed.value.birthDate, i18n.language),
                    age: ageInYears(parsed.value.birthDate, today),
                    sex: t(`patients.sex.${parsed.value.sex}`),
                    governorate: governorateName(parsed.value.governorate, i18n.language) ?? '',
                  })
                : t('patients.registration.noNidHint')
            }
          >
            <Input
              dir="ltr"
              inputMode="numeric"
              autoComplete="off"
              maxLength={20}
              className="tabular font-mono"
              {...register('nationalId', {
                onChange: (e: { target: { value: string } }) => onNationalIdChange(e.target.value),
              })}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField
              label={t('patients.fields.birthDate')}
              error={err(errors.birthDate?.message)}
              hint={t('common.dateFormatHint')}
              required
            >
              <FormDateInput control={control} name="birthDate" />
            </FormField>
            <FormField label={t('patients.fields.age')}>
              <Input
                readOnly
                tabIndex={-1}
                value={birthDate && birthDate <= today ? String(ageInYears(birthDate, today)) : ''}
              />
            </FormField>
          </div>
          <FormField label={t('patients.fields.sex')} error={err(errors.sex?.message)} required>
            <NativeSelect {...register('sex')}>
              <option value="">{t('patients.placeholders.select')}</option>
              <option value="female">{t('patients.sex.female')}</option>
              <option value="male">{t('patients.sex.male')}</option>
            </NativeSelect>
          </FormField>
          <FormField
            label={t('patients.fields.nationality')}
            error={err(errors.nationality?.message)}
            required
          >
            <NativeSelect {...register('nationality')}>
              {NATIONALITIES.map((code) => (
                <option key={code} value={code}>
                  {countryName(code, i18n.language)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('patients.registration.sections.demographics')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <FormField
            label={t('patients.fields.maritalStatus')}
            error={err(errors.maritalStatus?.message)}
          >
            <NativeSelect {...register('maritalStatus')}>
              <option value="">{t('patients.placeholders.select')}</option>
              {MARITAL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`patients.maritalStatus.${s}`)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField
            label={t('patients.fields.bloodGroup')}
            error={err(errors.bloodGroup?.message)}
          >
            <NativeSelect dir="ltr" {...register('bloodGroup')}>
              <option value="">{t('patients.placeholders.select')}</option>
              {BLOOD_GROUPS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label={t('patients.fields.religion')} error={err(errors.religion?.message)}>
            <Input {...register('religion')} />
          </FormField>
          <FormField
            label={t('patients.fields.governorate')}
            error={err(errors.governorate?.message)}
          >
            <NativeSelect {...register('governorate')}>
              <option value="">{t('patients.placeholders.select')}</option>
              {Object.keys(GOVERNORATE_CODES).map((code) => (
                <option key={code} value={code}>
                  {governorateName(code, i18n.language)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField
            label={t('patients.fields.occupation')}
            error={err(errors.occupation?.message)}
          >
            <Input {...register('occupation')} />
          </FormField>
          <FormField
            label={t('patients.fields.referralSource')}
            error={err(errors.referralSource?.message)}
          >
            <Input {...register('referralSource')} />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('patients.registration.sections.contact')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <FormField label={t('patients.fields.phone')} error={err(errors.phone?.message)} required>
            <Input
              dir="ltr"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              className="font-mono"
              {...register('phone')}
            />
          </FormField>
          <FormField label={t('patients.fields.whatsapp')} error={err(errors.whatsapp?.message)}>
            <Input
              dir="ltr"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              className="font-mono"
              {...register('whatsapp')}
            />
          </FormField>
          <FormField label={t('patients.fields.email')} error={err(errors.email?.message)} required>
            <Input dir="ltr" type="email" autoComplete="off" {...register('email')} />
          </FormField>
          <FormField
            label={t('patients.fields.address')}
            error={err(errors.address?.message)}
            className="md:col-span-3"
          >
            <Input {...register('address')} />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('patients.registration.sections.identifiers')}</CardTitle>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              identifiers.append({ system: 'PAPER_FILE', value: '', documentImage: null })
            }
            disabled={identifiers.fields.length >= 10}
          >
            <Plus aria-hidden="true" />
            {t('patients.registration.addIdentifier')}
          </Button>
        </CardHeader>
        {identifiers.fields.length > 0 ? (
          <CardContent>
            <ul className="space-y-3">
              {identifiers.fields.map((field, index) => {
                const isPassport = identifierValues[index]?.system === 'PASSPORT';
                return (
                  <li
                    key={field.id}
                    className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 border-b border-slate-200 pb-3 last:border-b-0"
                  >
                    <FormField
                      label={t('patients.fields.identifierSystem')}
                      error={err(errors.identifiers?.[index]?.system?.message)}
                    >
                      <NativeSelect {...register(`identifiers.${index}.system`)}>
                        {IDENTIFIER_SYSTEMS.map((s) => (
                          <option key={s} value={s}>
                            {t(`patients.identifierSystems.${s}`)}
                          </option>
                        ))}
                      </NativeSelect>
                    </FormField>
                    <FormField
                      label={t('patients.fields.identifierValue')}
                      error={err(errors.identifiers?.[index]?.value?.message)}
                      hint={
                        isPassport
                          ? t('patients.registration.passportHint', { count: PASSPORT_LENGTH })
                          : undefined
                      }
                    >
                      <Input
                        dir="ltr"
                        className="font-mono"
                        maxLength={isPassport ? PASSPORT_LENGTH : 40}
                        autoCapitalize={isPassport ? 'characters' : undefined}
                        {...register(`identifiers.${index}.value`)}
                      />
                    </FormField>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('patients.registration.removeIdentifier', { index: index + 1 })}
                      onClick={() => identifiers.remove(index)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                    <IdentifierDocumentPhoto form={form} index={index} />
                  </li>
                );
              })}
            </ul>
          </CardContent>
        ) : null}
      </Card>
    </div>
  );
}
