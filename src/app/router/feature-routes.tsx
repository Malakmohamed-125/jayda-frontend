import type { RouteObject } from 'react-router';
import { admissionRoutes } from '@/features/admissions/routes';
import { clinicalRoutes } from '@/features/clinical-care/routes';
import { outpatientRoutes } from '@/features/outpatient/routes';
import { patientAccessRoutes } from '@/features/patient-access/routes';

/** Feature route modules are registered here (lazy-loaded per feature). */
export const featureRoutes: RouteObject[] = [
  ...patientAccessRoutes,
  ...admissionRoutes,
  ...outpatientRoutes,
  ...clinicalRoutes,
];
