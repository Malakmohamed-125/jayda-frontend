import { z } from 'zod';
import { normalizeDigits, parseNationalId } from '@/lib/validation/egyptian-national-id';
import { EGYPT_MOBILE } from './patient.schema';

/** Related person (spouse, guarantor, guardian, relative). PROVISIONAL rules (A-01, A-11). */
export const RELATIONS = [
  'spouse',
  'guarantor',
  'guardian',
  'consent_signatory',
  'relative',
] as const;

/** The relationships offered on Register patient (Malak, 10 Dec). */
export const REGISTRATION_RELATIONS = [
  'spouse',
  'guarantor',
  'guardian',
  'consent_signatory',
] as const;

/**
 * @param patientNationalId the patient's own national ID: a relative or guarantor may not reuse
 * it (change log 7 Dec, CL-12).
 */
export function createRelatedPersonSchema(today: string, patientNationalId?: string | null) {
  return z
    .object({
      relation: z.union([z.enum(RELATIONS), z.literal('')]).refine((v) => v !== '', 'required'),
      fullName: z.string().trim().min(2, 'required').max(120, 'too_long'),
      nationalId: z.string().trim(),
      phone: z.string().trim(),
      isGuarantor: z.boolean(),
      isConsentSignatory: z.boolean(),
    })
    .superRefine((values, ctx) => {
      if (values.nationalId !== '') {
        const parsed = parseNationalId(values.nationalId, today);
        if (!parsed.ok) {
          ctx.addIssue({ code: 'custom', path: ['nationalId'], message: `nid_${parsed.error}` });
        } else if (
          patientNationalId &&
          normalizeDigits(values.nationalId) === normalizeDigits(patientNationalId)
        ) {
          ctx.addIssue({ code: 'custom', path: ['nationalId'], message: 'same_as_patient' });
        }
      }
      if (values.phone !== '' && !EGYPT_MOBILE.test(normalizeDigits(values.phone))) {
        ctx.addIssue({ code: 'custom', path: ['phone'], message: 'invalid_phone' });
      }
    });
}

export type RelatedPersonFormInput = z.input<ReturnType<typeof createRelatedPersonSchema>>;
export type RelatedPersonFormValues = z.output<ReturnType<typeof createRelatedPersonSchema>>;

export const emptyRelatedPerson: RelatedPersonFormInput = {
  relation: '',
  fullName: '',
  nationalId: '',
  phone: '',
  isGuarantor: false,
  isConsentSignatory: false,
};
