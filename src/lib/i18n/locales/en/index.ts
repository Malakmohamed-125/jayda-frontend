import type { ar } from '../ar/index';
import type { LocaleShape } from '../shape';
import { admissions } from './admissions';
import { auth } from './auth';
import { clinical } from './clinical';
import { common } from './common';
import { errors } from './errors';
import { outpatient } from './outpatient';
import { patients } from './patients';

export const en: LocaleShape<typeof ar> = {
  common,
  errors,
  auth,
  patients,
  outpatient,
  clinical,
  admissions,
};
