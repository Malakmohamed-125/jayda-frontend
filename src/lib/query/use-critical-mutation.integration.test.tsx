import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { apiClient, unwrap } from '@/lib/api/api-client';
import { authActions } from '@/lib/auth/auth-store';
import type { Schemas } from '@/lib/api/schema';
import { db } from '@/mocks/db';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { createTestQueryClient } from '@/test/render';
import { useCriticalMutation } from './use-critical-mutation';

type Person = Schemas['RelatedPerson'];
const PATIENT = 'pat-0001';
const body: Schemas['RelatedPersonInput'] = {
  relation: 'relative',
  fullName: 'قريب تجريبي',
  isGuarantor: false,
  isConsentSignatory: false,
};

function setup() {
  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const confirmed: Person[] = [];
  const hook = renderHook(
    () =>
      useCriticalMutation<Schemas['RelatedPersonInput'], Person>({
        mutationFn: (vars, key) =>
          unwrap(
            apiClient.POST('/v1/patients/{patientId}/related-persons', {
              params: { path: { patientId: PATIENT }, header: { 'Idempotency-Key': key } },
              body: vars,
            }),
          ),
        recoverFromOperation: async (operation) => {
          const people = await unwrap(
            apiClient.GET('/v1/patients/{patientId}/related-persons', {
              params: { path: { patientId: PATIENT } },
            }),
          );
          return people.find((p) => p.id === operation.resourceId)!;
        },
        onConfirmed: (data) => {
          confirmed.push(data);
        },
      }),
    { wrapper },
  );
  return { ...hook, confirmed };
}

const count = () => db.relatedPersons.filter((r) => r.patientId === PATIENT).length;

describe('useCriticalMutation (safe writes)', () => {
  it('confirms only after the server responds', async () => {
    await authActions.signIn('reception1');
    const { result, confirmed } = setup();
    let outcome: Awaited<ReturnType<typeof result.current.submit>> | undefined;
    await act(async () => {
      outcome = await result.current.submit(body);
    });
    expect(outcome?.status).toBe('confirmed');
    expect(result.current.outcome.state).toBe('confirmed');
    expect(confirmed).toHaveLength(1);
  });

  it('reports a definite rejection and allows a new attempt', async () => {
    await authActions.signIn('reception1');
    scenarios.failNext({ kind: 'server', method: 'POST' });
    const { result } = setup();
    await act(async () => {
      await result.current.submit(body);
    });
    expect(result.current.outcome).toMatchObject({ state: 'rejected' });
    expect(result.current.isBlocked).toBe(false);
  });

  it('blocks resubmission after a lost response and recovers it by verification', async () => {
    await authActions.signIn('reception1');
    const before = count();
    scenarios.failNext({ kind: 'network_after_commit', method: 'POST' });
    const { result, confirmed } = setup();
    await act(async () => {
      await result.current.submit(body);
    });
    expect(result.current.outcome.state).toBe('uncertain');
    expect(result.current.isBlocked).toBe(true);
    let ignored: Awaited<ReturnType<typeof result.current.submit>> | undefined;
    await act(async () => {
      ignored = await result.current.submit(body);
    });
    expect(ignored?.status).toBe('ignored');

    await act(async () => {
      await result.current.verify();
    });
    expect(result.current.outcome.state).toBe('confirmed');
    expect(confirmed).toHaveLength(1);
    expect(count()).toBe(before + 1);
  });

  it('reports "not applied" when the request never reached the server', async () => {
    await authActions.signIn('reception1');
    const before = count();
    scenarios.failNext({ kind: 'network_before_commit', method: 'POST' });
    const { result } = setup();
    await act(async () => {
      await result.current.submit(body);
    });
    await act(async () => {
      await result.current.verify();
    });
    expect(result.current.outcome.state).toBe('verified_not_applied');
    expect(count()).toBe(before);
    await act(async () => {
      await result.current.submit(body);
    });
    expect(result.current.outcome.state).toBe('confirmed');
    expect(count()).toBe(before + 1);
  });

  it('keeps the outcome uncertain when verification itself fails, and resets', async () => {
    await authActions.signIn('reception1');
    scenarios.failNext({ kind: 'network_after_commit', method: 'POST' });
    const { result } = setup();
    await act(async () => {
      await result.current.submit(body);
    });
    scenarios.failNext({ kind: 'unavailable', method: 'GET', path: '/v1/operations' });
    await act(async () => {
      await result.current.verify();
    });
    expect(result.current.outcome.state).toBe('verify_failed');
    act(() => {
      result.current.reset();
    });
    await waitFor(() => expect(result.current.outcome.state).toBe('idle'));
  });
});
