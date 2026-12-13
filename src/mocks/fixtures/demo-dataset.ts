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

type Bed = Schemas['Bed'];

/**
 * The prototype's rooms and beds (INITIAL_ROOMS), with their status. Occupied and
 * awaiting-exit beds get their patient from the stays below.
 */
const DEMO_ROOM_SEEDS: {
  bedId: string;
  code: string;
  ward: [string, string, string];
  room: [string, string, string, string];
  roomType: Schemas['RoomType'];
  status: Schemas['BedStatus'];
}[] = (() => {
  const F1: [string, string, string] = ['ward-f1', 'الدور الأول', '1st floor'];
  const F2: [string, string, string] = ['ward-f2', 'الدور الثاني', '2nd floor'];
  const NICU: [string, string, string] = ['ward-nicu', 'الحضانة', 'Nursery'];
  const single = (code: string, ward: typeof F1, status: Schemas['BedStatus'] = 'vacant') => ({
    bedId: `bed-${code}`,
    code,
    ward,
    room: [`room-${code}`, code, `غرفة ${code}`, `Room ${code}`] as [
      string,
      string,
      string,
      string,
    ],
    roomType: 'single' as const,
    status,
  });
  const suite = (code: string, ward: typeof F1) => ({
    ...single(code, ward),
    room: [`room-${code}`, code, `جناح ${code}`, `Suite ${code}`] as [
      string,
      string,
      string,
      string,
    ],
    roomType: 'suite' as const,
  });
  const shared = (code: string, bed: string) => ({
    bedId: `bed-${bed}`,
    code: bed,
    ward: F2,
    room: [`room-${code}`, code, `غرفة مشتركة ${code}`, `Shared room ${code}`] as [
      string,
      string,
      string,
      string,
    ],
    roomType: 'shared' as const,
    status: 'vacant' as const,
  });
  const nursery = (n: number) => ({
    bedId: `bed-NICU-${String(n)}`,
    code: `حضانة ${String(n)}`,
    ward: NICU,
    room: ['room-nicu', 'NICU', 'الحضانة', 'Nursery'] as [string, string, string, string],
    roomType: 'nursery' as const,
    status: 'vacant' as const,
  });
  return [
    single('102', F1),
    single('103', F1),
    single('104', F1),
    single('105', F1),
    single('106', F1, 'cleaning'),
    suite('201', F2),
    single('202', F2),
    shared('205', '205-1'),
    shared('205', '205-2'),
    shared('205', '205-3'),
    suite('208', F2),
    // "blocked" in the prototype.
    single('209', F2, 'out_of_service'),
    nursery(1),
    nursery(2),
  ];
})();

export function demoBeds(at: string): Bed[] {
  return DEMO_ROOM_SEEDS.map((b) => ({
    id: b.bedId,
    code: b.code,
    wardId: b.ward[0],
    wardNameAr: b.ward[1],
    wardNameEn: b.ward[2],
    roomId: b.room[0],
    roomCode: b.room[1],
    roomNameAr: b.room[2],
    roomNameEn: b.room[3],
    roomType: b.roomType,
    roomPriceTierCode: null,
    status: b.status,
    admissionId: null,
    patientId: null,
    patientNameAr: null,
    patientNameEn: null,
    patientMrn: null,
    statusChangedAt: at,
    rowVersion: 1,
  }));
}

/**
 * The prototype's in-patient stays (INITIAL_STAYS). Its "today" is 22 Nov 2026; days are counted
 * back from there and placed relative to the demo's today.
 */
export interface DemoStay {
  admissionCode: string;
  patientId: string;
  doctorId: string;
  reason: string;
  bedId: string;
  daysAgo: number;
  time: string;
  /** Expected discharge, in days after today. */
  expectedInDays: number;
  payer: { contractClientId: string; payerName: string | null };
  companions: { fullNameAr: string; nationalId: string; relationship: string; phone: string }[];
  /** clinically_discharged / fin_cleared in the prototype, at today's local time. */
  clinicallyClearedAt?: string;
  financiallyClearedAt?: string;
}

const CASH = { contractClientId: 'cc-self', payerName: null };

