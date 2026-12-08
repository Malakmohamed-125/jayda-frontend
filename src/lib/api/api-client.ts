import createClient, { type Middleware } from 'openapi-fetch';
import { env } from '@/lib/env';
import { i18n } from '@/lib/i18n/i18n';
import { monitoring } from '@/lib/monitoring/monitoring';
import { ApiError, isAbortError, normalizeApiError } from './api-error';
import type { ApiPaths } from './schema';
import { sessionEvents } from './session-events';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function resolveBaseUrl(base: string): string {
  // openapi-fetch builds `new Request(url)`, which needs an absolute URL outside the browser (tests).
  if (/^https?:\/\//.test(base)) return base;
  return new URL(base, globalThis.location.origin).toString().replace(/\/$/, '');
}

/**
 * fetch wrapper: per-request timeout combined with caller cancellation (TanStack Query signal),
 * and classification of transport failures. A transport failure on a write is an UNKNOWN outcome.
 */
async function fetchWithTimeout(request: Request): Promise<Response> {
  const timeoutMs = Number(request.headers.get('X-Jayda-Timeout-Ms')) || env.apiTimeoutMs;
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = AbortSignal.any([request.signal, timeoutSignal]);
  const outgoing = new Request(request, { signal });
  outgoing.headers.delete('X-Jayda-Timeout-Ms');
  const isWrite = !SAFE_METHODS.has(request.method);
  try {
    return await globalThis.fetch(outgoing);
  } catch (error) {
    if (timeoutSignal.aborted) {
      throw new ApiError({ kind: 'timeout', outcomeUnknown: isWrite });
    }
    if (request.signal.aborted || isAbortError(error)) {
      throw error; // caller cancelled: not an error to report
    }
    throw new ApiError({ kind: 'network', outcomeUnknown: isWrite });
  }
}

const correlationMiddleware: Middleware = {
  onRequest({ request }) {
    request.headers.set('X-Correlation-Id', crypto.randomUUID());
    request.headers.set('Accept-Language', i18n.language);
    return request;
  },
  onResponse({ response, request }) {
    if (response.status === 401) {
      sessionEvents.emitUnauthenticated();
    }
    if (!response.ok) {
      // Privacy-safe: method, templated status and request id only. No URL, body or patient data.
      monitoring.captureApiFailure({
        method: request.method,
        status: response.status,
        requestId: response.headers.get('X-Request-Id') ?? undefined,
      });
    }
    return response;
  },
};

export const apiClient = createClient<ApiPaths>({
  baseUrl: resolveBaseUrl(env.apiBaseUrl),
  fetch: fetchWithTimeout,
});
apiClient.use(correlationMiddleware);

interface FetchResult<D> {
  data?: D;
  error?: unknown;
  response: Response;
}

/** Return the typed body or throw a normalized ApiError. Use in every feature API function. */
export async function unwrap<D>(call: Promise<FetchResult<D>>): Promise<D> {
  const { data, error, response } = await call;
  if (!response.ok || error !== undefined) {
    throw normalizeApiError(error, response);
  }
  if (data === undefined) {
    throw new ApiError({ kind: 'unknown', status: response.status });
  }
  return data;
}

/** For 204 responses. */
export async function unwrapVoid(call: Promise<FetchResult<unknown>>): Promise<void> {
  const { error, response } = await call;
  if (!response.ok || error !== undefined) {
    throw normalizeApiError(error, response);
  }
}

/** Per-operation timeout override (ARCH 9: operation-specific timeouts). */
export function timeoutHeader(ms: number): Record<string, string> {
  return { 'X-Jayda-Timeout-Ms': String(ms) };
}
