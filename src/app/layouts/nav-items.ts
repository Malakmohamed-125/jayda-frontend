import {
  BedDouble,
  CalendarClock,
  FlaskConical,
  HeartPulse,
  CalendarPlus,
  ClipboardList,
  LayoutGrid,
  Network,
  Home,
  ListOrdered,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PERMISSIONS, type Permission } from '@/lib/auth/permissions';

export interface NavItem {
  to: string;
  labelKey:
    | 'common.nav.home'
    | 'common.nav.patients'
    | 'common.nav.registerPatient'
    | 'common.nav.admissions'
    | 'common.nav.beds'
    | 'common.nav.integrationEvents'
    | 'common.nav.appointments'
    | 'common.nav.book'
    | 'common.nav.queue'
    | 'common.nav.myDay'
    | 'common.nav.ward'
    | 'common.nav.results'
    | 'common.nav.orBoard';
  icon: LucideIcon;
  permission?: Permission;
  end?: boolean;
}

export interface NavGroup {
  labelKey: 'common.nav.patientAccess' | 'common.nav.outpatient' | 'common.nav.clinical' | null;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  { labelKey: null, items: [{ to: '/', labelKey: 'common.nav.home', icon: Home, end: true }] },
  {
    labelKey: 'common.nav.patientAccess',
    items: [
      {
        to: '/patients',
        labelKey: 'common.nav.patients',
        icon: Users,
        permission: PERMISSIONS.patientRead,
        end: true,
      },
      {
        to: '/patients/new',
        labelKey: 'common.nav.registerPatient',
        icon: UserPlus,
        permission: PERMISSIONS.patientRegister,
      },
      {
        to: '/admissions',
        labelKey: 'common.nav.admissions',
        icon: ClipboardList,
        permission: PERMISSIONS.admissionRead,
        end: true,
      },
      {
        to: '/admissions/beds',
        labelKey: 'common.nav.beds',
        icon: LayoutGrid,
        permission: PERMISSIONS.admissionRead,
      },
      {
        to: '/integration/events',
        labelKey: 'common.nav.integrationEvents',
        icon: Network,
        permission: PERMISSIONS.integrationEventsRead,
      },
    ],
  },
  {
    labelKey: 'common.nav.outpatient',
    items: [
      {
        to: '/outpatient/appointments',
        labelKey: 'common.nav.appointments',
        icon: CalendarClock,
        permission: PERMISSIONS.appointmentRead,
      },
      {
        to: '/outpatient/book',
        labelKey: 'common.nav.book',
        icon: CalendarPlus,
        permission: PERMISSIONS.appointmentBook,
      },
      {
        to: '/outpatient/queue',
        labelKey: 'common.nav.queue',
        icon: ListOrdered,
        permission: PERMISSIONS.queueRead,
      },
      {
        to: '/outpatient/my-day',
        labelKey: 'common.nav.myDay',
        icon: Stethoscope,
        permission: PERMISSIONS.doctorDayRead,
      },
    ],
  },
  {
    labelKey: 'common.nav.clinical',
    items: [
      {
        to: '/clinical/ward',
        labelKey: 'common.nav.ward',
        icon: BedDouble,
        permission: PERMISSIONS.clinicalRead,
      },
      {
        to: '/clinical/results',
        labelKey: 'common.nav.results',
        icon: FlaskConical,
        permission: PERMISSIONS.clinicalRead,
      },
      {
        to: '/clinical/or',
        labelKey: 'common.nav.orBoard',
        icon: HeartPulse,
        permission: PERMISSIONS.clinicalRead,
      },
    ],
  },
];
