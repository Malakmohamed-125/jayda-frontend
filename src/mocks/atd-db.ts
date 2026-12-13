import type { Schemas } from '@/lib/api/schema';
import { hospitalDate } from '@/lib/dates/format';
import { mockClock } from './clock';
import { clinics, doctors, specialties } from './fixtures/reference';

type S = Schemas;

/**
 * Module 1 admissions, beds, couples and merges, plus the SIMULATED cross-module event outbox.
 * Wards, rooms, beds, contract clients and price tiers are invented for testing (J-06, J-12).
 */
export interface AtdDb {
  beds: S['Bed'][];
  admissions: S['Admission'][];
  couples: S['Couple'][];
  merges: S['PatientMerge'][];
  events: S['IntegrationEvent'][];
  seq: number;
}

export const contractClients: S['ContractClient'][] = [
  {
    id: 'cc-self',
    code: 'SELF',
    nameAr: 'نقدي (على حساب المريض)',
    nameEn: 'Self-pay',
    kind: 'self_pay',
  },
  {
    id: 'cc-ins-a',
    code: 'INS-A',
    nameAr: 'شركة تأمين',
    nameEn: 'Insurance company',
    kind: 'insurer',
  },
  {
    id: 'cc-co-b',
    code: 'CO-B',
    nameAr: 'شركة تعاقد',
    nameEn: 'Contract company',
    kind: 'company',
  },
];

export const priceTiers: S['PriceTier'][] = [
  { id: 'pt-std', code: 'STD', nameAr: 'الفئة العادية', nameEn: 'Standard' },
  { id: 'pt-prem', code: 'PREM', nameAr: 'الفئة المميزة', nameEn: 'Premium' },
  { id: 'pt-con', code: 'CON', nameAr: 'فئة التعاقد', nameEn: 'Contract' },
];

export function admissionReference(): S['AdmissionReference'] {
  return {
    contractClients,
    priceTiers,
    defaultContractClientId: 'cc-self',
    defaultPriceTierId: 'pt-std',
    doctors: doctors.flatMap((d) => {
      const clinic = clinics.find((c) => d.clinicIds.includes(c.id));
      const specialty = specialties.find((s) => s.id === clinic?.specialtyId);
      if (!specialty) return [];
      return [
        {
          id: d.id,
          nameAr: d.displayNameAr,
          nameEn: d.displayNameEn,
          specialtyId: specialty.id,
          specialtyNameAr: specialty.nameAr,
          specialtyNameEn: specialty.nameEn,
        },
      ];
    }),
  };
}

interface RoomSeed {
  ward: [string, string, string];
  code: string;
  nameAr: string;
  nameEn: string;
  type: S['RoomType'];
  beds: string[];
}

const OBG: RoomSeed['ward'] = [
  'ward-obg',
  'قسم النساء والتوليد - الدور الثاني',
  'Obstetrics ward, 2nd floor',
];
const VIP: RoomSeed['ward'] = ['ward-vip', 'الأجنحة - الدور الثالث', 'Suites, 3rd floor'];
const SURG: RoomSeed['ward'] = [
  'ward-surg',
  'الجراحة العامة - الدور الرابع',
  'Surgical ward, 4th floor',
];
const NUR: RoomSeed['ward'] = ['ward-nicu', 'الحضانة', 'Nursery'];

const ROOMS: RoomSeed[] = [
  { ward: OBG, code: '201', nameAr: 'غرفة 201', nameEn: 'Room 201', type: 'single', beds: ['201'] },
  { ward: OBG, code: '202', nameAr: 'غرفة 202', nameEn: 'Room 202', type: 'single', beds: ['202'] },
  {
    ward: OBG,
    code: '203',
    nameAr: 'عنبر 203',
    nameEn: 'Ward room 203',
    type: 'shared',
    beds: ['203-A', '203-B', '203-C'],
  },
  { ward: OBG, code: '204', nameAr: 'غرفة 204', nameEn: 'Room 204', type: 'single', beds: ['204'] },
  { ward: VIP, code: '301', nameAr: 'جناح 301', nameEn: 'Suite 301', type: 'suite', beds: ['301'] },
  { ward: VIP, code: '302', nameAr: 'جناح 302', nameEn: 'Suite 302', type: 'suite', beds: ['302'] },
  {
    ward: SURG,
    code: '401',
    nameAr: 'عنبر 401',
    nameEn: 'Ward room 401',
    type: 'shared',
    beds: ['401-A', '401-B', '401-C', '401-D'],
  },
  {
    ward: SURG,
    code: '402',
    nameAr: 'غرفة 402',
    nameEn: 'Room 402',
    type: 'single',
    beds: ['402'],
  },
  {
    ward: NUR,
    code: 'N1',
    nameAr: 'حضانة 1',
    nameEn: 'Nursery 1',
    type: 'nursery',
    beds: ['N1-1', 'N1-2', 'N1-3', 'N1-4'],
  },
];

