import type { TFunction } from 'i18next';
import type { patients } from '@/lib/i18n/locales/ar/patients';

type ValidationKey = keyof typeof patients.validation;
const KEYS = new Set<string>([
  'required',
  'too_long',
  'invalid_format',
  'out_of_range',
  'name_two_parts',
  'latin_only',
  'arabic_only',
  'same_as_patient',
  'invalid_email',
  'invalid_phone',
  'future_date',
  'duplicate_identifier',
  'passport_length',
  'nid_invalid_length',
  'nid_invalid_characters',
  'nid_invalid_century',
  'nid_invalid_date',
  'nid_future_date',
  'nid_invalid_governorate',
  'nid_birth_date_mismatch',
  'nid_sex_mismatch',
  'mismatch',
  'not_unique',
  'too_short',
  'invalid',
] satisfies ValidationKey[]);

/** Translate a schema/server validation code into a localized message. */
export function validationMessage(t: TFunction, code: string | undefined): string | undefined {
  if (!code) return undefined;
  const key: ValidationKey = KEYS.has(code) ? (code as ValidationKey) : 'invalid';
  return t(`patients.validation.${key}`);
}
