import type { RouteObject } from 'react-router';
import { patientAccessRoutes } from '@/features/patient-access/routes';

/** Feature route modules are registered here (lazy-loaded per feature). */
export const featureRoutes: RouteObject[] = [...patientAccessRoutes];
