import { describe, expect, it, vi } from 'vitest';
import { authActions, authStore } from './auth-store';
import { hasPermission, PERMISSIONS } from './permissions';

describe('auth store (simulated session)', () => {
  it('bootstraps as unauthenticated when there is no session', async () => {
    await authActions.bootstrap();
    expect(authStore.getState().status).toBe('unauthenticated');
  });

  it('signs in, exposes permissions and clears caches on identity change', async () => {
    const onIdentityChange = vi.fn();
    authActions.configure({ onIdentityChange });
    await authActions.signIn('reception1');
    const { session, status } = authStore.getState();
    expect(status).toBe('authenticated');
    expect(session?.simulated).toBe(true);
    expect(hasPermission(session, PERMISSIONS.patientRegister)).toBe(true);
    expect(hasPermission(session, PERMISSIONS.appointmentOverbook)).toBe(false);
    expect(onIdentityChange).toHaveBeenCalledTimes(1);
  });

  it('sign-out clears session state and caches even if the server call fails', async () => {
    const onIdentityChange = vi.fn();
    await authActions.signIn('doctor1');
    authActions.configure({
      onIdentityChange,
      adapter: {
        getSession: vi.fn(),
        signIn: vi.fn(),
        signOut: vi.fn().mockRejectedValue(new Error('offline')),
      },
    });
    await authActions.signOut('user');
    expect(authStore.getState()).toMatchObject({
      status: 'unauthenticated',
      session: null,
      lastSignOutReason: 'user',
    });
    expect(onIdentityChange).toHaveBeenCalled();
  });

  it('markExpired only affects an authenticated session', () => {
    authActions.markExpired();
    expect(authStore.getState().lastSignOutReason).toBeNull();
  });

  it('rejects unknown demo users', async () => {
    await expect(authActions.signIn('intruder')).rejects.toBeTruthy();
    expect(authStore.getState().status).not.toBe('authenticated');
  });

  it('hasPermission is false without a session', () => {
    expect(hasPermission(null, PERMISSIONS.patientRead)).toBe(false);
  });
});
