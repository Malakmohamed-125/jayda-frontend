import type { Schemas } from '@/lib/api/schema';

/**
 * The demo dataset the browser shows: the patients, related persons, couple, stays and clinic
 * appointments of Malak's first prototype (remix-jayda-his, 8 Dec 2026, src/data/mockHisData.ts),
 * copied as they are. Nothing here is invented: fields the prototype does not have are null.
 * Automated tests use the separate synthetic test dataset (fixtures/patients.ts).
 *
 * The one addition the prototype implies: its Andrology appointment and its couple record are
 * for "محمد مختار عباس عثمان" without a patient record, so he is registered here from the
 * prototype's own details (name, national ID, phone). His birth date is read from his national ID.
 */
type Patient = Schemas['Patient'];

const CREATED = '2026-11-20T08:00:00.000Z';

function patient(
  p: Omit<
    Patient,
    | 'nationality'
    | 'email'
    | 'status'
    | 'verificationStatus'
    | 'mergedIntoId'
    | 'createdAt'
    | 'updatedAt'
    | 'rowVersion'
  >,
): Patient {
  return {
    ...p,
    nationality: 'EG',
    email: null,
    status: 'active',
    verificationStatus: 'verified',
    mergedIntoId: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    rowVersion: 1,
  };
}

export const DEMO_PATIENTS: Patient[] = [
  patient({
    id: 'pat-49833',
    mrn: '49833',
    fullNameAr: 'نهى طاهر حسن محمد الشاهد',
    fullNameEn: 'Noha Taher Hassan Mohamed El-Shahed',
    nationalId: '28112148800209',
    birthDate: '1981-12-14',
    sex: 'female',
    religion: 'مسلم',
    maritalStatus: 'married',
    bloodGroup: 'O+',
    phone: '01013176791',
    whatsapp: '01142839661',
    address: 'عمارة 7 مجموعة 38 مدينة الرحاب التجمع الأول',
    governorate: '01',
    occupation: 'ربة منزل',
    referralSource: 'د/ أسامه القاضي',
    identifiers: [
      { system: 'BLUESOFT_CARD', value: '105464' },
      { system: 'PAPER_FILE', value: 'F-2026-881' },
    ],
  }),
  patient({
    id: 'pat-49901',
    mrn: '49901',
    fullNameAr: 'آلاء عبد الغني عبد الجواد الصوفاني',
    fullNameEn: 'Alaa Abdelghany Abdelgawad',
    nationalId: '30105170102248',
    birthDate: '2001-05-17',
    sex: 'female',
    religion: 'مسلم',
    maritalStatus: 'married',
    bloodGroup: 'A-',
    phone: '01117052222',
    whatsapp: '01145726015',
    address: 'مصر الجديدة - القاهرة',
    governorate: '01',
    occupation: 'مهندسة',
    referralSource: 'د/ هبة النجار',
    identifiers: [
      { system: 'BLUESOFT_CARD', value: '105812' },
      { system: 'PAPER_FILE', value: 'F-2026-904' },
    ],
  }),
  patient({
    id: 'pat-49629',
    mrn: '49629',
    fullNameAr: 'إنجي محمد مصطفى خليل جاد',
    fullNameEn: 'Engy Mohamed Mostafa Khalil Gad',
    nationalId: '28302281900244',
    birthDate: '1983-02-28',
    sex: 'female',
    religion: 'مسلم',
    maritalStatus: 'married',
    bloodGroup: 'B+',
    phone: '012126516116',
    whatsapp: '012170998462',
    address: '26 ش كليوباترا - الإسماعيلية أول',
    governorate: '19',
    occupation: 'صيدلانية',
    referralSource: 'مركز جايدا للحقن المجهري',
    identifiers: [
      { system: 'BLUESOFT_CARD', value: '105260' },
      { system: 'PAPER_FILE', value: 'IVF-2026-412' },
    ],
  }),
  patient({
    id: 'pat-49915',
    mrn: '49915',
    fullNameAr: 'سارة حسن علي عبد المقصود',
    fullNameEn: 'Sara Hassan Ali',
    nationalId: '29408120104421',
    birthDate: '1994-08-12',
    sex: 'female',
    religion: 'مسلم',
    maritalStatus: 'married',
    bloodGroup: 'O+',
    phone: '01066554433',
    whatsapp: '01066554433',
    address: 'النزهة الجديدة - القاهرة',
    governorate: '01',
    occupation: 'محاسبة',
    referralSource: 'د/ أسامه القاضي',
    identifiers: [{ system: 'BLUESOFT_CARD', value: '105899' }],
  }),
  patient({
    id: 'pat-49920',
    mrn: '49920',
    fullNameAr: 'رنا أشرف إبراهيم',
    fullNameEn: 'Rana Ashraf Ibrahim',
    nationalId: '29603190102882',
    birthDate: '1996-03-19',
    sex: 'female',
    religion: 'مسلم',
    maritalStatus: 'married',
    bloodGroup: 'AB+',
    phone: '01022998811',
    whatsapp: '01022998811',
    address: 'التجمع الخامس - القاهرة',
    governorate: '01',
    occupation: 'معلمة',
    referralSource: 'د/ هبة النجار',
    identifiers: [{ system: 'BLUESOFT_CARD', value: '105910' }],
  }),
  patient({
    id: 'pat-49880',
    mrn: '49880',
    fullNameAr: 'عز محمود مادي',
    fullNameEn: 'Ezz Mahmoud Mady',
    nationalId: '29111040103125',
    birthDate: '1991-11-04',
    sex: 'female',
    religion: 'مسلم',
    maritalStatus: 'married',
    bloodGroup: 'A+',
    phone: '01155443322',
    whatsapp: '01155443322',
    address: 'مدينة نصر - القاهرة',
    governorate: '01',
    occupation: 'ربة منزل',
    referralSource: 'نقابة المهندسين',
    identifiers: [{ system: 'BLUESOFT_CARD', value: '105740' }],
  }),
  patient({
    id: 'pat-49958',
    mrn: '49958',
    fullNameAr: 'الطفلة حواء محمد يسري بن خيزير',
    fullNameEn: 'Baby Hawaa Mohamed Yousry',
    nationalId: '32611200100128',
    birthDate: '2026-11-20',
    sex: 'female',
    religion: 'مسلم',
    maritalStatus: null,
    bloodGroup: 'O+',
    phone: '01009911223',
    whatsapp: '01009911223',
    address: 'القاهرة',
    governorate: '01',
    occupation: 'حديث ولادة',
    referralSource: 'قسم الولادة',
    identifiers: [{ system: 'BLUESOFT_CARD', value: '105958' }],
  }),
  patient({
    id: 'pat-mokhtar',
    mrn: '49630',
    fullNameAr: 'محمد مختار عباس عثمان',
    fullNameEn: null,
    nationalId: '27710210101691',
    birthDate: '1977-10-21',
    sex: 'male',
    religion: null,
    maritalStatus: 'married',
    bloodGroup: null,
    phone: '012170998462',
    whatsapp: null,
    address: null,
    governorate: '01',
    occupation: null,
    referralSource: null,
    identifiers: [],
  }),
];

