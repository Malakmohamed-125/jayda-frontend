/**
 * Module 2 records of Malak's prototype (mockHisData.ts), as written there: structured history,
 * doctor and nursing notes, vital signs, the ward medication chart, lab and imaging results,
 * surgical cases with counts, pre-anaesthesia and pre-op checklist, recovery (PACU) scores,
 * deliveries with newborns, and signed forms.
 *
 * The prototype's "today" is 22 Nov 2026. Each time is kept; `day` counts days back from that
 * date (0 = 22 Nov, 1 = 21 Nov) and is placed relative to the demo's today, as the stays are.
 */

/** A prototype time: days before the prototype's today, and the local clock time. */
export interface ProtoTime {
  day: number;
  time: string;
}
const T = (time: string, day = 0): ProtoTime => ({ day, time });

/** Staff names as written in the prototype, with the English names it gives (or a transliteration). */
export const PROTO_STAFF = {
  osama: { nameAr: 'د/ أسامه القاضي', nameEn: 'Dr. Osama El-Kady', id: 'u-doc-1' },
  heba: { nameAr: 'د/ هبة النجار', nameEn: 'Dr. Heba El-Naggar', id: 'st-doc-2' },
  mazhar: { nameAr: 'د/ مظهر عطية أحمد عوض', nameEn: 'Dr. Mazhar Attia', id: 'st-doc-3' },
  amr: { nameAr: 'د/ عمرو حلايس', nameEn: 'Dr. Amr Halayes', id: 'u-ane-1' },
  salah: { nameAr: 'د/ محمد صلاح', nameEn: 'Dr. Mohamed Salah', id: 'st-ped-1' },
  eman: { nameAr: 'م/ إيمان محمود', nameEn: 'Nurse Eman', id: 'u-nur-1' },
  yasmine: { nameAr: 'م/ ياسمين محمد', nameEn: 'Nurse Yasmine', id: 'st-nur-2' },
  // Named only in the prototype's case records (not in its staff list).
  alyaa: { nameAr: 'م/ علياء سعيد', nameEn: 'Nurse Alyaa Saeed', id: 'proto-alyaa' },
  nourhan: { nameAr: 'د/ نورهان علي', nameEn: 'Dr. Nourhan Ali', id: 'proto-nourhan' },
  ahmedTarek: { nameAr: 'د/ أحمد طارق', nameEn: 'Dr. Ahmed Tarek', id: 'proto-ahmed-tarek' },
  lab: { nameAr: 'فني المعمل', nameEn: 'Lab technician', id: 'u-lab-1' },
} as const;
export type ProtoStaff = (typeof PROTO_STAFF)[keyof typeof PROTO_STAFF];
const S = PROTO_STAFF;

/** INITIAL_HISTORIES */
export const PROTO_HISTORIES = [
  {
    patientId: 'pat-49901',
    conditions: {
      hypertension: false,
      diabetes: false,
      heartDisease: false,
      liverDisease: false,
      chestDisease: false,
      kidneyDisease: false,
      contactLenses: false,
      pacemaker: false,
      anemia: false,
      bleedingTendency: false,
      thrombosis: false,
      allergy: true,
      dentures: false,
      hearingAid: false,
      anesthesiaProblem: false,
    },
    allergyDetails: 'حساسية من البنسلين (طفح جلدي)',
    regularMedication: 'لا يوجد',
    previousSurgeries: 'استئصال الزائدة الدودية (2018)',
    previousGeneralAnesthesia: true,
    smoker: false,
    /** npo_since '06:20 صباحاً' */
    lastOralIntake: T('06:20'),
    recordedAt: T('07:05'),
    recordedBy: S.eman,
  },
  {
    patientId: 'pat-49833',
    conditions: {
      hypertension: true,
      diabetes: false,
      heartDisease: false,
      liverDisease: false,
      chestDisease: false,
      kidneyDisease: false,
      contactLenses: false,
      pacemaker: false,
      anemia: true,
      bleedingTendency: false,
      thrombosis: false,
      allergy: false,
      dentures: false,
      hearingAid: false,
      anesthesiaProblem: false,
    },
    allergyDetails: '',
    regularMedication: 'Concor 5mg يومياً',
    previousSurgeries: 'ولادة قيصرية سابقة (2015)',
    previousGeneralAnesthesia: false,
    smoker: false,
    /** npo_since '00:00 منتصف الليل' */
    lastOralIntake: T('00:00', 1),
    recordedAt: T('09:00', 1),
    recordedBy: S.eman,
  },
];

