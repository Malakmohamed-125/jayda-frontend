import type { Schemas } from '@/lib/api/schema';
import { createRandom } from './random';

/**
 * SYNTHETIC patients only. Names are combinations of common given names; national IDs are
 * structurally plausible but generated (check digit is random). NO real patient data (CHK 16).
 */
const femaleFirst = [
  'مريم',
  'سارة',
  'نورهان',
  'آية',
  'هبة',
  'دينا',
  'ياسمين',
  'رنا',
  'منة',
  'إيمان',
  'شيماء',
  'أسماء',
];
const femaleFirstEn = [
  'Mariam',
  'Sara',
  'Nourhan',
  'Aya',
  'Heba',
  'Dina',
  'Yasmin',
  'Rana',
  'Menna',
  'Eman',
  'Shaimaa',
  'Asmaa',
];
const maleFirst = ['أحمد', 'محمد', 'محمود', 'عمر', 'يوسف', 'خالد', 'مصطفى', 'كريم', 'حسن', 'علي'];
const maleFirstEn = [
  'Ahmed',
  'Mohamed',
  'Mahmoud',
  'Omar',
  'Youssef',
  'Khaled',
  'Mostafa',
  'Karim',
  'Hassan',
  'Ali',
];
const family = [
  'عبد الرحمن',
  'السيد',
  'إبراهيم',
  'حسين',
  'عبد الله',
  'فتحي',
  'سليمان',
  'الشافعي',
  'منصور',
  'رمضان',
];
const familyEn = [
  'Abdelrahman',
  'El-Sayed',
  'Ibrahim',
  'Hussein',
  'Abdallah',
  'Fathy',
  'Soliman',
  'El-Shafei',
  'Mansour',
  'Ramadan',
];
const governorates = ['01', '02', '12', '13', '14', '21'] as const;

export const FIXTURE_EPOCH = '2026-01-15T08:00:00.000Z';

function nationalId(
  birthDate: string,
  sex: 'female' | 'male',
  gov: string,
  serial: number,
  check: number,
): string {
  const [y, m, d] = birthDate.split('-') as [string, string, string];
  const century = Number(y) >= 2000 ? '3' : '2';
  const serial3 = String(serial % 1000).padStart(3, '0');
  const sexDigit = sex === 'male' ? (serial % 5) * 2 + 1 : (serial % 5) * 2;
  return `${century}${y.slice(2)}${m}${d}${gov}${serial3}${String(sexDigit)}${String(check)}`;
}

export function buildPatientFixtures(count = 60): Schemas['Patient'][] {
  const random = createRandom(20261207);
  const patients: Schemas['Patient'][] = [];
  for (let i = 0; i < count; i += 1) {
    const sex: 'female' | 'male' = i % 4 === 3 ? 'male' : 'female'; // women's hospital: mostly female
    const idx = random.int(0, sex === 'female' ? femaleFirst.length - 1 : maleFirst.length - 1);
    const f1 = random.int(0, family.length - 1);
    const f2 = random.int(0, maleFirst.length - 1);
    const year = random.int(1975, 2004);
    const birthDate = `${String(year)}-${String(random.int(1, 12)).padStart(2, '0')}-${String(random.int(1, 28)).padStart(2, '0')}`;
    const gov = random.pick(governorates);
    const hasNid = i % 10 !== 9; // some records without NID (e.g. foreigners)
    const nameAr = `${sex === 'female' ? femaleFirst[idx] : maleFirst[idx]} ${maleFirst[f2]} ${family[f1]}`;
    const nameEn = `${sex === 'female' ? femaleFirstEn[idx] : maleFirstEn[idx]} ${maleFirstEn[f2]} ${familyEn[f1]}`;
    const phone = `01${String(random.pick([0, 1, 2, 5]))}${String(random.int(10000000, 99999999))}`;
    const created = new Date(Date.parse(FIXTURE_EPOCH) + i * 3_600_000).toISOString();
    patients.push({
      id: `pat-${String(i + 1).padStart(4, '0')}`,
      mrn: `J-${String(100001 + i)}`,
      fullNameAr: nameAr,
      fullNameEn: nameEn,
      nationalId: hasNid ? nationalId(birthDate, sex, gov, 100 + i, random.int(0, 9)) : null,
      birthDate,
      sex,
      nationality: hasNid ? 'EG' : 'SD',
      religion: null,
      maritalStatus: sex === 'female' ? 'married' : random.pick(['single', 'married'] as const),
      bloodGroup: random.pick(['O+', 'A+', 'B+', 'AB+', 'O-', 'A-'] as const),
      phone,
      whatsapp: i % 2 === 0 ? phone : null,
      email: null,
      address: null,
      governorate: hasNid ? gov : null,
      occupation: null,
      referralSource: null,
      identifiers: i % 3 === 0 ? [{ system: 'BLUESOFT_CARD', value: String(49000 + i) }] : [],
      status: i === 57 ? 'deceased' : 'active',
      verificationStatus: i % 15 === 14 ? 'unverified' : 'verified',
      mergedIntoId: null,
      createdAt: created,
      updatedAt: created,
      rowVersion: 1,
    });
  }
  return patients;
}

/** Well-known records used by tests and the demo walkthrough. */
export const WELL_KNOWN = {
  /** First fixture patient: verified, active, has NID. */
  patientId: 'pat-0001',
  deceasedPatientId: 'pat-0058',
} as const;
