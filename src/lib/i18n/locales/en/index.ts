import type { ar } from '../ar/index';
import type { LocaleShape } from '../shape';
import { auth } from './auth';
import { common } from './common';
import { errors } from './errors';

export const en: LocaleShape<typeof ar> = { common, errors, auth };
