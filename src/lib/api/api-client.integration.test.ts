import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { authActions, authStore } from '@/lib/auth/auth-store';
import { newIdempotencyKey } from '@/lib/api/idempotency';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { server } from '@/mocks/server';
import { apiClient, unwrap } from './api-client';
import { ApiError } from './api-error';

describe('shared typed REST client against MSW', () => {
  it('sends a correlation id and the UI language on every request', async () => {
    let seen: Headers | null = null;
    server.use(
      http.get('*/api/v1/outpatient/specialties', ({ request }) => {
        seen = request.headers;
        return HttpResponse.json([]);
      }),
    );
    await apiClient.GET('/v1/outpatient/specialties');
    expect(seen!.get('X-Correlation-Id')).toMatch(/[0-9a-f-]{36}/);
    expect(seen!.get('Accept-Language')).toBe('ar');
  });

  it('turns a dropped connection on a write into an UNKNOWN outcome', async () => {
    await authActions.signIn('reception1');
    scenarios.failNext({ kind: 'network_after_commit', method: 'POST' });
    const error = await unwrap(
      apiClient.POST('/v1/patients/{patientId}/related-persons', {
        params: {
          path: { patientId: 'pat-0001' },
          header: { 'Idempotency-Key': newIdempotencyKey() },
        },
        body: {
          relation: 'relative',
          fullName: 'قريب',
          isGuarantor: false,
          isConsentSignatory: false,
        },
      }),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe('network');
    expect((error as ApiError).outcomeUnknown).toBe(true);
  });

  it('a dropped connection on a read is retryable and not an unknown outcome', async () => {
    await authActions.signIn('reception1');
    scenarios.failNext({ kind: 'network_before_commit' });
    const error = (await unwrap(apiClient.GET('/v1/outpatient/specialties')).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(error.kind).toBe('network');
    expect(error.outcomeUnknown).toBe(false);
    expect(error.retryable).toBe(true);
  });

  it('times out using the configured timeout', async () => {
    await authActions.signIn('reception1');
    scenarios.failNext({ kind: 'timeout' });
    const error = (await unwrap(apiClient.GET('/v1/outpatient/specialties')).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(error.kind).toBe('timeout');
  });

  it('a 401 ends the session and clears identity', async () => {
    await authActions.signIn('reception1');
    expect(authStore.getState().status).toBe('authenticated');
    scenarios.failNext({ kind: 'unauthenticated' });
    await apiClient.GET('/v1/outpatient/specialties');
    expect(authStore.getState().status).toBe('unauthenticated');
    expect(authStore.getState().lastSignOutReason).toBe('expired');
  });

  it('5xx responses are normalized without exposing server text', async () => {
    await authActions.signIn('reception1');
    scenarios.failNext({ kind: 'server' });
    const error = (await unwrap(apiClient.GET('/v1/outpatient/specialties')).catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(error.kind).toBe('server');
    expect(error.code).toBe('INTERNAL_ERROR');
    expect(error.requestId).toMatch(/^mock-req-/);
  });

  it('caller cancellation is propagated as an AbortError, not an API failure', async () => {
    const controller = new AbortController();
    await authActions.signIn('reception1');
    scenarios.setLatency(200);
    const pending = apiClient.GET('/v1/outpatient/specialties', { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
