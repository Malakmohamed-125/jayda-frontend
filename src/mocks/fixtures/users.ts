import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';

/** SYNTHETIC demo users. Simulated authentication only; not a security model. */
const P = PERMISSIONS;
const receptionPermissions = [
  P.patientRead,
  P.patientRegister,
  P.patientUpdate,
  P.patientRelatedWrite,
  P.appointmentRead,
  P.appointmentBook,
  P.appointmentReschedule,
  P.appointmentCancel,
  P.queueRead,
  P.queueCheckIn,
  P.queueTransition,
];

const doctorClinical = [
  P.clinicalRead,
  P.encounterManage,
  P.doctorNoteWrite,
  P.historyWrite,
  P.allergyWrite,
  P.problemWrite,
  P.orderWrite,
  P.resultAcknowledge,
  P.medicationOrder,
  P.surgeryManage,
  P.periopWrite,
  P.obstetricsWrite,
  P.formWrite,
  P.dischargeWrite,
  P.clearanceWrite,
];
const nurseClinical = [
  P.clinicalRead,
  P.nursingWrite,
  P.historyWrite,
  P.allergyWrite,
  P.medicationAdminister,
  P.periopWrite,
  P.formWrite,
  P.usageWrite,
  P.clearanceWrite,
];

export interface MockUser {
  username: string;
  user: Schemas['Session']['user'];
  permissions: string[];
}

export const mockUsers: MockUser[] = [
  {
    username: 'reception1',
    user: {
      id: 'u-rec-1',
      displayNameAr: 'نورا حلمي (تجريبي)',
      displayNameEn: 'Noura Helmy (demo)',
      role: 'reception',
      doctorId: null,
    },
    permissions: receptionPermissions,
  },
  {
    username: 'doctor1',
    user: {
      id: 'u-doc-1',
      displayNameAr: 'د. أسامة القاضي (تجريبي)',
      displayNameEn: 'Dr. Osama El-Kady (demo)',
      role: 'doctor',
      doctorId: 'doc-1',
    },
    permissions: [
      P.patientRead,
      P.appointmentRead,
      P.queueRead,
      P.queueTransition,
      P.doctorDayRead,
      ...doctorClinical,
    ],
  },
  {
    username: 'nurse1',
    user: {
      id: 'u-nur-1',
      displayNameAr: 'منى سعيد (تجريبي)',
      displayNameEn: 'Mona Saeed (demo)',
      role: 'nurse',
      doctorId: null,
    },
    permissions: [P.patientRead, P.queueRead, ...nurseClinical],
  },
  {
    username: 'manager1',
    user: {
      id: 'u-mgr-1',
      displayNameAr: 'هالة فؤاد (تجريبي)',
      displayNameEn: 'Hala Fouad (demo)',
      role: 'clinic_manager',
      doctorId: null,
    },
    permissions: [...receptionPermissions, P.appointmentOverbook],
  },
  {
    username: 'admin1',
    user: {
      id: 'u-adm-1',
      displayNameAr: 'مدير النظام (تجريبي)',
      displayNameEn: 'System admin (demo)',
      role: 'admin',
      doctorId: null,
    },
    // A system administrator manages accounts and reference data; writing clinical records is
    // reserved for clinical roles (C-05). Read access is kept for support.
    permissions: Object.values(P).filter((p) => !p.startsWith('clinical.') || p === P.clinicalRead),
  },
  {
    username: 'anesthetist1',
    user: {
      id: 'u-ane-1',
      displayNameAr: 'د. رانيا عبد الله (تجريبي)',
      displayNameEn: 'Dr. Rania Abdallah (demo)',
      role: 'anesthetist',
      doctorId: null,
    },
    permissions: [
      P.patientRead,
      P.clinicalRead,
      P.doctorNoteWrite,
      P.historyWrite,
      P.allergyWrite,
      P.medicationOrder,
      P.periopWrite,
      P.formWrite,
      P.usageWrite,
    ],
  },
  {
    username: 'lab1',
    user: {
      id: 'u-lab-1',
      displayNameAr: 'كريم ناصر (تجريبي)',
      displayNameEn: 'Karim Nasser (demo)',
      role: 'lab_tech',
      doctorId: null,
    },
    permissions: [P.patientRead, P.clinicalRead, P.resultWrite],
  },
];
