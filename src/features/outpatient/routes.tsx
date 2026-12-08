import type { RouteObject } from 'react-router';
import { RequirePermission } from '@/components/layout/require-permission';
import { PERMISSIONS } from '@/lib/auth/permissions';

/** Outpatient Clinics routes (FAP Module 8), lazy-loaded per page. */
export const outpatientRoutes: RouteObject[] = [
  {
    element: <RequirePermission permission={PERMISSIONS.appointmentRead} />,
    children: [
      {
        path: 'outpatient/appointments',
        lazy: async () => ({
          Component: (await import('./pages/appointments-page')).AppointmentsPage,
        }),
      },
    ],
  },
  {
    element: <RequirePermission permission={PERMISSIONS.appointmentBook} />,
    children: [
      {
        path: 'outpatient/book',
        lazy: async () => ({
          Component: (await import('./pages/book-appointment-page')).BookAppointmentPage,
        }),
      },
    ],
  },
  {
    element: <RequirePermission permission={PERMISSIONS.queueRead} />,
    children: [
      {
        path: 'outpatient/queue',
        lazy: async () => ({ Component: (await import('./pages/queue-page')).QueuePage }),
      },
    ],
  },
  {
    element: <RequirePermission permission={PERMISSIONS.doctorDayRead} />,
    children: [
      {
        path: 'outpatient/my-day',
        lazy: async () => ({ Component: (await import('./pages/my-day-page')).MyDayPage }),
      },
    ],
  },
];
