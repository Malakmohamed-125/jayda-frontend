import type { Schemas } from '@/lib/api/schema';
import { robsonGroup } from '@/lib/clinical/robson';
import { addDays } from '@/lib/dates/format';
import { admit, encounterForAdmission, type AtdDb } from './atd-db';
import { cairoLocalToUtcIso, mockClock } from './clock';
import { seedPrototypeClinical } from './demo-clinical-seed';

type S = Schemas;

export interface ClinicalDb {
  encounters: S['Encounter'][];
  notes: S['ClinicalNote'][];
  history: S['HistoryQuestionnaire'][];
  allergies: S['Allergy'][];
  problems: S['ClinicalProblem'][];
  vitals: S['VitalSign'][];
  orders: S['ClinicalOrder'][];
  medicationOrders: S['MedicationOrder'][];
  administrations: S['MedicationAdministration'][];
  cases: S['SurgicalCase'][];
  counts: Record<string, Omit<S['CountSheet'], 'caseId' | 'reconciled'>>;
  pacu: S['PacuAssessment'][];
  pregnancies: S['PregnancyEpisode'][];
  deliveries: S['Delivery'][];
  forms: S['FormInstance'][];
  /** Archived PDFs of signed forms (base64), from the simulated document service. */
  formDocuments: Record<string, string>;
  /** Uploaded result files and footprints: metadata only; the bytes live in mocks/file-store.ts. */
  files: S['ClinicalFile'][];
  usage: S['ItemUsage'][];
  discharge: Record<
    string,
    {
      summary: S['DischargeSummary'] | null;
      done: Record<string, { at: string; nameAr: string; nameEn: string }>;
      clinicallyClearedAt: string | null;
    }
  >;
  seq: number;
}

export function nextId(clinical: ClinicalDb, prefix: string): string {
  clinical.seq += 1;
  return `${prefix}-${String(clinical.seq).padStart(5, '0')}`;
}

const DOC = { nameAr: 'د/ أسامه القاضي', nameEn: 'Dr. Osama El-Kady' };
const NURSE = { nameAr: 'م/ إيمان محمود (تجريبي)', nameEn: 'Nurse Eman Mahmoud (demo)' };
const CLERK = { nameAr: 'موظف الدخول (تجريبي)', nameEn: 'Admission clerk (demo)' };
const LAB = { nameAr: 'فني المعمل (تجريبي)', nameEn: 'Lab technician (demo)' };

/**
 * Seeds SYNTHETIC clinical records on top of three seeded admissions (Module 1), so the ward,
 * medication and discharge screens have data. The admissions go through the same `admit` routine
 * as the admission screen.
 */
