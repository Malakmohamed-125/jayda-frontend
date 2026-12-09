import {
  BedDouble,
  BookUser,
  CalendarClock,
  CalendarPlus,
  ClipboardList,
  ClipboardPen,
  FileCheck2,
  FileText,
  FlaskConical,
  HeartPulse,
  History,
  Home,
  LayoutGrid,
  ListOrdered,
  LogOut,
  Network,
  NotebookPen,
  Pill,
  Printer,
  Activity,
  Baby,
  Stethoscope,
  UserPlus,
  Users,
  UsersRound,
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
const chart = (tab: string) => `/clinical/ward?tab=${tab}`;

/**
 * Sidebar by module, in the order of the patient's journey (UX-04, layout agreed 9 Dec).
 * Items for one part of a patient's chart open the patient list with that part preselected:
 * choosing the patient lands directly on it. Items, groups and modules the user may not open
 * are hidden (presentation only; the server checks every request).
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
          {
            to: '/patients?tab=related',
            labelKey: 'common.nav.items.related',
            icon: UsersRound,
            permission: P.patientRead,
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
            to: '/patients?tab=visits',
            labelKey: 'common.nav.items.visits',
            icon: History,
            permission: P.patientRead,
          },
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
        labelKey: 'common.nav.sections.patientChart',
        items: [
          {
            to: chart('summary'),
            labelKey: 'common.nav.items.chart',
            icon: BookUser,
            permission: P.clinicalRead,
          },
          {
            to: chart('history'),
            labelKey: 'common.nav.items.history',
            icon: ClipboardPen,
            permission: P.clinicalRead,
          },
          {
            to: chart('notes'),
            labelKey: 'common.nav.items.notes',
            icon: NotebookPen,
            permission: P.clinicalRead,
          },
          {
            to: chart('vitals'),
            labelKey: 'common.nav.items.vitals',
            icon: Activity,
            permission: P.clinicalRead,
          },
        ],
      },
      {
        labelKey: 'common.nav.sections.treatment',
        items: [
          {
            to: chart('medications'),
            labelKey: 'common.nav.items.medications',
            icon: Pill,
            permission: P.clinicalRead,
          },
          {
            to: chart('orders'),
            labelKey: 'common.nav.items.orders',
            icon: FileText,
            permission: P.clinicalRead,
          },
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
          {
            to: chart('obstetrics'),
            labelKey: 'common.nav.items.obstetrics',
            icon: Baby,
            permission: P.clinicalRead,
          },
          {
            to: chart('forms'),
            labelKey: 'common.nav.items.consents',
            icon: FileCheck2,
            permission: P.clinicalRead,
          },
        ],
      },
      {
        labelKey: 'common.nav.sections.endOfCare',
        items: [
          {
            to: chart('discharge'),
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
