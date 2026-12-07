import { apiClient, unwrap, unwrapVoid } from '@/lib/api/api-client';
import { toApiError } from '@/lib/api/api-error';
import type { Session } from './permissions';

/**
 * Replaceable authentication boundary (CHK 10, ARCH 15). Phase 1 uses a SIMULATED REST session
 * served by MSW. A real OIDC (authorization code + PKCE) or identity-service adapter implements
 * the same interface later; no UI code changes. Tokens are never stored in web storage.
 */
export interface AuthAdapter {
  getSession(): Promise<Session | null>;
  signIn(username: string): Promise<Session>;
  signOut(): Promise<void>;
}

export const restSessionAdapter: AuthAdapter = {
  async getSession() {
    try {
      return await unwrap(apiClient.GET('/v1/auth/session'));
    } catch (error) {
      if (toApiError(error).kind === 'unauthenticated') return null;
      throw error;
    }
  },
  signIn(username) {
    return unwrap(apiClient.POST('/v1/auth/session', { body: { username } }));
  },
  async signOut() {
    await unwrapVoid(apiClient.DELETE('/v1/auth/session'));
  },
};
