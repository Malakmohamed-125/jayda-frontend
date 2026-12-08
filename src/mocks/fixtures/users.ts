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
    permissions: [P.patientRead, P.queueRead],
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
    permissions: Object.values(P),
  },
];
