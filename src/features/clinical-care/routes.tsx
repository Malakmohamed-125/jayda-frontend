import type { RouteObject } from 'react-router';
import { RequirePermission } from '@/components/layout/require-permission';
import { PERMISSIONS } from '@/lib/auth/permissions';

/** Clinical Care routes (FAP B2/B3/B6), lazy-loaded per page. All content is PROVISIONAL (C-xx). */
export const clinicalRoutes: RouteObject[] = [
  {
    element: <RequirePermission permission={PERMISSIONS.clinicalRead} />,
    children: [
      {
        path: 'clinical/encounters/:encounterId',
        lazy: async () => ({ Component: (await import('./pages/encounter-page')).EncounterPage }),
      },
      {
        path: 'clinical/ward',
        lazy: async () => ({ Component: (await import('./pages/ward-page')).WardPage }),
      },
      {
        path: 'clinical/results',
        lazy: async () => ({ Component: (await import('./pages/results-page')).ResultsPage }),
      },
      {
        path: 'clinical/or',
        lazy: async () => ({ Component: (await import('./pages/or-board-page')).OrBoardPage }),
      },
      {
        path: 'clinical/surgery/:caseId',
        lazy: async () => ({ Component: (await import('./pages/case-page')).CasePage }),
      },
    ],
  },
];