/** INITIAL_CLINICAL_NOTES */
export const PROTO_NOTES = [
  {
    patientId: 'pat-49901',
    noteType: 'doctor' as const,
    author: S.heba,
    notedAt: T('11:30'),
    body: 'لا غيار على الجرح — الحالة ستخرج بـ Compressible dressing. دم كلكسان تحت الجلد يومياً بعد 12 ساعة من الولادة. مضاد حيوي عند الخروج. تم حقن Anti-D (Rh-) بالوريد/العضل.',
    remarks: null,
  },
  {
    patientId: 'pat-49901',
    noteType: 'nursing' as const,
    author: S.eman,
    notedAt: T('07:15'),
    body: 'تم استلام الحالة بالقسم الداخلي، تركيب كانيولا 18G، إتمام الصيام والتحضير، إمضاء إقرارات الموافقة وتسليم الحالة إلى العمليات.',
    remarks: 'الرحم منقبض، لا يوجد نزيف — ضغط 120/80، نبض 82، حرارة 37.0',
  },
  {
    patientId: 'pat-49901',
    noteType: 'nursing' as const,
    author: S.eman,
    notedAt: T('11:45'),
    body: 'استلام الحالة من الإفاقة بوعي كامل + جهاز PCA + كانيولا، محاليل وريدية مستمرة، متابعة العلامات الحيوية وإعطاء سيفوركون وكيتولاك.',
    remarks: 'بول 350 مل صافي، لا يوجد درنقة — ضغط 110/70، نبض 80، حرارة 37.1',
  },
];

/** INITIAL_VITALS */
export const PROTO_VITALS = [
  {
    patientId: 'pat-49901',
    takenAt: T('07:15'),
    tempC: 37.0,
    pulse: 82,
    bpSys: 120,
    bpDia: 80,
    rr: 18,
    spo2: 99,
    urineMl: null,
    context: 'ward' as const,
    by: S.eman,
  },
  {
    patientId: 'pat-49901',
    takenAt: T('10:30'),
    tempC: 36.8,
    pulse: 86,
    bpSys: 110,
    bpDia: 70,
    rr: 16,
    spo2: 99,
    urineMl: 200,
    context: 'pacu' as const,
    by: S.yasmine,
  },
  {
    patientId: 'pat-49901',
    takenAt: T('12:00'),
    tempC: 37.1,
    pulse: 80,
    bpSys: 115,
    bpDia: 75,
    rr: 18,
    spo2: 98,
    urineMl: 350,
    context: 'ward' as const,
    by: S.eman,
  },
];

/** INITIAL_MED_ORDERS with their administrations (route detail and dilution kept as instructions). */
export const PROTO_MED_ORDERS = [
  {
    patientId: 'pat-49901',
    itemCode: 'CEFU-1G',
    dose: 1,
    route: 'IV' as const,
    frequencyCode: 'Q12H',
    startsAt: T('08:00'),
    instructions: 'في 100 سم محلول ملح قبل العملية بساعة بعد اختبار الحساسية',
    orderedBy: S.heba,
    given: [{ scheduled: T('08:00'), givenAt: T('08:05'), by: S.eman, batch: 'CEF-2611' }],
    due: [] as ProtoTime[],
  },
  {
    patientId: 'pat-49901',
    itemCode: 'SYNTO',
    dose: 20,
    route: 'IV' as const,
    frequencyCode: 'STAT',
    startsAt: T('12:30'),
    instructions: 'IV Infusion: + 500 سم محلول ملح وريدي بمعدل محسوب — جرعة واحدة بعد الولادة',
    orderedBy: S.heba,
    given: [{ scheduled: T('12:30'), givenAt: T('12:30'), by: S.eman, batch: 'SYN-884' }],
    due: [] as ProtoTime[],
  },
  {
    patientId: 'pat-49901',
    itemCode: 'KETOLAC',
    dose: 2,
    route: 'IV' as const,
    frequencyCode: 'Q8H',
    startsAt: T('15:00'),
    instructions: 'وريدي بطيء أو في المحلول',
    orderedBy: S.amr,
    given: [],
    due: [T('15:00')],
  },
  {
    patientId: 'pat-49901',
    itemCode: 'PCA',
    dose: 1,
    route: 'IV' as const,
    frequencyCode: 'CONT',
    startsAt: T('10:30'),
    instructions: 'IV PCA: توصيل مستمر حسب بروتوكول التخدير',
    orderedBy: S.amr,
    given: [{ scheduled: T('10:30'), givenAt: T('10:35'), by: S.yasmine, batch: null }],
    due: [] as ProtoTime[],
  },
];

