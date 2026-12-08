import { admissions } from './admissions';
import { auth } from './auth';
import { clinical } from './clinical';
import { common } from './common';
import { errors } from './errors';
import { outpatient } from './outpatient';
import { patients } from './patients';

export const ar = { common, errors, auth, patients, outpatient, clinical, admissions } as const;