export const DEMO_RELATED_PERSONS: (Schemas['RelatedPerson'] & { patientId: string })[] = [
  {
    id: 'rp-1',
    patientId: 'pat-49833',
    relation: 'spouse',
    fullName: 'محمد أحمد محمود عباس',
    nationalId: '28207060103614',
    phone: '01142839661',
    isGuarantor: true,
    isConsentSignatory: true,
    linkedPatientId: null,
    rowVersion: 1,
  },
  {
    id: 'rp-2',
    patientId: 'pat-49901',
    relation: 'spouse',
    fullName: 'أحمد عبد الستار بدر',
    nationalId: '29502010101641',
    phone: '01145726015',
    isGuarantor: true,
    isConsentSignatory: true,
    linkedPatientId: null,
    rowVersion: 1,
  },
  {
    id: 'rp-3',
    patientId: 'pat-49629',
    relation: 'spouse',
    fullName: 'محمد مختار عباس عثمان',
    nationalId: '27710210101691',
    phone: '012170998462',
    isGuarantor: true,
    isConsentSignatory: true,
    linkedPatientId: 'pat-mokhtar',
    rowVersion: 1,
  },
];

/** Couple CPL-101 of the prototype (wife PAT-49629). */
export const DEMO_COUPLE = { id: 'cpl-101', wifeId: 'pat-49629', husbandId: 'pat-mokhtar' };

