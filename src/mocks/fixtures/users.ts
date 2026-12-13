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
  P.coupleWrite,
  P.admissionRead,
];

const doctorClinical = [
  P.admissionRead,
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
  P.admissionRead,
  P.bedStatusManage,
  P.newbornRegister,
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
    // One account that can open every screen of Modules 1 and 2, so the whole system can be
    // walked through without switching users (requested 9 Dec). MOCK ONLY: production keeps
    // role-based accounts, and this user does not exist outside the mock API.
    username: 'demo',
    user: {
      id: 'u-demo-1',
      displayNameAr: 'حساب العرض الشامل (تجريبي)',
      displayNameEn: 'All-access demo (demo)',
      role: 'demo_all',
      // Acts as Dr. Osama El-Kady for "My day" and consultations.
      doctorId: 'doc-1',
    },
    permissions: Object.values(P),
  },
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
      displayNameAr: 'د/ أسامه القاضي (تجريبي)',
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
      displayNameAr: 'م/ إيمان محمود (تجريبي)',
      displayNameEn: 'Nurse Eman Mahmoud (demo)',
      role: 'nurse',
      doctorId: null,
    },
    permissions: [P.patientRead, P.queueRead, ...nurseClinical],
  },
  {
    username: 'manager1',
    user: {
      id: 'u-mgr-1',
      displayNameAr: 'مدير العيادات (تجريبي)',
      displayNameEn: 'Clinic manager (demo)',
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
      displayNameAr: 'د/ عمرو حلايس (تجريبي)',
      displayNameEn: 'Dr. Amr Halayes (demo)',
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
      displayNameAr: 'فني المعمل (تجريبي)',
      displayNameEn: 'Lab technician (demo)',
      role: 'lab_tech',
      doctorId: null,
    },
    permissions: [P.patientRead, P.clinicalRead, P.resultWrite],
  },
  {
    username: 'admission1',
    user: {
      id: 'u-atd-1',
      displayNameAr: 'موظف الدخول (تجريبي)',
      displayNameEn: 'Admission clerk (demo)',
      role: 'admission_clerk',
      doctorId: null,
    },
    // PROVISIONAL (J-xx): admission office registers, admits, transfers and records exits.
    permissions: [
      P.patientRead,
      P.patientRegister,
      P.patientUpdate,
      P.patientRelatedWrite,
      P.coupleWrite,
      P.newbornRegister,
      P.admissionRead,
      P.admissionManage,
      P.bedStatusManage,
    ],
  },
  {
    username: 'billing1',
    user: {
      id: 'u-bil-1',
      displayNameAr: 'ندى محمد (تجريبي)',
      displayNameEn: 'Nada Mohamed (demo)',
      role: 'billing',
      doctorId: null,
    },
    // Billing (Module 5) is not built. This user only SIMULATES financial clearance for testing.
    permissions: [P.patientRead, P.admissionRead, P.financialClearanceSimulate],
  },
];
