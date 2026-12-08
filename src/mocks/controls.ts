import { resetMockDb } from './db';
import { scenarios, type FailureRule } from './scenarios/scenarios';

export interface MockControls {
  reset(): void;
  setLatency(ms: number): void;
  failNext(rule: FailureRule): void;
}

declare global {
  interface Window {
    __jaydaMock?: MockControls;
  }
}

export const mockControls: MockControls = {
  reset() {
    resetMockDb();
    scenarios.reset(DEFAULT_BROWSER_LATENCY_MS);
  },
  setLatency(ms) {
    scenarios.setLatency(ms);
  },
  failNext(rule) {
    scenarios.failNext(rule);
  },
};

/** Realistic default latency in the browser demo (tests use 0). */
export const DEFAULT_BROWSER_LATENCY_MS = 250;

/** Exposed for Playwright and manual demos. Exists only in mock mode. */
export function exposeMockControls(): void {
  scenarios.setLatency(DEFAULT_BROWSER_LATENCY_MS);
  window.__jaydaMock = mockControls;
}
