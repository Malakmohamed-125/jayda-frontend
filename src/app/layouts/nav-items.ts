import {
  CalendarClock,
  CalendarPlus,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  Stethoscope,
  BedDouble,
  Home,
  LayoutGrid,
  ListOrdered,
  LogOut,
  Network,
  Printer,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { PERMISSIONS, type Permission } from '@/lib/auth/permissions';

type ItemKey =
  | 'overview'
  | 'directory'
  | 'register'
  | 'related'
  | 'visits'
  | 'admissions'
  | 'beds'
  | 'dischargeAdmin'
  | 'clinicalOverview'
  | 'myDay'
  | 'chart'
  | 'history'
  | 'notes'
  | 'vitals'
  | 'medications'
  | 'orders'
  | 'results'
  | 'surgery'
  | 'obstetrics'
  | 'consents'
  | 'clinicalDischarge'
  | 'admissionPacket';

export interface NavItem {
  /** Path, optionally with a query that preselects a tab or filter (e.g. "?tab=vitals"). */
  to: string;
  labelKey:
    | `common.nav.items.${ItemKey}`
    | 'common.nav.appointments'
    | 'common.nav.book'
    | 'common.nav.queue'
    | 'common.nav.integrationEvents';
  icon: LucideIcon;
  permission?: Permission;
  end?: boolean;
}

export interface NavGroup {
  labelKey:
    | `common.nav.sections.${
        | 'workspace'
        | 'patientManagement'
        | 'clinics'
        | 'patientJourney'
        | 'patientChart'
        | 'treatment'
        | 'specialized'
        | 'endOfCare'}`
    | null;
  items: NavItem[];
}

export interface NavModule {
  labelKey: `common.nav.modules.${'access' | 'clinical' | 'documents' | 'administration'}`;
  groups: NavGroup[];
}

const P = PERMISSIONS;

/**
 * Sidebar by module, in the order of the patient's journey (UX-04, layout agreed 9 Dec).
 * Module 2 lists the clinical overview, My clinic day, results, surgical cases and clinical
 * discharge (Malak, 10 Dec). Clinical discharge opens the in-patient list with the discharge
 * part preselected. The other parts of a patient's chart (history, notes, vitals, medications,
 * orders, obstetrics, consent forms) open from the clinical overview: patient, then tab. Items, groups and modules the user may not open are hidden
 * (presentation only; the server checks every request).
 */
export const NAV_MODULES: NavModule[] = [
  {
    labelKey: 'common.nav.modules.access',
    groups: [
      {
        labelKey: 'common.nav.sections.workspace',
        items: [{ to: '/', labelKey: 'common.nav.items.overview', icon: Home, end: true }],
      },
      {
        labelKey: 'common.nav.sections.patientManagement',
        items: [
          {
            to: '/patients',
            labelKey: 'common.nav.items.directory',
            icon: Users,
            permission: P.patientRead,
            end: true,
          },
          {
            to: '/patients/new',
            labelKey: 'common.nav.items.register',
            icon: UserPlus,
            permission: P.patientRegister,
          },
        ],
      },
      {
        labelKey: 'common.nav.sections.clinics',
        items: [
          {
            to: '/outpatient/appointments',
            labelKey: 'common.nav.appointments',
            icon: CalendarClock,
            permission: P.appointmentRead,
          },
          {
            to: '/outpatient/book',
            labelKey: 'common.nav.book',
            icon: CalendarPlus,
            permission: P.appointmentBook,
          },
          {
            to: '/outpatient/queue',
            labelKey: 'common.nav.queue',
            icon: ListOrdered,
            permission: P.queueRead,
          },
        ],
      },
      {
        labelKey: 'common.nav.sections.patientJourney',
        items: [
          {
            to: '/admissions',
            labelKey: 'common.nav.items.admissions',
            icon: ClipboardList,
            permission: P.admissionRead,
            end: true,
          },
          {
            to: '/admissions/beds',
            labelKey: 'common.nav.items.beds',
            icon: LayoutGrid,
            permission: P.admissionRead,
          },
          {
            to: '/admissions?status=discharge_pending',
            labelKey: 'common.nav.items.dischargeAdmin',
            icon: LogOut,
            permission: P.admissionRead,
          },
        ],
      },
    ],
  },
  {
    labelKey: 'common.nav.modules.clinical',
    groups: [
      {
        labelKey: 'common.nav.sections.workspace',
        items: [
          {
            to: '/clinical/ward',
            labelKey: 'common.nav.items.clinicalOverview',
            icon: BedDouble,
            permission: P.clinicalRead,
          },
          {
            to: '/outpatient/my-day',
            labelKey: 'common.nav.items.myDay',
            icon: Stethoscope,
            permission: P.doctorDayRead,
          },
        ],
      },
      {
        labelKey: 'common.nav.sections.treatment',
        items: [
          {
            to: '/clinical/results',
            labelKey: 'common.nav.items.results',
            icon: FlaskConical,
            permission: P.clinicalRead,
          },
        ],
      },
      {
        labelKey: 'common.nav.sections.specialized',
        items: [
          {
            to: '/clinical/or',
            labelKey: 'common.nav.items.surgery',
            icon: HeartPulse,
            permission: P.clinicalRead,
          },
        ],
      },
      {
        labelKey: 'common.nav.sections.endOfCare',
        items: [
          {
            to: '/clinical/ward?tab=discharge',
            labelKey: 'common.nav.items.clinicalDischarge',
            icon: LogOut,
            permission: P.clinicalRead,
          },
        ],
      },
    ],
  },
  {
    labelKey: 'common.nav.modules.documents',
    groups: [
      {
        labelKey: null,
        items: [
          {
            to: '/admissions?open=packet',
            labelKey: 'common.nav.items.admissionPacket',
            icon: Printer,
            permission: P.admissionRead,
          },
        ],
      },
    ],
  },
  {
    labelKey: 'common.nav.modules.administration',
    groups: [
      {
        labelKey: null,
        items: [
          {
            to: '/integration/events',
            labelKey: 'common.nav.integrationEvents',
            icon: Network,
            permission: P.integrationEventsRead,
          },
        ],
      },
    ],
  },
];

/**
 * Whether a sidebar item is the current page. Items that share a path are told apart by the
 * query they carry (e.g. ?tab=vitals), so only one of them is highlighted.
 */
export function isNavItemActive(item: NavItem, pathname: string, search: string): boolean {
  const [path = '', query = ''] = item.to.split('?');
  const pathMatch =
    item.end || query ? pathname === path : pathname === path || pathname.startsWith(`${path}/`);
  if (!pathMatch) return false;
  const current = new URLSearchParams(search);
  const wanted = new URLSearchParams(query);
  if ([...wanted.keys()].length === 0) {
    // A plain item is not active while a sibling's preselection is in the URL.
    return !['tab', 'status', 'open'].some((k) => current.has(k));
  }
  return [...wanted.entries()].every(([k, v]) => current.get(k) === v);
}