export const DEMO_STAYS: DemoStay[] = [
  {
    admissionCode: '29220',
    patientId: 'pat-49901',
    doctorId: 'doc-2',
    reason: 'ولادة قيصرية',
    bedId: 'bed-208',
    daysAgo: 0,
    time: '06:30',
    expectedInDays: 1,
    payer: CASH,
    companions: [
      {
        fullNameAr: 'أحمد عبد الستار بدر',
        nationalId: '29502010101641',
        relationship: 'الزوج',
        phone: '',
      },
    ],
  },
  {
    admissionCode: '29198',
    patientId: 'pat-49833',
    doctorId: 'doc-1',
    reason: 'عملية كحت',
    bedId: 'bed-102',
    daysAgo: 1,
    time: '08:43',
    expectedInDays: 0,
    payer: CASH,
    companions: [
      {
        fullNameAr: 'محمد أحمد محمود عباس',
        nationalId: '28207060103614',
        relationship: 'الزوج',
        phone: '',
      },
    ],
    clinicallyClearedAt: '11:20',
  },
  {
    admissionCode: '29059',
    patientId: 'pat-49629',
    doctorId: 'doc-4',
    reason: 'حقن مجهري — المرحلة الثانية: نقل أجنة بدون تخدير',
    bedId: 'bed-103',
    daysAgo: 3,
    time: '08:38',
    expectedInDays: 0,
    payer: CASH,
    companions: [
      {
        fullNameAr: 'محمد مختار عباس عثمان',
        nationalId: '27710210101691',
        relationship: 'الزوج',
        phone: '012170998462',
      },
    ],
  },
  {
    admissionCode: '29210',
    patientId: 'pat-49915',
    doctorId: 'doc-1',
    reason: 'منظار رحمي',
    bedId: 'bed-105',
    daysAgo: 1,
    time: '10:15',
    expectedInDays: 0,
    payer: CASH,
    companions: [],
    clinicallyClearedAt: '10:30',
    financiallyClearedAt: '10:50',
  },
  {
    admissionCode: '29201',
    patientId: 'pat-49920',
    doctorId: 'doc-2',
    reason: 'ولادة طبيعية',
    bedId: 'bed-202',
    daysAgo: 0,
    time: '04:20',
    expectedInDays: 1,
    payer: CASH,
    companions: [],
  },
  {
    admissionCode: '29205',
    patientId: 'pat-49880',
    doctorId: 'doc-1',
    reason: 'جراحة نسائية',
    bedId: 'bed-205-1',
    daysAgo: 1,
    time: '14:00',
    expectedInDays: 1,
    payer: { contractClientId: 'cc-co-b', payerName: 'نقابة المهندسين' },
    companions: [],
  },
  {
    admissionCode: '29158',
    patientId: 'pat-49958',
    doctorId: 'doc-3',
    reason: 'متابعة صفراء فسيولوجية — حديث ولادة',
    bedId: 'bed-NICU-1',
    daysAgo: 2,
    time: '16:00',
    expectedInDays: 1,
    payer: CASH,
    companions: [],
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
  /** APT-1001 is "checked in": it is the prototype's queue entry Q-02. */
  queueId: string | null;
}[] = [
  {
    patientId: 'pat-49958',
    doctorId: 'doc-3',
    clinicId: 'cl-peds',
    time: '10:00',
    typeId: 'type-fu',
    notes: 'متابعة صفراء بعد الخروج',
    queueId: 'Q-02',
  },
  {
    patientId: 'pat-49833',
    doctorId: 'doc-1',
    clinicId: 'cl-gyn',
    time: '11:00',
    typeId: 'type-scan',
    notes: 'سونار متابعة بعد الكحت',
    queueId: null,
  },
  {
    patientId: 'pat-49920',
    doctorId: 'doc-2',
    clinicId: 'cl-gyn',
    time: '11:30',
    typeId: 'type-new',
    notes: null,
    queueId: null,
  },
  {
    patientId: 'pat-mokhtar',
    doctorId: 'doc-5',
    clinicId: 'cl-andro',
    time: '12:00',
    typeId: 'type-new',
    notes: 'استشارة تحضير حقن مجهري',
    queueId: null,
  },
];

/**
 * The prototype's outpatient queue (INITIAL_OUTPATIENT_QUEUE), as it is: numbers, names,
 * doctors, scheduled and arrival times and states ("new" is shown as waiting). The prototype
 * gives some entries a name that differs from the patient its id points to (Q-01, Q-03, Q-04,
 * Q-05); the name is kept as written and the entry links to that patient id.
 */
export const DEMO_QUEUE: {
  id: string;
  queueNo: number;
  patientId: string;
  patientNameAr: string;
  doctorId: string;
  clinicId: string;
  scheduled: string;
  arrived: string;
  state: Schemas['QueueState'];
}[] = [
  {
    id: 'Q-01',
    queueNo: 1,
    patientId: 'pat-49629',
    patientNameAr: 'همس محمد كمال منشاوي',
    doctorId: 'doc-3',
    clinicId: 'cl-peds',
    scheduled: '08:34',
    arrived: '08:40',
    state: 'waiting',
  },
  {
    id: 'Q-02',
    queueNo: 2,
    patientId: 'pat-49958',
    patientNameAr: 'حواء محمد يسري بن خيزير',
    doctorId: 'doc-3',
    clinicId: 'cl-peds',
    scheduled: '08:35',
    arrived: '08:50',
    state: 'in_consultation',
  },
  {
    id: 'Q-03',
    queueNo: 3,
    patientId: 'pat-49833',
    patientNameAr: 'روعة محمود يعقوب',
    doctorId: 'doc-1',
    clinicId: 'cl-gyn',
    scheduled: '10:14',
    arrived: '10:25',
    state: 'waiting',
  },
  {
    id: 'Q-04',
    queueNo: 4,
    patientId: 'pat-49629',
    patientNameAr: 'سالم حامد أحمد',
    doctorId: 'doc-4',
    clinicId: 'cl-andro',
    scheduled: '10:28',
    arrived: '10:28',
    state: 'waiting',
  },
  {
    id: 'Q-05',
    queueNo: 5,
    patientId: 'pat-49901',
    patientNameAr: 'عزيزة إبراهيم الحبيشي',
    doctorId: 'doc-2',
    clinicId: 'cl-gyn',
    scheduled: '12:00',
    arrived: '12:00',
    state: 'done',
  },
];

/**
 * The booking grid: every doctor, one patient per 30 minutes. The prototype used 09:00 to 16:30;
 * since 10 Dec the hospital books around the clock (Malak), so 00:00 to 23:30.
 */
export const DEMO_SLOT_TIMES: readonly string[] = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);