/** INITIAL_DIAGNOSTIC_ORDERS (the prototype gives no separate result time; the request time is used). */
export const PROTO_DIAGNOSTIC_ORDERS = [
  {
    patientId: 'pat-49901',
    orderType: 'lab' as const,
    testCode: 'CBC',
    testNameAr: 'صورة دم كاملة CBC + فصيلة دم ومجموعة Rh',
    testNameEn: 'CBC + blood group and Rh',
    requestedBy: S.heba,
    requestedAt: T('07:10'),
    resultText: 'Hb: 11.4 g/dL | PLT: 245k | Blood Group: A Negative (تنبيه حقنة Rh)',
    imaging: false,
    critical: true,
    acknowledgedBy: S.heba as ProtoStaff | null,
  },
  {
    patientId: 'pat-49901',
    orderType: 'lab' as const,
    testCode: 'INR',
    testNameAr: 'تحليل سيولة الدم INR & PTT',
    testNameEn: 'INR & PTT',
    requestedBy: S.amr,
    requestedAt: T('07:15'),
    resultText: 'INR: 1.02 | PT: 12.4 sec (طبيعي)',
    imaging: false,
    critical: false,
    acknowledgedBy: null as ProtoStaff | null,
  },
  {
    patientId: 'pat-49833',
    orderType: 'imaging' as const,
    testCode: 'US-PELVIS',
    testNameAr: 'أشعة تلفزيونية حوض ورحم (Pelvic US)',
    testNameEn: 'Pelvic ultrasound',
    requestedBy: S.osama,
    requestedAt: T('09:30', 1),
    resultText: 'سماكة بطانة الرحم طبيعية بعد الكحت، لا توجد بقايا',
    imaging: true,
    critical: false,
    acknowledgedBy: S.osama as ProtoStaff | null,
  },
];

export interface ProtoCase {
  key: string;
  patientId: string | null;
  patientNameAr: string;
  procedureText: string;
  orRoom: number;
  plannedStart: ProtoTime;
  status: 'planned' | 'in_or' | 'done';
  source: 'manual' | 'scheduler';
  complexity: 'minor' | 'intermediate' | 'major' | null;
  anesthesiaType: 'general' | 'spinal' | 'local' | null;
  asaClass: number | null;
  team: {
    role: 'surgeon' | 'assistant' | 'anesthetist' | 'scrub_nurse' | 'pediatrician';
    who: ProtoStaff;
  }[];
  times: Partial<
    Record<'inOrAt' | 'anesthesiaStartAt' | 'incisionAt' | 'closureAt' | 'outOrAt', string>
  >;
  sterilityIndicatorLot: string | null;
  counts: { itemType: string; initial: number; added: number; closing: number; final: number }[];
  countVerifiedBy: ProtoStaff | null;
  pacuHandover: {
    consciousness: string;
    hasPacking: boolean;
    hasDrain: boolean;
    labsHanded: boolean;
    imagingHanded: boolean;
    notes: string;
    orNurse: ProtoStaff;
  } | null;
  preop: { nurse: ProtoStaff; checkedAt: ProtoTime } | null;
}

/**
 * INITIAL_SURGICAL_CASES and INITIAL_OR_BOOKINGS. ORB-1 and ORB-2 are the two cases; ORB-3 (embryo
 * transfer, not yet sent to the register) is a planned case. ORB-4, the emergency buffer with no
 * patient, cannot be a case and is not loaded.
 */
