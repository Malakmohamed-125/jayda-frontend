import type { RouteObject } from 'react-router';
import { RequirePermission } from '@/components/layout/require-permission';
import { PERMISSIONS } from '@/lib/auth/permissions';

/** Admissions, beds and the simulated integration outbox (Module 1). Rules are PROVISIONAL (J-xx). */
export const admissionRoutes: RouteObject[] = [
  {
    element: <RequirePermission permission={PERMISSIONS.admissionRead} />,
    children: [
      {
        path: 'admissions',
        lazy: async () => ({ Component: (await import('./pages/admissions-page')).AdmissionsPage }),
      },
      {
        path: 'admissions/beds',
        lazy: async () => ({ Component: (await import('./pages/bed-board-page')).BedBoardPage }),
      },
      {
        path: 'admissions/discharge',
        lazy: async () => ({
          Component: (await import('./pages/discharge-admin-page')).DischargeAdminPage,
        }),
      },
      {
        path: 'admissions/:admissionId',
        lazy: async () => ({ Component: (await import('./pages/admission-page')).AdmissionPage }),
      },
    ],
  },
  {
    element: <RequirePermission permission={PERMISSIONS.admissionManage} />,
    children: [
      {
        path: 'admissions/new',
        lazy: async () => ({
          Component: (await import('./pages/new-admission-page')).NewAdmissionPage,
        }),
      },
    ],
  },
  {
    element: <RequirePermission permission={PERMISSIONS.integrationEventsRead} />,
    children: [
      {
        path: 'integration/events',
        lazy: async () => ({
          Component: (await import('./pages/integration-events-page')).IntegrationEventsPage,
        }),
      },
    ],
  },
];
