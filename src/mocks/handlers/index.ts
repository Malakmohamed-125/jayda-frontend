import { authHandlers } from './auth';
import { operationHandlers } from './operations';
import { outpatientHandlers } from './outpatient';
import { patientHandlers } from './patients';

// Specific routes (duplicate-check) are registered before parameterised ones inside each module.
export const handlers = [
  ...authHandlers,
  ...patientHandlers,
  ...outpatientHandlers,
  ...operationHandlers,
];
