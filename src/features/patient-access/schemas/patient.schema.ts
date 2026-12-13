import { z } from 'zod';
import { ARABIC_NAME } from '@/lib/validation/arabic-text';
import {
  GOVERNORATE_CODES,
  normalizeDigits,
  parseNationalId,
} from '@/lib/validation/egyptian-national-id';

/**
 * Patient demographic form schema.
 *
 * PROVISIONAL RULES (A-01, A-02, A-11): required fields, name and phone formats are not yet
 * approved by the hospital. They are centralised here so they can be changed in one place.
 * The backend remains the authority for validation.
 *
 * Error messages are i18n keys under `patients.validation.*`.
 */
export const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;
export const MARITAL_STATUSES = ['single', 'married', 'divorced', 'widowed'] as const;
export const IDENTIFIER_SYSTEMS = ['BLUESOFT_CARD', 'PAPER_FILE', 'PASSPORT', 'OTHER'] as const;
export const NATIONALITIES = [
  'EG',
  'SD',
  'SY',
  'PS',
  'LY',
  'SA',
  'YE',
  'IQ',
  'JO',
  'LB',
  'AE',
  'KW',
  'GB',
  'US',
] as const;

/** Egyptian mobile (A-11): 01[0125] + 8 digits. */
export const EGYPT_MOBILE = /^01[0125]\d{8}$/;
const INTERNATIONAL_PHONE = /^\+?\d{7,15}$/;
const LATIN_NAME = /^[A-Za-z][A-Za-z .'-]*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const optionalText = (max: number) => z.string().trim().max(max, 'too_long');

/** PROVISIONAL (CL-05): a passport number is exactly 9 letters or digits, no more, no less. */
export const PASSPORT_NUMBER = /^[A-Za-z0-9]{9}$/;
export const PASSPORT_LENGTH = 9;

export const identifierSchema = z
  .object({
    system: z.enum(IDENTIFIER_SYSTEMS, { error: 'required' }),
    value: z.string().trim().min(1, 'required').max(40, 'too_long'),
    /** Photo of the document (data URL), taken with the camera or chosen from photos (CL-05). */
    documentImage: z.string().nullable().optional(),
  })
  .superRefine((identifier, ctx) => {
    if (
      identifier.system === 'PASSPORT' &&
      identifier.value !== '' &&
      !PASSPORT_NUMBER.test(identifier.value)
    ) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'passport_length' });
    }
  });

/**
 * @param mode "full" for registration and edit (CL-04, CL-09: English name, national ID and
 * e-mail required). "quick" for the booking fallback (FAP B3): saved as unverified with the
 * minimum and completed at check-in, so those three fields stay optional there.
 */
/** One related person on Register patient (10 Dec): relationship and name required. */
export const registrationRelatedPersonSchema = z.object({
  relation: z
    .enum(['', 'spouse', 'guarantor', 'guardian', 'consent_signatory'])
    .refine((v) => v !== '', 'required'),
  fullName: z.string().trim().min(2, 'required').max(120, 'too_long'),
  nationalId: z.string().trim(),
  phone: z.string().trim(),
});

