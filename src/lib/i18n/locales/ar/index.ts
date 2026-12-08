import { auth } from './auth';
import { common } from './common';
import { errors } from './errors';

export const ar = { common, errors, auth } as const;