/** The prototype's in-patient stays: patient, attending doctor and admission reason. */
export const DEMO_STAYS: {
  patientId: string;
  doctorId: string;
  reason: string;
  bedId: string;
  daysAgo: number;
  time: string;
}[] = [
  {
    patientId: 'pat-49901',
    doctorId: 'doc-2',
    reason: 'ولادة قيصرية',
    bedId: 'bed-301',
    daysAgo: 0,
    time: '06:30',
  },
  {
    patientId: 'pat-49833',
    doctorId: 'doc-1',
    reason: 'عملية كحت',
    bedId: 'bed-201',
    daysAgo: 1,
    time: '08:43',
  },
  {
    patientId: 'pat-49629',
    doctorId: 'doc-4',
    reason: 'حقن مجهري — المرحلة الثانية: نقل أجنة بدون تخدير',
    bedId: 'bed-202',
    daysAgo: 3,
    time: '08:38',
  },
  {
    patientId: 'pat-49915',
    doctorId: 'doc-1',
    reason: 'منظار رحمي',
    bedId: 'bed-204',
    daysAgo: 1,
    time: '10:15',
  },
  {
    patientId: 'pat-49920',
    doctorId: 'doc-2',
    reason: 'ولادة طبيعية',
    bedId: 'bed-302',
    daysAgo: 0,
    time: '04:20',
  },
  {
    patientId: 'pat-49880',
    doctorId: 'doc-1',
    reason: 'جراحة نسائية',
    bedId: 'bed-203-A',
    daysAgo: 1,
    time: '14:00',
  },
  {
    patientId: 'pat-49958',
    doctorId: 'doc-3',
    reason: 'متابعة صفراء فسيولوجية — حديث ولادة',
    bedId: 'bed-N1-1',
    daysAgo: 2,
    time: '16:00',
  },
];

/** The prototype's clinic appointments (APT-1001…1004), placed on today's date. */
export const DEMO_APPOINTMENTS: {
  patientId: string;
  doctorId: string;
  clinicId: string;
  time: string;
  typeId: string;
  notes: string | null;
  checkedIn: boolean;
}[] = [
  {
    patientId: 'pat-49958',
    doctorId: 'doc-3',
    clinicId: 'cl-peds',
    time: '10:00',
    typeId: 'type-fu',
    notes: 'متابعة صفراء بعد الخروج',
    checkedIn: true,
  },
  {
    patientId: 'pat-49833',
    doctorId: 'doc-1',
    clinicId: 'cl-gyn',
    time: '11:00',
    typeId: 'type-scan',
    notes: 'سونار متابعة بعد الكحت',
    checkedIn: false,
  },
  {
    patientId: 'pat-49920',
    doctorId: 'doc-2',
    clinicId: 'cl-gyn',
    time: '11:30',
    typeId: 'type-new',
    notes: null,
    checkedIn: false,
  },
  {
    patientId: 'pat-mokhtar',
    doctorId: 'doc-5',
    clinicId: 'cl-andro',
    time: '12:00',
    typeId: 'type-new',
    notes: 'استشارة تحضير حقن مجهري',
    checkedIn: false,
  },
];