/** Human label of a bed, also used as the clinical encounter's location. */
export function bedLabel(bed: Pick<S['Bed'], 'roomNameAr' | 'code' | 'roomType'>): string {
  return bed.roomType === 'shared' || bed.roomType === 'nursery'
    ? `${bed.roomNameAr} - سرير ${bed.code}`
    : bed.roomNameAr;
}

function seedBeds(at: string): S['Bed'][] {
  return ROOMS.flatMap((room) =>
    room.beds.map((code) => ({
      id: `bed-${code}`,
      code,
      wardId: room.ward[0],
      wardNameAr: room.ward[1],
      wardNameEn: room.ward[2],
      roomId: `room-${room.code}`,
      roomCode: room.code,
      roomNameAr: room.nameAr,
      roomNameEn: room.nameEn,
      roomType: room.type,
      // room_type.price_tier_code: not configured yet (Module 5 and the hospital), never invented.
      roomPriceTierCode: null,
      status:
        code === '202'
          ? ('cleaning' as const)
          : code === '402'
            ? ('out_of_service' as const)
            : ('vacant' as const),
      admissionId: null,
      patientId: null,
      patientNameAr: null,
      patientNameEn: null,
      patientMrn: null,
      statusChangedAt: at,
      rowVersion: 1,
    })),
  );
}

export function emptyAtd(): AtdDb {
  return {
    beds: seedBeds(mockClock.now().toISOString()),
    admissions: [],
    couples: [],
    merges: [],
    events: [],
    seq: 0,
  };
}

export function atdId(atd: AtdDb, prefix: string): string {
  atd.seq += 1;
  return `${prefix}-${String(atd.seq).padStart(5, '0')}`;
}

export function publish(
  atd: AtdDb,
  event: Omit<S['IntegrationEvent'], 'id' | 'occurredAt'> & { occurredAt?: string },
): void {
  atd.events.unshift({
    id: atdId(atd, 'evt'),
    occurredAt: event.occurredAt ?? mockClock.now().toISOString(),
    ...event,
  });
  if (atd.events.length > 400) atd.events.length = 400;
}

export function occupyBed(bed: S['Bed'], admission: S['Admission'], at: string): void {
  Object.assign(bed, {
    status: 'occupied',
    admissionId: admission.id,
    patientId: admission.patientId,
    patientNameAr: admission.patientNameAr,
    patientNameEn: admission.patientNameEn,
    patientMrn: admission.patientMrn,
    statusChangedAt: at,
    rowVersion: bed.rowVersion + 1,
  });
}

export function releaseBed(bed: S['Bed'], status: S['BedStatus'], at: string): void {
  Object.assign(bed, {
    status,
    ...(status === 'cleaning' || status === 'vacant'
      ? {
          admissionId: null,
          patientId: null,
          patientNameAr: null,
          patientNameEn: null,
          patientMrn: null,
        }
      : {}),
    statusChangedAt: at,
    rowVersion: bed.rowVersion + 1,
  });
}

export function newAssignment(
  atd: AtdDb,
  bed: S['Bed'],
  at: string,
  by: { nameAr: string; nameEn: string },
  reason: string | null,
  requestedByName: string | null = null,
): S['BedAssignment'] {
  return {
    id: atdId(atd, 'bas'),
    bedId: bed.id,
    bedCode: bed.code,
    roomNameAr: bed.roomNameAr,
    roomNameEn: bed.roomNameEn,
    wardNameAr: bed.wardNameAr,
    wardNameEn: bed.wardNameEn,
    roomType: bed.roomType,
    startedAt: at,
    startedByNameAr: by.nameAr,
    startedByNameEn: by.nameEn,
    endedAt: null,
    endedByNameAr: null,
    endedByNameEn: null,
    reason,
    requestedByName,
  };
}