export const PROTO_CASES: ProtoCase[] = [
  {
    key: 'SURG-2026-112',
    patientId: 'pat-49901',
    patientNameAr: 'آلاء عبد الغني عبد الجواد',
    procedureText: 'ولادة قيصرية (Cesarean Section)',
    orRoom: 1,
    plannedStart: T('08:30'),
    status: 'done',
    source: 'scheduler',
    complexity: 'major',
    anesthesiaType: 'spinal',
    asaClass: 1,
    team: [
      { role: 'surgeon', who: S.heba },
      { role: 'assistant', who: S.nourhan },
      { role: 'anesthetist', who: S.amr },
      { role: 'scrub_nurse', who: S.alyaa },
      { role: 'pediatrician', who: S.salah },
    ],
    times: {
      inOrAt: '08:35',
      anesthesiaStartAt: '08:42',
      incisionAt: '08:55',
      closureAt: '09:45',
      outOrAt: '09:55',
    },
    sterilityIndicatorLot: 'AXSDC5-2026/03',
    counts: [
      { itemType: 'الشاش (Gauze)', initial: 10, added: 0, closing: 10, final: 10 },
      { itemType: 'فوط البطن (Abdominal Pads)', initial: 5, added: 0, closing: 5, final: 5 },
      { itemType: 'الآلات والإبر (Instruments)', initial: 18, added: 0, closing: 18, final: 18 },
    ],
    countVerifiedBy: S.alyaa,
    pacuHandover: {
      consciousness: 'واعي ومتجاوب',
      hasPacking: false,
      hasDrain: false,
      labsHanded: true,
      imagingHanded: true,
      notes: 'كانيولا 18G + ممر هوائي + جهاز PCA متصل',
      orNurse: S.alyaa,
    },
    preop: { nurse: S.yasmine, checkedAt: T('08:10') },
  },
  {
    key: 'SURG-2026-113',
    patientId: 'pat-49880',
    patientNameAr: 'عز محمود مادي',
    procedureText: 'استئصال أورام ليفية بالرحم (Myomectomy)',
    orRoom: 2,
    plannedStart: T('12:30'),
    status: 'in_or',
    source: 'scheduler',
    // The prototype's complexity is "مهارة" (skill level), shown as intermediate.
    complexity: 'intermediate',
    anesthesiaType: 'general',
    asaClass: null,
    team: [
      { role: 'surgeon', who: S.osama },
      { role: 'assistant', who: S.ahmedTarek },
      { role: 'anesthetist', who: S.amr },
      { role: 'scrub_nurse', who: S.yasmine },
    ],
    times: { inOrAt: '12:35', anesthesiaStartAt: '12:42', incisionAt: '12:55' },
    sterilityIndicatorLot: null,
    counts: [
      { itemType: 'الشاش (Gauze)', initial: 15, added: 5, closing: 20, final: 20 },
      { itemType: 'فوط البطن (Abdominal Pads)', initial: 5, added: 0, closing: 5, final: 5 },
    ],
    countVerifiedBy: null,
    pacuHandover: {
      consciousness: 'قيد الإفاقة',
      hasPacking: false,
      hasDrain: true,
      labsHanded: true,
      imagingHanded: true,
      notes: 'درنقة حوضية + قسطرة فولي 16',
      orNurse: S.yasmine,
    },
    preop: { nurse: S.yasmine, checkedAt: T('12:15') },
  },
  {
    key: 'ORB-3',
    patientId: 'pat-49629',
    patientNameAr: 'إنجي محمد مصطفى خليل جاد',
    procedureText: 'نقل أجنة (IVF ET — بدون تخدير)',
    orRoom: 3,
    plannedStart: T('12:30'),
    status: 'planned',
    source: 'scheduler',
    complexity: null,
    anesthesiaType: null,
    asaClass: null,
    team: [{ role: 'surgeon', who: S.mazhar }],
    times: {},
    sterilityIndicatorLot: null,
    counts: [],
    countVerifiedBy: null,
    pacuHandover: null,
    preop: null,
  },
];

/** INITIAL_PRE_ANESTHESIA (SURG-2026-112), in the pre-anaesthesia form's fields. */
export const PROTO_PRE_ANESTHESIA = {
  caseKey: 'SURG-2026-112',
  by: S.amr,
  at: T('07:45'),
  payload: {
    asaClass: '1',
    asaEmergency: false,
    looseTooth: false,
    denture: false,
    snoring: false,
    egMouthOpening: 0,
    egThyromental: 0,
    egMallampati: 0,
    egNeckMovement: 0,
    egPrognath: 0,
    egWeight: 0,
    egDifficultIntubation: 0,
    mallampatiClass: 'I',
    investigationsReviewed: 'FBS: 92 | CBC: Hb 11.4 | Creatinine: 0.7 | INR: 1.02 | HCV: Negative',
    plannedAnesthesia: 'spinal',
    postopCareLevel: 'ward',
    fitForProcedure: true,
    notes: 'Spinal (L3-L4) + Post-op PCA. لا توجد أجهزة غير طبيعية.',
  },
};

