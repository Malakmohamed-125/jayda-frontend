import { describe, expect, it } from 'vitest';
import {
  createPatientFormSchema,
  emptyPatientForm,
  type PatientFormInput,
} from '../schemas/patient.schema';
import { createRelatedPersonSchema, emptyRelatedPerson } from '../schemas/related-person.schema';

const TODAY = '2026-12-07';
const schema = createPatientFormSchema(TODAY);

const valid: PatientFormInput = {
  ...emptyPatientForm,
  fullNameAr: 'سلمى عادل حسن',
  fullNameEn: 'Salma Adel Hassan',
  email: 'salma@example.test',
  nationalId: '29504120102248',
  birthDate: '1995-04-12',
  sex: 'female',
  nationality: 'EG',
  phone: '01011112222',
};

function issues(input: PatientFormInput) {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}:${i.message}`);
}

describe('patient form schema (provisional rules A-01, A-02, A-11)', () => {
  it('accepts a complete synthetic patient', () => {
    expect(issues(valid)).toEqual([]);
  });

  it('requires the provisional minimum fields', () => {
    const result = issues(emptyPatientForm);
    expect(result).toEqual(
      expect.arrayContaining([
        'fullNameAr:required',
        'birthDate:required',
        'sex:required',
        'phone:required',
      ]),
    );
  });

  it('requires at least two name parts', () => {
    expect(issues({ ...valid, fullNameAr: 'سلمى' })).toContain('fullNameAr:name_two_parts');
  });

  it('requires the national ID, English name and e-mail on full registration (CL-04, CL-09)', () => {
    expect(issues({ ...valid, nationalId: '', fullNameEn: '', email: '' })).toEqual(
      expect.arrayContaining(['nationalId:required', 'fullNameEn:required', 'email:required']),
    );
  });

  it('keeps them optional for a quick registration from booking (FAP B3 fallback)', () => {
    const quick = createPatientFormSchema(TODAY, 'quick');
    expect(quick.safeParse({ ...valid, nationalId: '', fullNameEn: '', email: '' }).success).toBe(
      true,
    );
  });

  it('accepts only Arabic letters in the Arabic name (CL-03)', () => {
    expect(issues({ ...valid, fullNameAr: 'Salma عادل' })).toContain('fullNameAr:arabic_only');
    expect(issues({ ...valid, fullNameAr: 'سلمى ٣ حسن' })).toContain('fullNameAr:arabic_only');
    expect(issues({ ...valid, fullNameAr: 'آلاء عبدالله الشّافعي' })).toEqual([]);
  });

  it('rejects a malformed national ID', () => {
    expect(issues({ ...valid, nationalId: '2950412' })).toContain('nationalId:nid_invalid_length');
  });

  it('flags birth date and sex that contradict the national ID', () => {
    const result = issues({ ...valid, birthDate: '1995-04-13', sex: 'male' });
    expect(result).toContain('birthDate:nid_birth_date_mismatch');
    expect(result).toContain('sex:nid_sex_mismatch');
  });

  it('rejects future and implausibly old birth dates', () => {
    expect(issues({ ...valid, nationalId: '', birthDate: '2027-01-01' })).toContain(
      'birthDate:future_date',
    );
    expect(issues({ ...valid, nationalId: '', birthDate: '1899-12-31' })).toContain(
      'birthDate:out_of_range',
    );
  });

  it('validates Egyptian mobiles and accepts Arabic-Indic digits', () => {
    expect(issues({ ...valid, phone: '01311112222' })).toContain('phone:invalid_phone');
    expect(issues({ ...valid, phone: '٠١٠١١١١٢٢٢٢' })).toEqual([]);
  });

  it('accepts international numbers for non-Egyptian patients', () => {
    expect(
      issues({ ...valid, nationalId: '', nationality: 'GB', phone: '+447700900123' }),
    ).not.toContain('phone:invalid_phone');
  });

  it('accepts only Latin letters in the English name', () => {
    expect(issues({ ...valid, fullNameEn: 'سلمى' })).toContain('fullNameEn:latin_only');
    expect(issues({ ...valid, fullNameEn: "Salma O'Hara" })).toEqual([]);
  });

  it('rejects duplicate identifiers within the same system', () => {
    const result = issues({
      ...valid,
      identifiers: [
        { system: 'PAPER_FILE', value: '123' },
        { system: 'PAPER_FILE', value: ' 123 ' },
        { system: 'PASSPORT', value: 'A12345678' },
      ],
    });
    expect(result).toEqual(['identifiers.1.value:duplicate_identifier']);
  });

  it('accepts a passport number of exactly 9 letters or digits, no more, no less (CL-05)', () => {
    const passport = (value: string) =>
      issues({ ...valid, identifiers: [{ system: 'PASSPORT', value }] });
    expect(passport('A12345678')).toEqual([]);
    expect(passport('123456789')).toEqual([]);
    expect(passport(' A12345678 ')).toEqual([]);
    for (const wrong of ['A1234567', 'A123456789', 'A1234 678', 'A1234-678']) {
      expect(passport(wrong)).toEqual(['identifiers.0.value:passport_length']);
    }
    // The rule is for passports only: other numbers keep their own length.
    expect(issues({ ...valid, identifiers: [{ system: 'PAPER_FILE', value: '123' }] })).toEqual([]);
  });

  it('rejects a relative who reuses the patient’s own national ID (CL-12)', () => {
    const related = createRelatedPersonSchema(TODAY, '29504120102248');
    const base = { ...emptyRelatedPerson, relation: 'guarantor' as const, fullName: 'عادل حسن' };
    const same = related.safeParse({ ...base, nationalId: '٢٩٥٠٤١٢٠١٠٢٢٤٨' });
    expect(same.success).toBe(false);
    expect(same.error?.issues.map((i) => i.message)).toContain('same_as_patient');
    expect(related.safeParse({ ...base, nationalId: '29001010101234' }).success).toBe(true);
  });

  it('outputs a narrowed sex value', () => {
    const parsed = schema.parse(valid);
    expect(parsed.sex).toBe('female');
  });
});
