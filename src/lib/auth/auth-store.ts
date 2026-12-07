import { createStore, useStore } from 'zustand';
import { sessionEvents } from '@/lib/api/session-events';
import { restSessionAdapter, type AuthAdapter } from './auth-adapter';
import { hasPermission, type Permission, type Session } from './permissions';

export type AuthStatus = 'unknown' | 'authenticated' | 'unauthenticated';
export type SignOutReason = 'user' | 'expired' | 'idle';

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  lastSignOutReason: SignOutReason | null;
}

interface AuthDeps {
  adapter: AuthAdapter;
  /** Clears all server-state caches. Called on every identity change (CHK 07, 10). */
  onIdentityChange: () => void;
}

const defaultDeps: AuthDeps = { adapter: restSessionAdapter, onIdentityChange: () => undefined };
let deps: AuthDeps = defaultDeps;

const initialState: AuthState = { status: 'unknown', session: null, lastSignOutReason: null };

/** In-memory only: no persistence of session or tokens (CHK 08). */
export const authStore = createStore<AuthState>(() => initialState);

function clearIdentity(reason: SignOutReason): void {
  deps.onIdentityChange();
  authStore.setState({ status: 'unauthenticated', session: null, lastSignOutReason: reason });
}

let bootstrapPromise: Promise<void> | null = null;

export const authActions = {
  configure(next: Partial<AuthDeps>): void {
    deps = { ...deps, ...next };
  },
  /** Resolve the current session once (used by the root route loader). */
  bootstrap(): Promise<void> {
    if (authStore.getState().status !== 'unknown') return Promise.resolve();
    bootstrapPromise ??= deps.adapter
      .getSession()
      .then((session) => {
        authStore.setState({
          status: session ? 'authenticated' : 'unauthenticated',
          session,
        });
      })
      .catch(() => {
        authStore.setState({ status: 'unauthenticated', session: null });
      })
      .finally(() => {
        bootstrapPromise = null;
      });
    return bootstrapPromise;
  },
  async signIn(username: string): Promise<void> {
    deps.onIdentityChange(); // shared-device user switch: never show the previous user's data
    const session = await deps.adapter.signIn(username);
    authStore.setState({ status: 'authenticated', session, lastSignOutReason: null });
  },
  async signOut(reason: SignOutReason = 'user'): Promise<void> {
    try {
      if (reason !== 'expired') await deps.adapter.signOut();
    } catch {
      // Local sign-out must succeed even if the server call fails.
    } finally {
      clearIdentity(reason);
    }
  },
  markExpired(): void {
    if (authStore.getState().status === 'authenticated') clearIdentity('expired');
  },
  /** Test helper: restore initial state and default dependencies. */
  reset(): void {
    deps = defaultDeps;
    bootstrapPromise = null;
    authStore.setState(initialState, true);
  },
};

sessionEvents.onUnauthenticated(() => {
  authActions.markExpired();
});

export function useAuth<T>(selector: (state: AuthState) => T): T {
  return useStore(authStore, selector);
}

export function useSession(): Session | null {
  return useAuth((state) => state.session);
}

export function usePermission(permission: Permission): boolean {
  return useAuth((state) => hasPermission(state.session, permission));
}