/** INITIAL_PACU (SURG-2026-112) */
export const PROTO_PACU = [
  {
    caseKey: 'SURG-2026-112',
    at: T('10:00'),
    activity: 1,
    respiration: 2,
    circulation: 2,
    consciousness: 2,
    oxygenSaturation: 2,
    painScore: 2,
    painIntervention: 'تفعيل PCA',
    by: S.yasmine,
  },
  {
    caseKey: 'SURG-2026-112',
    at: T('10:15'),
    activity: 2,
    respiration: 2,
    circulation: 2,
    consciousness: 2,
    oxygenSaturation: 2,
    painScore: 1,
    painIntervention: 'مستقرة — خروج للقسم',
    by: S.yasmine,
  },
];

/**
 * INITIAL_DELIVERIES. The prototype's "CS" after induced labour is an in-labour (emergency)
 * caesarean; "NVD" is a spontaneous vaginal delivery.
 */
export const PROTO_DELIVERIES = [
  {
    patientId: 'pat-49901',
    caseKey: 'SURG-2026-112' as string | null,
    deliveredAt: T('09:05'),
    mode: 'cs_emergency' as const,
    gestationalWeeks: 38,
    presentation: 'cephalic' as const,
    laborOnset: 'induced' as const,
    parity: 0,
    previousCsCount: 0,
    fetusCount: 1,
    indicationNotes: 'Thick Meconium + Non-reassuring CTG',
    doctor: S.heba,
    newborn: {
      sex: 'female' as const,
      weightG: 3150,
      apgar1: 5,
      apgar5: 7,
      apgar10: 8,
      resuscitation: { tactile: true, ambu: false, intubation: false },
      anomalies: 'لا يوجد',
      pediatrician: S.salah,
      footprintCaptured: true,
    },
  },
  {
    patientId: 'pat-49920',
    caseKey: null as string | null,
    deliveredAt: T('06:40'),
    mode: 'svd' as const,
    gestationalWeeks: 39,
    presentation: 'cephalic' as const,
    laborOnset: 'spontaneous' as const,
    parity: 1,
    previousCsCount: 0,
    fetusCount: 1,
    indicationNotes: 'ولادة طبيعية يسيرة',
    doctor: S.heba,
    newborn: {
      sex: 'male' as const,
      weightG: 3350,
      apgar1: 8,
      apgar5: 9,
      apgar10: 10,
      resuscitation: { tactile: true, ambu: false, intubation: false },
      anomalies: 'لا يوجد',
      pediatrician: S.salah,
      footprintCaptured: true,
    },
  },
];

/** A drawn-looking line, standing in for the signatures the prototype records only by name. */
export const PROTO_SIGNATURE_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAAAwCAAAAACzwi6yAAAA8klEQVR42u3XUQ7DIAwDUJ8k97/lpn2gqS0EJ02majKfU/EeCoUUr4cPCCiggAIKKKCAAgr4GWb2YKCNEZ70E+D4p5DQyEWhtrg0cTy4JaJ473HCw1P+FNDFYN8NQnie5BHB75VJyjR5K7w+4NQZe97ypVvFWtTnERHcYN8fnFX7QtudOodgxGuxPx/cIhuzmzjgooDE8ZXFT/YReu6udfWjoWi6Wxez46GoWim11RKpaPLNhYlUdPlmGZlUdPkmKVYFrGo9LxdPTcNa2BrzPQsFTLXFbNuSjgXZVt39FkjHtn/V3V22vosFFFBAAQX8c+Abd7TtjdN4e0wAAAAASUVORK5CYII=';

/**
 * INITIAL_CONSENTS and the case forms, in this app's form templates. `payloadHash` is the SHA-256
 * of the canonical payload (checked by demo-clinical.unit.test.ts).
 */
