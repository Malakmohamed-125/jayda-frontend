import type { Schemas } from '@/lib/api/schema';
import { mockClock } from '../clock';
import { db } from '../db';
import { mockUsers } from '../fixtures/users';
import { currentUser, json, noContent, problem, route } from './http-helpers';

const SESSION_HOURS = 8;

function toSession(user: (typeof mockUsers)[number]): Schemas['Session'] {
  return {
    user: user.user,
    permissions: user.permissions,
    expiresAt: new Date(mockClock.now().getTime() + SESSION_HOURS * 3_600_000).toISOString(),
    simulated: true,
  };
}

/** SIMULATED authentication. Development and tests only; never a production security model. */
export const authHandlers = [
  route('get', '/v1/auth/session', () => {
    const user = currentUser();
    return user ? json(toSession(user)) : problem(401, 'UNAUTHENTICATED');
  }),
  route('post', '/v1/auth/session', async ({ request }) => {
    const body = (await request.json()) as Schemas['SignInRequest'];
    const user = mockUsers.find((u) => u.username === body.username.trim().toLowerCase());
    if (!user) return problem(401, 'UNAUTHENTICATED');
    db.sessionUsername = user.username;
    return json(toSession(user));
  }),
  route('delete', '/v1/auth/session', () => {
    db.sessionUsername = null;
    return noContent();
  }),
];
