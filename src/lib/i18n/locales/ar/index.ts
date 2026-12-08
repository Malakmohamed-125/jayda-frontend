import { auth } from './auth';
import { common } from './common';
import { errors } from './errors';
import { outpatient } from './outpatient';
import { patients } from './patients';

export const ar = { common, errors, auth, patients, outpatient } as const;