/** Bed and room reference for admission, transfer and departure events (13 Dec). */
export function bedRef(bed: S['Bed'], assignmentId: string): S['BedRef'] {
  return {
    assignmentId,
    bedId: bed.id,
    bedCode: bed.code,
    roomId: bed.roomId,
    roomCode: bed.roomCode,
    roomType: bed.roomType,
    wardId: bed.wardId,
    roomPriceTierCode: bed.roomPriceTierCode,
  };
}

export const PACKET_KINDS = ['admission_permit', 'wristband', 'door_card'] as const;

/**
 * Creates the visit, admission and first bed assignment (used by the seed and the handler).
 * The caller has already validated the request.
 */
export function admit(input: {
  atd: AtdDb;
  visits: S['Visit'][];
  nextVisitNo: () => number;
  patient: S['Patient'];
  bed: S['Bed'];
  admissionType: S['AdmissionType'];
  doctorId: string;
  reason: string;
  expectedDischargeDate: string;
  contractClientId: string;
  priceTierId: string;
  /** Insurance or contract company name, typed at admission (null for self-pay). */
  payerName?: string | null;
  episode: S['EpisodeRef'] | null;
  companions: S['CompanionInput'][];
  guardianOverrideReason: string | null;
  at: string;
  by: { nameAr: string; nameEn: string };
}): S['Admission'] {
  const ref = admissionReference();
  const doctor = ref.doctors.find((d) => d.id === input.doctorId) ?? ref.doctors[0];
  const client = contractClients.find((c) => c.id === input.contractClientId) ?? contractClients[0];
  const tier = priceTiers.find((p) => p.id === input.priceTierId) ?? priceTiers[0];
  if (!doctor || !client || !tier) throw new Error('reference data missing');
  const { atd, patient, bed, at, by } = input;
  const visitId = `vis-${String(input.nextVisitNo()).padStart(5, '0')}`;
  const admissionId = atdId(atd, 'adm');
  const admissionNo = `ADM-${hospitalDate(new Date(at)).replaceAll('-', '')}-${String(atd.seq).padStart(4, '0')}`;
  input.visits.push({
    id: visitId,
    patientId: patient.id,
    visitType: input.admissionType,
    specialtyNameAr: doctor.specialtyNameAr,
    specialtyNameEn: doctor.specialtyNameEn,
    attendingDoctorNameAr: doctor.nameAr,
    attendingDoctorNameEn: doctor.nameEn,
    appointmentId: null,
    admissionId,
    contractClientNameAr: client.nameAr,
    contractClientNameEn: client.nameEn,
    priceTierNameAr: tier.nameAr,
    priceTierNameEn: tier.nameEn,
    payerName: client.kind === 'self_pay' ? null : (input.payerName ?? null),
    episode: input.episode,
    status: 'open',
    openedAt: at,
    closedAt: null,
  });
  const assignment = newAssignment(atd, bed, at, by, null);
  const admission: S['Admission'] = {
    id: admissionId,
    admissionNo,
    patientId: patient.id,
    patientNameAr: patient.fullNameAr,
    patientNameEn: patient.fullNameEn ?? null,
    patientMrn: patient.mrn,
    patientSex: patient.sex,
    patientBirthDate: patient.birthDate,
    visitId,
    encounterId: null,
    admissionType: input.admissionType,
    status: 'admitted',
    specialtyId: doctor.specialtyId,
    specialtyNameAr: doctor.specialtyNameAr,
    specialtyNameEn: doctor.specialtyNameEn,
    attendingDoctorId: doctor.id,
    attendingNameAr: doctor.nameAr,
    attendingNameEn: doctor.nameEn,
    reason: input.reason,
    expectedDischargeDate: input.expectedDischargeDate,
    contractClientId: client.id,
    contractClientNameAr: client.nameAr,
    contractClientNameEn: client.nameEn,
    payerName: client.kind === 'self_pay' ? null : (input.payerName ?? null),
    priceTierId: tier.id,
    priceTierNameAr: tier.nameAr,
    priceTierNameEn: tier.nameEn,
    episode: input.episode,
    admittedAt: at,
    admittedByNameAr: by.nameAr,
    admittedByNameEn: by.nameEn,
    currentBed: assignment,
    bedAssignments: [assignment],
    companions: input.companions.map((c) => ({
      ...c,
      id: atdId(atd, 'cmp'),
      registeredAt: at,
      registeredByNameAr: by.nameAr,
      registeredByNameEn: by.nameEn,
      endedAt: null,
    })),
    packet: PACKET_KINDS.map((kind) => ({
      kind,
      status: 'requested' as const,
      barcode: `${admissionNo}-${kind === 'admission_permit' ? 'P' : kind === 'wristband' ? 'W' : 'D'}`,
    })),
    packetRequestedAt: at,
    packetPrints: [],
    clinicalClearance: null,
    financialClearance: null,
    dischargedAt: null,
    dischargeType: null,
    dischargeCondition: null,
    dischargeReason: null,
    guardianOverrideReason: input.guardianOverrideReason,
    rowVersion: 1,
  };
  atd.admissions.push(admission);
  occupyBed(bed, admission, at);
  publish(atd, {
    occurredAt: at,
    type: 'PatientAdmitted',
    sourceModule: 'M1',
    targetModules: ['M2', 'M5'],
    aggregateId: admission.id,
    summaryAr: `دخول ${patient.fullNameAr} إلى ${bedLabel(bed)}`,
    summaryEn: `${patient.fullNameEn ?? patient.mrn} admitted to bed ${bed.code}`,
    payload: {
      admissionId,
      admissionNo,
      visitId,
      patientId: patient.id,
      admissionType: input.admissionType,
      admittedAt: at,
      contractClientId: client.id,
      payerName: client.kind === 'self_pay' ? null : (input.payerName ?? null),
      priceTierId: tier.id,
      bed: bedRef(bed, assignment.id),
    } satisfies S['PatientAdmittedPayload'],
  });
  publish(atd, {
    occurredAt: at,
    type: 'AdmissionPacketRequested',
    sourceModule: 'M1',
    targetModules: ['DOCS'],
    aggregateId: admission.id,
    summaryAr: 'طلب تصريح الدخول والإسورة وبطاقة الباب',
    summaryEn: 'Admission permit, wristband and door card requested',
    payload: { admissionId, documents: [...PACKET_KINDS] },
  });
  return admission;
}