export const PROTO_FORMS = [
  {
    key: 'FRM-01',
    templateCode: 'admission_rules',
    patientId: 'pat-49833',
    caseKey: null as string | null,
    payload: { rulesRead: true, consentToTreatment: true } as Record<string, unknown>,
    payloadHash: '488ad5ef2adda9cf177efaa56d3272f7e924bf48744d404a422510246ff97568',
    createdBy: S.osama,
    signedAt: T('08:45', 1),
    signatures: [
      {
        signerRole: 'relative' as const,
        signerName: 'محمد أحمد محمود عباس',
        signerRelation: 'الزوج' as string | null,
        recordedBy: S.osama,
      },
    ],
    status: 'signed' as const,
  },
  {
    key: 'FRM-02',
    templateCode: 'consent_surgical',
    patientId: 'pat-49901',
    caseKey: 'SURG-2026-112' as string | null,
    payload: {
      procedure: 'ولادة قيصرية',
      anesthesiaType: 'regional',
      surgeonName: 'د/ هبة النجار',
      natureExplained: true,
      risksExplained: true,
      alternativesExplained: true,
      additionalProceduresConsent: false,
      capacity: 'relative',
      signerName: 'أحمد عبد الستار بدر',
      signerNationalId: '29502010101641',
    } as Record<string, unknown>,
    payloadHash: '76c12639d5bb6543c4228169bf025df1c9c6673805e94f417914c995e6656885',
    createdBy: S.heba,
    signedAt: T('07:10'),
    // The prototype records the husband's and the doctor's signatures; this app's surgical consent
    // also needs a witness, so the form shows as waiting for the witness.
    signatures: [
      {
        signerRole: 'relative' as const,
        signerName: 'أحمد عبد الستار بدر',
        signerRelation: 'الزوج' as string | null,
        recordedBy: S.heba,
      },
      {
        signerRole: 'doctor' as const,
        signerName: 'د/ هبة النجار',
        signerRelation: null,
        recordedBy: S.heba,
      },
    ],
    status: 'partially_signed' as const,
  },
  {
    key: 'PRE-ANES-112',
    templateCode: 'pre_anesthesia',
    patientId: 'pat-49901',
    caseKey: 'SURG-2026-112' as string | null,
    payload: PROTO_PRE_ANESTHESIA.payload as Record<string, unknown>,
    payloadHash: '097323ef419504e833d5c88a9dcb7a1550997baf50821785027d395c36dea011',
    createdBy: S.amr,
    signedAt: T('07:45'),
    signatures: [
      {
        signerRole: 'anesthetist' as const,
        signerName: 'د/ عمرو حلايس',
        signerRelation: null,
        recordedBy: S.amr,
      },
    ],
    status: 'signed' as const,
  },
  {
    key: 'PREOP-112',
    templateCode: 'preop_checklist',
    patientId: 'pat-49901',
    caseKey: 'SURG-2026-112' as string | null,
    payload: {
      identityConfirmed: true,
      jewelleryDenturesRemoved: true,
      fastingConfirmed: true,
      consentSigned: true,
    } as Record<string, unknown>,
    payloadHash: 'adb360448148d01346f6f2b31ebd76157fba30485db440d057d15636229d1eda',
    createdBy: S.yasmine,
    signedAt: T('08:10'),
    signatures: [
      {
        signerRole: 'nurse' as const,
        signerName: 'م/ ياسمين محمد',
        signerRelation: null,
        recordedBy: S.yasmine,
      },
    ],
    status: 'signed' as const,
  },
  {
    key: 'PREOP-113',
    templateCode: 'preop_checklist',
    patientId: 'pat-49880',
    caseKey: 'SURG-2026-113' as string | null,
    payload: {
      identityConfirmed: true,
      jewelleryDenturesRemoved: true,
      fastingConfirmed: true,
      consentSigned: true,
    } as Record<string, unknown>,
    payloadHash: 'adb360448148d01346f6f2b31ebd76157fba30485db440d057d15636229d1eda',
    createdBy: S.yasmine,
    signedAt: T('12:15'),
    signatures: [
      {
        signerRole: 'nurse' as const,
        signerName: 'م/ ياسمين محمد',
        signerRelation: null,
        recordedBy: S.yasmine,
      },
    ],
    status: 'signed' as const,
  },
];
