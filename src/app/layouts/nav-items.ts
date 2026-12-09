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
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PERMISSIONS, type Permission } from '@/lib/auth/permissions';

export interface NavItem {
  to: string;
  labelKey:
    | 'common.nav.home'
    | 'common.nav.patients'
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
  labelKey:
    | 'common.nav.groups.patients'
    | 'common.nav.groups.frontDesk'
    | 'common.nav.groups.inpatients'
    | 'common.nav.groups.clinical'
    | 'common.nav.groups.administration'
    | null;
  items: NavItem[];
}

/**
 * Sidebar grouped by work area in patient-journey order (UX-04), not by backend service.
 * Registration is reached from "Find patient" and the Today page so that staff search first.
 * Each group shows only the items the user may open; an empty group is hidden.
 */
export const NAV_GROUPS: NavGroup[] = [
  { labelKey: null, items: [{ to: '/', labelKey: 'common.nav.home', icon: Home, end: true }] },
  {
    labelKey: 'common.nav.groups.patients',
    items: [
      {
        to: '/patients',
        labelKey: 'common.nav.patients',
        icon: Users,
        permission: PERMISSIONS.patientRead,
        end: true,
      },
    ],
  },
  {
    labelKey: 'common.nav.groups.frontDesk',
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
    ],
  },
  {
    labelKey: 'common.nav.groups.inpatients',
    items: [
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
    ],
  },
  {
    labelKey: 'common.nav.groups.clinical',
    items: [
      {
        to: '/outpatient/my-day',
        labelKey: 'common.nav.myDay',
        icon: Stethoscope,
        permission: PERMISSIONS.doctorDayRead,
      },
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
  {
    labelKey: 'common.nav.groups.administration',
    items: [
      {
        to: '/integration/events',
        labelKey: 'common.nav.integrationEvents',
        icon: Network,
        permission: PERMISSIONS.integrationEventsRead,
      },
    ],
  },
];