/** Simulated consumer of PatientAdmitted in clinical-service: the inpatient encounter. */
export function encounterForAdmission(
  admission: S['Admission'],
  encounterId: string,
): S['Encounter'] {
  return {
    id: encounterId,
    patientId: admission.patientId,
    patientNameAr: admission.patientNameAr,
    patientNameEn: admission.patientNameEn,
    patientMrn: admission.patientMrn,
    patientSex: admission.patientSex,
    patientBirthDate: admission.patientBirthDate,
    visitId: admission.visitId,
    encounterType: admission.admissionType,
    status: 'open',
    attendingNameAr: admission.attendingNameAr,
    attendingNameEn: admission.attendingNameEn,
    location: admission.currentBed
      ? bedLabel({
          roomNameAr: admission.currentBed.roomNameAr,
          code: admission.currentBed.bedCode,
          roomType: admission.currentBed.roomType,
        })
      : '',
    startedAt: admission.admittedAt,
    endedAt: null,
    queueEntryId: null,
    clinicallyDischargedAt: null,
    admissionId: admission.id,
    rowVersion: 1,
  };
}

/** Simulated ItemUsageRecorded / ItemUsageReversed for inventory (Module 4). */
export function publishUsage(atd: AtdDb, usage: S['ItemUsage']): void {
  const reversal = usage.status === 'reversal';
  publish(atd, {
    occurredAt: usage.eventAt,
    type: reversal ? 'ItemUsageReversed' : 'ItemUsageRecorded',
    sourceModule: 'M2',
    targetModules: ['M4'],
    aggregateId: usage.id,
    summaryAr: `${reversal ? 'عكس استخدام' : 'استخدام'} ${usage.itemNameAr} × ${String(Math.abs(usage.qty))}`,
    summaryEn: `${reversal ? 'Reversed' : 'Used'} ${usage.itemNameEn} x ${String(Math.abs(usage.qty))}`,
    payload: {
      usageId: usage.id,
      itemCode: usage.itemCode,
      qty: usage.qty,
      patientId: usage.patientId,
      encounterId: usage.encounterId,
      caseId: usage.caseId,
      context: usage.context,
      reversalOf: usage.reversalOf,
    },
  });
}
