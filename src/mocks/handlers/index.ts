import { admissionHandlers } from './admissions';
import { authHandlers } from './auth';
import { clinicalFileHandlers } from './clinical-files';
import { clinicalFormHandlers } from './clinical-forms';
import { clinicalOrderHandlers } from './clinical-orders';
import { clinicalPeriopHandlers } from './clinical-periop';
import { clinicalRecordHandlers } from './clinical-records';
import { operationHandlers } from './operations';
import { outpatientHandlers } from './outpatient';
import { patientLinkHandlers } from './patient-links';
import { patientHandlers } from './patients';

// Specific routes (duplicate-check) are registered before parameterised ones inside each module.
export const handlers = [
  ...authHandlers,
  ...patientLinkHandlers,
  ...patientHandlers,
  ...admissionHandlers,
  ...outpatientHandlers,
  ...clinicalRecordHandlers,
  ...clinicalOrderHandlers,
  ...clinicalPeriopHandlers,
  ...clinicalFormHandlers,
  ...clinicalFileHandlers,
  ...operationHandlers,
];