export function createPatientFormSchema(today: string, mode: 'full' | 'quick' = 'full') {
  const quick = mode === 'quick';
  return z
    .object({
      fullNameAr: z
        .string()
        .trim()
        .min(1, 'required')
        .max(120, 'too_long')
        .refine((v) => v === '' || ARABIC_NAME.test(v), 'arabic_only')
        .refine((v) => v.split(/\s+/).filter(Boolean).length >= 2, 'name_two_parts'),
      // Required since 6 Dec (CL-04). Exceptions for foreign patients are an open decision.
      fullNameEn: z
        .string()
        .trim()
        .min(quick ? 0 : 1, 'required')
        .max(120, 'too_long')
        .refine((v) => v === '' || LATIN_NAME.test(v), 'latin_only'),
      // Required since 7 Dec (CL-09). Newborns use the separate newborn registration.
      nationalId: z
        .string()
        .trim()
        .min(quick ? 0 : 1, 'required'),
      birthDate: z.string().min(1, 'required').regex(ISO_DATE, 'invalid_format'),
      sex: z
        .enum(['', 'female', 'male'])
        .refine((v) => v !== '', 'required')
        .transform((v): 'female' | 'male' => (v === 'male' ? 'male' : 'female')),
      nationality: z.string().length(2, 'required'),
      religion: optionalText(40),
      maritalStatus: z.union([z.enum(MARITAL_STATUSES), z.literal('')]),
      bloodGroup: z.union([z.enum(BLOOD_GROUPS), z.literal('')]),
      phone: z.string().trim().min(1, 'required'),
      whatsapp: z.string().trim(),
      // Required since 6 Dec (CL-04).
      email: z
        .string()
        .trim()
        .min(quick ? 0 : 1, 'required')
        .max(120, 'too_long')
        .refine((v) => v === '' || z.email().safeParse(v).success, 'invalid_email'),
      address: optionalText(250),
      governorate: z.union([
        z.enum(Object.keys(GOVERNORATE_CODES) as [string, ...string[]]),
        z.literal(''),
      ]),
      occupation: optionalText(80),
      referralSource: optionalText(120),
      identifiers: z.array(identifierSchema).max(10),
      /** People related to the patient, recorded during registration (10 Dec). */
      relatedPersons: z.array(registrationRelatedPersonSchema).max(5),
      /** Receptionist checked an official identity document (A-04). Maps to verificationStatus. */
      identityVerified: z.boolean(),
    })
    .superRefine((values, ctx) => {
      // National ID: format + consistency with birth date and sex (cross-field).
      if (values.nationalId !== '') {
        const parsed = parseNationalId(values.nationalId, today);
        if (!parsed.ok) {
          ctx.addIssue({ code: 'custom', path: ['nationalId'], message: `nid_${parsed.error}` });
        } else {
          if (values.birthDate && values.birthDate !== parsed.value.birthDate) {
            ctx.addIssue({
              code: 'custom',
              path: ['birthDate'],
              message: 'nid_birth_date_mismatch',
            });
          }
          if (values.sex !== parsed.value.sex) {
            ctx.addIssue({ code: 'custom', path: ['sex'], message: 'nid_sex_mismatch' });
          }
        }
      }
      if (values.birthDate && ISO_DATE.test(values.birthDate)) {
        if (values.birthDate > today)
          ctx.addIssue({ code: 'custom', path: ['birthDate'], message: 'future_date' });
        if (values.birthDate < '1900-01-01')
          ctx.addIssue({ code: 'custom', path: ['birthDate'], message: 'out_of_range' });
      }
      const phoneRule = values.nationality === 'EG' ? EGYPT_MOBILE : INTERNATIONAL_PHONE;
      for (const field of ['phone', 'whatsapp'] as const) {
        const value = normalizeDigits(values[field]);
        if (value !== '' && !phoneRule.test(value) && !EGYPT_MOBILE.test(value)) {
          ctx.addIssue({ code: 'custom', path: [field], message: 'invalid_phone' });
        }
      }
      // Related persons: national ID format and not the patient's own (CL-12), mobile format.
      values.relatedPersons.forEach((person, index) => {
        if (person.nationalId !== '') {
          const parsedRelated = parseNationalId(person.nationalId, today);
          if (!parsedRelated.ok) {
            ctx.addIssue({
              code: 'custom',
              path: ['relatedPersons', index, 'nationalId'],
              message: `nid_${parsedRelated.error}`,
            });
          } else if (
            values.nationalId !== '' &&
            normalizeDigits(person.nationalId) === normalizeDigits(values.nationalId)
          ) {
            ctx.addIssue({
              code: 'custom',
              path: ['relatedPersons', index, 'nationalId'],
              message: 'same_as_patient',
            });
          }
        }
        if (person.phone !== '' && !EGYPT_MOBILE.test(normalizeDigits(person.phone))) {
          ctx.addIssue({
            code: 'custom',
            path: ['relatedPersons', index, 'phone'],
            message: 'invalid_phone',
          });
        }
      });
      // Identifier values must be unique per system (FAP B6 patient_identifier).
      const seen = new Set<string>();
      values.identifiers.forEach((identifier, index) => {
        const key = `${identifier.system}:${identifier.value.trim()}`;
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: ['identifiers', index, 'value'],
            message: 'duplicate_identifier',
          });
        }
        seen.add(key);
      });
    });
}

/** Raw form state (what the inputs hold). */
export type PatientFormInput = z.input<ReturnType<typeof createPatientFormSchema>>;
/** Validated form output. */
export type PatientFormValues = z.output<ReturnType<typeof createPatientFormSchema>>;

export const emptyPatientForm: PatientFormInput = {
  fullNameAr: '',
  fullNameEn: '',
  nationalId: '',
  birthDate: '',
  sex: '',
  nationality: 'EG',
  religion: '',
  maritalStatus: '',
  bloodGroup: '',
  phone: '',
  whatsapp: '',
  email: '',
  address: '',
  governorate: '',
  occupation: '',
  referralSource: '',
  identifiers: [],
  relatedPersons: [],
  identityVerified: false,
};
