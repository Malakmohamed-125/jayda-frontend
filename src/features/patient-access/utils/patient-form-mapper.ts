import { normalizeDigits } from '@/lib/validation/egyptian-national-id';
import type { PatientFormInput, PatientFormValues } from '../schemas/patient.schema';
import type { Patient, PatientCreate, RelatedPersonInput } from '../types/patient.types';

const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

/** Form values → API fields (normalises digits, empty strings → null). */
export function toPatientFields(
  values: PatientFormValues,
): Omit<PatientCreate, 'verificationStatus' | 'duplicateOverride'> {
  return {
    fullNameAr: values.fullNameAr.trim().replace(/\s+/g, ' '),
    fullNameEn: orNull(values.fullNameEn),
    nationalId: orNull(normalizeDigits(values.nationalId)),
    birthDate: values.birthDate,
    sex: values.sex,
    nationality: values.nationality,
    religion: orNull(values.religion),
    maritalStatus: values.maritalStatus === '' ? null : values.maritalStatus,
    bloodGroup: values.bloodGroup === '' ? null : values.bloodGroup,
    phone: normalizeDigits(values.phone),
    whatsapp: orNull(normalizeDigits(values.whatsapp)),
    email: orNull(values.email),
    address: orNull(values.address),
    governorate: values.governorate === '' ? null : values.governorate,
    occupation: orNull(values.occupation),
    referralSource: orNull(values.referralSource),
    identifiers: values.identifiers.map((i) => ({
      system: i.system,
      value: i.value.trim(),
      documentImage: i.documentImage ?? null,
    })),
  };
}

/** Related persons entered on Register patient → API input (10 Dec). */
export function toRelatedPersonInputs(values: PatientFormValues): RelatedPersonInput[] {
  return values.relatedPersons.map((p) => ({
    relation: p.relation,
    fullName: p.fullName.trim().replace(/\s+/g, ' '),
    nationalId: orNull(normalizeDigits(p.nationalId)),
    phone: orNull(normalizeDigits(p.phone)),
    isGuarantor: p.relation === 'guarantor',
    isConsentSignatory: p.relation === 'consent_signatory',
    linkedPatientId: null,
  }));
}

export function toVerificationStatus(
  values: PatientFormValues,
): PatientCreate['verificationStatus'] {
  return values.identityVerified ? 'verified' : 'unverified';
}

/** API patient → form values (for editing). */
export function toPatientFormValues(patient: Patient): PatientFormInput {
  return {
    fullNameAr: patient.fullNameAr,
    fullNameEn: patient.fullNameEn ?? '',
    nationalId: patient.nationalId ?? '',
    birthDate: patient.birthDate,
    sex: patient.sex,
    nationality: patient.nationality,
    religion: patient.religion ?? '',
    maritalStatus: patient.maritalStatus ?? '',
    bloodGroup: patient.bloodGroup ?? '',
    phone: patient.phone,
    whatsapp: patient.whatsapp ?? '',
    email: patient.email ?? '',
    address: patient.address ?? '',
    governorate: patient.governorate ?? '',
    occupation: patient.occupation ?? '',
    referralSource: patient.referralSource ?? '',
    // MERGED_MRN identifiers are server-managed (kept by the server on update) and not editable.
    identifiers: patient.identifiers.flatMap((i) =>
      i.system === 'MERGED_MRN'
        ? []
        : [{ system: i.system, value: i.value, documentImage: i.documentImage ?? null }],
    ),
    // Related persons are managed on the profile after registration.
    relatedPersons: [],
    identityVerified: patient.verificationStatus === 'verified',
  };
}
