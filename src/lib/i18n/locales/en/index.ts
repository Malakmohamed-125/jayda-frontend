import type { ar } from '../ar/index';
import type { LocaleShape } from '../shape';
import { auth } from './auth';
import { common } from './common';
import { errors } from './errors';
import { patients } from './patients';

export const en: LocaleShape<typeof ar> = { common, errors, auth, patients };
