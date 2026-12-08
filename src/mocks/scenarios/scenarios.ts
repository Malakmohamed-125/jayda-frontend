/**
 * Failure / latency scenario registry for the mock REST API (CHK 06).
 * Scenarios are one-shot or counted and are reset with the mock DB.
 */
export type FailureKind =
  | 'server' // 500 INTERNAL_ERROR
  | 'unavailable' // 503 SERVICE_UNAVAILABLE
  | 'timeout' // never responds; the client times out
  | 'network_before_commit' // connection drops; nothing applied
  | 'network_after_commit' // handler applies the change, then the response is lost
  | 'forbidden' // 403
  | 'unauthenticated'; // 401 (session expired)

export interface FailureRule {
  kind: FailureKind;
  method?: string;
  /** Substring of the request path, e.g. "/v1/patients". */
  path?: string;
  /** How many matching requests fail (default 1). */
  times?: number;
}

interface ScenarioState {
  latencyMs: number;
  failures: (FailureRule & { remaining: number })[];
}

const DEFAULT_LATENCY_MS = 0;
const state: ScenarioState = { latencyMs: DEFAULT_LATENCY_MS, failures: [] };

export const scenarios = {
  setLatency(ms: number): void {
    state.latencyMs = Math.max(0, ms);
  },
  getLatency(): number {
    return state.latencyMs;
  },
  failNext(rule: FailureRule): void {
    state.failures.push({ ...rule, remaining: rule.times ?? 1 });
  },
  /** Consume a matching failure rule, if any. */
  take(method: string, path: string): FailureKind | null {
    const rule = state.failures.find(
      (r) =>
        r.remaining > 0 && (!r.method || r.method === method) && (!r.path || path.includes(r.path)),
    );
    if (!rule) return null;
    rule.remaining -= 1;
    state.failures = state.failures.filter((r) => r.remaining > 0);
    return rule.kind;
  },
  pending(): readonly FailureRule[] {
    return state.failures;
  },
  reset(defaultLatencyMs = DEFAULT_LATENCY_MS): void {
    state.latencyMs = defaultLatencyMs;
    state.failures = [];
  },
};
