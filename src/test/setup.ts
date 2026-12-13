import '@testing-library/jest-dom/vitest';
// jsdom has no IndexedDB; the offline draft store (CC-91) runs on an in-memory implementation.
import 'fake-indexeddb/auto';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import '@/lib/i18n/types';
import { i18n } from '@/lib/i18n/i18n';
import { authActions } from '@/lib/auth/auth-store';
import { resetOfflineDbForTests } from '@/lib/offline/offline-db';
import { offlineActions } from '@/lib/offline/offline-store';
import { mockClock } from '@/mocks/clock';
import { resetMockDb } from '@/mocks/db';
import { scenarios } from '@/mocks/scenarios/scenarios';
import { server } from '@/mocks/server';

// Screens such as the encounter workspace load several queries before they render. On shared CI
// runners with coverage instrumentation that can take longer than Testing Library's 1 s default,
// which made findBy* queries flaky. This only changes how long a query waits; no assertion is
// relaxed.
configure({ asyncUtilTimeout: 5000 });

// jsdom lacks ResizeObserver (used by Radix for layout measurement). Inert stub, test-only.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

/** Deterministic "now" for every test: Monday 2026-12-07 09:00 Cairo (07:00 UTC). */
export const TEST_NOW = new Date('2026-12-07T07:00:00.000Z');

beforeAll(() => {
  // Any request without a handler fails the test (CHK 06: no silent fallback to real APIs).
  server.listen({ onUnhandledFrame: 'error' });
});

beforeEach(async () => {
  // The UI and the mock server share one fixed "now". Only Date is faked; timers stay real.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TEST_NOW);
  mockClock.set(TEST_NOW);
  // Tests are written against the synthetic dataset, not the prototype's demo data.
  resetMockDb('test');
  scenarios.reset(0);
  authActions.reset();
  await resetOfflineDbForTests();
  offlineActions.clear();
  await i18n.changeLanguage('ar');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