export function seedClinical(input: {
  patients: S['Patient'][];
  visits: S['Visit'][];
  nextVisitNo: () => number;
  atd: AtdDb;
  /**
   * The demo dataset's stays (Malak's prototype). When given, only these admissions and the
   * records the prototype itself has are seeded; the synthetic example records are not.
   */
  demoStays?: {
    patient: S['Patient'];
    bedId: string;
    since: string;
    reason: string;
    doctorId: string;
    expectedDischargeDate: string;
    contractClientId: string;
    payerName: string | null;
    companions: S['CompanionInput'][];
  }[];
}): ClinicalDb {
  const clinical: ClinicalDb = {
    encounters: [],
    notes: [],
    history: [],
    allergies: [],
    problems: [],
    vitals: [],
    orders: [],
    medicationOrders: [],
    administrations: [],
    cases: [],
    counts: {},
    pacu: [],
    pregnancies: [],
    deliveries: [],
    forms: [],
    formDocuments: {},
    files: [],
    usage: [],
    discharge: {},
    seq: 0,
  };
  const today = mockClock.today();
  const yesterday = addDays(today, -1);
  const at = (date: string, time: string) => cairoLocalToUtcIso(date, time);
  const women = input.patients.filter((p) => p.sex === 'female' && p.status === 'active');
  const stays: {
    patient: S['Patient'] | undefined;
    bedId: string;
    since: string;
    reason: string;
    doctorId?: string;
    expectedDischargeDate?: string;
    contractClientId?: string;
    payerName?: string | null;
    companions?: S['CompanionInput'][];
  }[] = input.demoStays ?? [
    {
      patient: women[0],
      bedId: 'bed-201',
      since: at(yesterday, '08:30'),
      reason: 'ولادة قيصرية مجدولة',
    },
    {
      patient: women[3],
      bedId: 'bed-204',
      since: at(yesterday, '14:10'),
      reason: 'ارتفاع ضغط الدم مع الحمل للملاحظة',
    },
    { patient: women[6], bedId: 'bed-301', since: at(today, '07:15'), reason: 'منظار رحمي' },
  ];
  stays.forEach((stay) => {
    const { patient, bedId, since, reason, doctorId = 'doc-1' } = stay;
    const bed = input.atd.beds.find((b) => b.id === bedId);
    if (!patient || !bed) return;
    const admission = admit({
      atd: input.atd,
      visits: input.visits,
      nextVisitNo: input.nextVisitNo,
      patient,
      bed,
      admissionType: 'inpatient',
      doctorId,
      reason,
      expectedDischargeDate: stay.expectedDischargeDate ?? addDays(today, 2),
      contractClientId: stay.contractClientId ?? 'cc-self',
      payerName: stay.payerName ?? null,
      priceTierId: bed.roomType === 'suite' ? 'pt-prem' : 'pt-std',
      episode: null,
      companions: stay.companions ?? [],
      guardianOverrideReason: null,
      at: since,
      by: CLERK,
    });
    const encounter = encounterForAdmission(admission, nextId(clinical, 'enc'));
    admission.encounterId = encounter.id;
    clinical.encounters.push(encounter);
  });
  if (input.demoStays) {
    // The prototype's structured history records a penicillin allergy for PAT-49901.
    const alaa = clinical.encounters.find((e) => e.patientId === 'pat-49901');
    if (alaa)
      clinical.allergies.push({
        id: nextId(clinical, 'alg'),
        patientId: alaa.patientId,
        substance: 'Penicillin',
        reaction: 'طفح جلدي',
        severity: 'severe',
        status: 'active',
        // Recorded with the structured history at 07:05 (INITIAL_HISTORIES).
        recordedAt: cairoLocalToUtcIso(today, '07:05'),
        recordedByNameAr: 'م/ إيمان محمود',
        recordedByNameEn: 'Nurse Eman',
        rowVersion: 1,
      });
    seedPrototypeClinical(clinical, (prefix) => nextId(clinical, prefix));
    return clinical;
  }
  const [enc1, enc2] = clinical.encounters;
  if (!enc1 || !enc2) return clinical;

  clinical.allergies.push({
    id: nextId(clinical, 'alg'),
    patientId: enc1.patientId,
    substance: 'Penicillin',
    reaction: 'طفح جلدي وضيق تنفس',
    severity: 'severe',
    status: 'active',
    recordedAt: at(yesterday, '08:45'),
    recordedByNameAr: NURSE.nameAr,
    recordedByNameEn: NURSE.nameEn,
    rowVersion: 1,
  });
  clinical.problems.push({
    id: nextId(clinical, 'prb'),
    patientId: enc1.patientId,
    icd10Code: 'O24.4',
    description: 'سكري الحمل - منتظم على الأنسولين',
    onset: addDays(today, -60),
    status: 'active',
    recordedAt: at(yesterday, '09:00'),
    recordedByNameAr: DOC.nameAr,
    recordedByNameEn: DOC.nameEn,
    rowVersion: 1,
  });
  clinical.notes.push(
    {
      id: nextId(clinical, 'note'),
      encounterId: enc1.id,
      patientId: enc1.patientId,
      noteType: 'doctor',
      body: 'الحالة مستقرة بعد القيصرية. الجرح نظيف. استمرار المضاد الحيوي والمسكن.',
      remarks: null,
      authorNameAr: DOC.nameAr,
      authorNameEn: DOC.nameEn,
      notedAt: at(today, '08:00'),
      status: 'current',
      amendsNoteId: null,
      amendedByNoteId: null,
      correctionReason: null,
    },
    {
      id: nextId(clinical, 'note'),
      encounterId: enc1.id,
      patientId: enc1.patientId,
      noteType: 'nursing',
      body: 'تم استلام الحالة من العمليات بكانيولا وقسطرة. تم أخذ العلامات الحيوية.',
      remarks: 'الرحم متقلص، البول 300 مل',
      authorNameAr: NURSE.nameAr,
      authorNameEn: NURSE.nameEn,
      notedAt: at(yesterday, '13:20'),
      status: 'current',
      amendsNoteId: null,
      amendedByNoteId: null,
      correctionReason: null,
    },
  );
  const vital = (
    encounter: S['Encounter'],
    takenAt: string,
    v: Partial<
      Pick<S['VitalSign'], 'tempC' | 'pulse' | 'bpSys' | 'bpDia' | 'rr' | 'spo2' | 'urineMl'>
    >,
  ) =>
    clinical.vitals.push({
      id: nextId(clinical, 'vit'),
      patientId: encounter.patientId,
      encounterId: encounter.id,
      takenAt,
      context: 'ward',
      recordedByNameAr: NURSE.nameAr,
      recordedByNameEn: NURSE.nameEn,
      tempC: null,
      pulse: null,
      bpSys: null,
      bpDia: null,
      rr: null,
      spo2: null,
      urineMl: null,
      ...v,
    });
  vital(enc1, at(yesterday, '14:00'), {
    tempC: 37.2,
    pulse: 88,
    bpSys: 120,
    bpDia: 80,
    rr: 16,
    spo2: 98,
  });
  vital(enc1, at(yesterday, '22:00'), {
    tempC: 38.3,
    pulse: 114,
    bpSys: 118,
    bpDia: 76,
    rr: 20,
    spo2: 97,
    urineMl: 450,
  });
  vital(enc1, at(today, '06:00'), {
    tempC: 37.4,
    pulse: 92,
    bpSys: 122,
    bpDia: 78,
    rr: 18,
    spo2: 98,
  });
  vital(enc2, at(today, '06:30'), {
    tempC: 36.8,
    pulse: 76,
    bpSys: 110,
    bpDia: 70,
    rr: 16,
    spo2: 99,
  });

  const hbOrder: S['ClinicalOrder'] = {
    id: nextId(clinical, 'ord'),
    encounterId: enc1.id,
    patientId: enc1.patientId,
    patientNameAr: enc1.patientNameAr,
    patientNameEn: enc1.patientNameEn,
    patientMrn: enc1.patientMrn,
    orderType: 'lab',
    testCode: 'HB',
    testNameAr: 'هيموجلوبين',
    testNameEn: 'Haemoglobin',
    priority: 'urgent',
    clinicalNote: 'متابعة بعد القيصرية',
    requestedByNameAr: DOC.nameAr,
    requestedByNameEn: DOC.nameEn,
    requestedAt: at(today, '06:15'),
    status: 'resulted',
    result: {
      value: 6.4,
      valueText: null,
      unit: 'g/dL',
      reportText: null,
      fileName: null,
      file: null,
      resultedAt: at(today, '07:40'),
      resultedByNameAr: LAB.nameAr,
      resultedByNameEn: LAB.nameEn,
      abnormal: true,
      critical: true,
      acknowledgedAt: null,
      acknowledgedByNameAr: null,
      acknowledgedByNameEn: null,
    },
    cancelReason: null,
    rowVersion: 2,
  };
  clinical.orders.push(hbOrder, {
    ...hbOrder,
    id: nextId(clinical, 'ord'),
    testCode: 'RBS',
    testNameAr: 'سكر عشوائي',
    testNameEn: 'Random blood sugar',
    priority: 'routine',
    clinicalNote: null,
    requestedAt: at(today, '07:50'),
    status: 'requested',
    result: null,
    rowVersion: 1,
  });

  const medOrder = (
    item: { code: string; nameAr: string; nameEn: string; unit: string },
    dose: number,
    route: S['MedicationRoute'],
    frequencyCode: string,
    prn: boolean,
  ) =>
    clinical.medicationOrders.push({
      id: nextId(clinical, 'mo'),
      encounterId: enc1.id,
      patientId: enc1.patientId,
      itemCode: item.code,
      itemNameAr: item.nameAr,
      itemNameEn: item.nameEn,
      dose,
      doseUnit: item.unit,
      route,
      frequencyCode,
      prn,
      prnIndication: prn ? 'ألم شديد' : null,
      startsAt: at(yesterday, '14:00'),
      stopsAt: null,
      instructions: null,
      status: 'active',
      orderedByNameAr: DOC.nameAr,
      orderedByNameEn: DOC.nameEn,
      orderedAt: at(yesterday, '13:30'),
      stopReason: null,
      allergyOverrideReason: null,
      rowVersion: 1,
    });
  medOrder(
    { code: 'CEFAZ-1G', nameAr: 'سيفازولين', nameEn: 'Cefazolin', unit: 'g' },
    1,
    'IV',
    'Q8H',
    false,
  );
  medOrder(
    { code: 'PARA-1G', nameAr: 'باراسيتامول', nameEn: 'Paracetamol', unit: 'g' },
    1,
    'IV',
    'Q6H',
    false,
  );
  medOrder(
    { code: 'KETO-30', nameAr: 'كيتورولاك', nameEn: 'Ketorolac', unit: 'mg' },
    30,
    'IM',
    'PRN',
    true,
  );
  const cefaz = clinical.medicationOrders[0];
  if (cefaz) {
    const firstDose = at(yesterday, '14:00');
    clinical.administrations.push({
      id: `adm-${cefaz.id}-${firstDose}`,
      orderId: cefaz.id,
      scheduledAt: firstDose,
      status: 'given',
      givenAt: at(yesterday, '14:10'),
      recordedByNameAr: NURSE.nameAr,
      recordedByNameEn: NURSE.nameEn,
      reason: null,
      batchRef: 'B2401',
      barcodeConfirmed: true,
      usageId: null,
      rowVersion: 2,
    });
  }

  clinical.pregnancies.push({
    id: nextId(clinical, 'preg'),
    patientId: enc2.patientId,
    lmp: addDays(today, -270),
    edd: addDays(today, 10),
    gravida: 2,
    para: 1,
    previousCsCount: 1,
    status: 'active',
    outcome: null,
    rowVersion: 1,
  });

  const caseTeam = (surgeon: string, nameAr: string, nameEn: string): S['CaseTeamMember'][] => [
    { staffId: surgeon, role: 'surgeon', nameAr, nameEn },
    {
      staffId: 'u-ane-1',
      role: 'anesthetist',
      nameAr: 'د/ عمرو حلايس',
      nameEn: 'Dr. Amr Halayes',
    },
    { staffId: 'st-nur-2', role: 'scrub_nurse', nameAr: 'م/ ياسمين محمد', nameEn: 'Nurse Yasmine' },
  ];
  const noTimes = {
    inOrAt: null,
    anesthesiaStartAt: null,
    incisionAt: null,
    closureAt: null,
    outOrAt: null,
  };
  clinical.cases.push(
    {
      id: nextId(clinical, 'case'),
      patientId: enc2.patientId,
      patientNameAr: enc2.patientNameAr,
      patientNameEn: enc2.patientNameEn,
      patientMrn: enc2.patientMrn,
      encounterId: enc2.id,
      procedureText: 'ولادة قيصرية متكررة',
      orRoom: 1,
      plannedStart: at(today, '11:00'),
      status: 'planned',
      source: 'manual',
      times: noTimes,
      complexity: 'major',
      anesthesiaType: 'spinal',
      asaClass: 2,
      team: caseTeam('u-doc-1', 'د/ أسامه القاضي', 'Dr. Osama El-Kady'),
      closureOverrideReason: null,
      lastPacuAssessedAt: null,
      lastAldreteTotal: null,
      safetyOverrides: [],
      cancelReason: null,
      rowVersion: 1,
    },
    {
      id: nextId(clinical, 'case'),
      patientId: enc1.patientId,
      patientNameAr: enc1.patientNameAr,
      patientNameEn: enc1.patientNameEn,
      patientMrn: enc1.patientMrn,
      encounterId: enc1.id,
      procedureText: 'ولادة قيصرية',
      orRoom: 2,
      plannedStart: at(yesterday, '10:00'),
      status: 'done',
      source: 'manual',
      times: {
        inOrAt: at(yesterday, '10:05'),
        anesthesiaStartAt: at(yesterday, '10:12'),
        incisionAt: at(yesterday, '10:25'),
        closureAt: at(yesterday, '11:05'),
        outOrAt: at(yesterday, '11:15'),
      },
      complexity: 'major',
      anesthesiaType: 'spinal',
      asaClass: 2,
      team: caseTeam('st-doc-2', 'د/ هبة النجار', 'Dr. Heba El-Naggar'),
      closureOverrideReason: null,
      lastPacuAssessedAt: null,
      lastAldreteTotal: null,
      safetyOverrides: [],
      cancelReason: null,
      rowVersion: 6,
    },
  );
  const doneCase = clinical.cases[1];
  if (doneCase) {
    const robson = robsonGroup({
      parity: 0,
      previousCsCount: 0,
      fetusCount: 1,
      presentation: 'cephalic',
      gestationalWeeks: 39,
      laborOnset: 'spontaneous',
    });
    const episodeId = nextId(clinical, 'preg');
    clinical.pregnancies.push({
      id: episodeId,
      patientId: enc1.patientId,
      lmp: addDays(yesterday, -273),
      edd: addDays(yesterday, 7),
      gravida: 1,
      para: 0,
      previousCsCount: 0,
      status: 'delivered',
      outcome: 'live birth',
      rowVersion: 2,
    });
    const deliveryId = nextId(clinical, 'del');
    clinical.deliveries.push({
      id: deliveryId,
      episodeId,
      patientId: enc1.patientId,
      caseId: doneCase.id,
      robsonGroup: robson,
      deliveredAt: at(yesterday, '10:31'),
      mode: 'cs_emergency',
      gestationalWeeks: 39,
      presentation: 'cephalic',
      laborOnset: 'spontaneous',
      fetusCount: 1,
      parity: 0,
      previousCsCount: 0,
      recordedByNameAr: DOC.nameAr,
      recordedByNameEn: DOC.nameEn,
      recordedAt: at(yesterday, '12:00'),
      newborns: [
        {
          id: nextId(clinical, 'nb'),
          deliveryId,
          motherPatientId: enc1.patientId,
          newbornPatientId: null,
          bornAt: at(yesterday, '10:31'),
          sex: 'female',
          weightG: 3150,
          apgar1: 8,
          apgar5: 9,
          apgar10: 10,
          resuscitation: { tactile: true, ambu: false, intubation: false },
          anomalies: null,
          footprintFileName: null,
          footprintRight: null,
          footprintLeft: null,
          pediatricianNameAr: 'د/ محمد صلاح',
          pediatricianNameEn: 'Dr. Mohamed Salah',
        },
      ],
    });
  }
  return clinical;
}
