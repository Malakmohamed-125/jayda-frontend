import type { RouteObject } from 'react-router';
import { RequirePermission } from '@/components/layout/require-permission';
import { PERMISSIONS } from '@/lib/auth/permissions';

/** Patient Access routes (lazy-loaded per page for bundle size, CHK 15). */
export const patientAccessRoutes: RouteObject[] = [
  {
    element: <RequirePermission permission={PERMISSIONS.patientRegister} />,
    children: [
      {
        path: 'patients/new',
        lazy: async () => ({
          Component: (await import('./pages/patient-registration-page')).PatientRegistrationPage,
        }),
      },
    ],
  },
];
