import {
  delay,
  http,
  HttpResponse,
  type DefaultBodyType,
  type HttpResponseResolver,
  type PathParams,
} from 'msw';
import type { Schemas } from '@/lib/api/schema';
import type { Permission } from '@/lib/auth/permissions';
import { db, saveDb } from '../db';
import { mockUsers, type MockUser } from '../fixtures/users';
import { scenarios } from '../scenarios/scenarios';

export const API_PREFIX = '*/api';

let requestCounter = 0;
function nextRequestId(): string {
  requestCounter += 1;
  return `mock-req-${String(requestCounter).padStart(6, '0')}`;
}

export function problem(
  status: number,
  code: Schemas['ErrorCode'],
  extra: Partial<Pick<Schemas['Problem'], 'errors' | 'duplicates' | 'detail' | 'warnings'>> = {},
): Response {
  const requestId = nextRequestId();
  const body: Schemas['Problem'] = {
    type: `https://jayda.local/problems/${code.toLowerCase()}`,
    title: code,
    status,
    code,
    requestId,
    ...extra,
  };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json', 'X-Request-Id': requestId },
  });
}

export function json(body: DefaultBodyType, status = 200): Response {
  return HttpResponse.json(body, { status, headers: { 'X-Request-Id': nextRequestId() } });
}

export function noContent(): Response {
  return new HttpResponse(null, { status: 204 });
}

export function currentUser(): MockUser | null {
  return mockUsers.find((u) => u.username === db.sessionUsername) ?? null;
}

/** Simulated server-side authorization: 401 without session, 403 without permission. */
export function authorize(permission?: Permission): MockUser | Response {
  const user = currentUser();
  if (!user) return problem(401, 'UNAUTHENTICATED');
  if (permission && !user.permissions.includes(permission)) return problem(403, 'FORBIDDEN');
  return user;
}

type Method = 'get' | 'post' | 'patch' | 'delete';

/**
 * Wraps every handler with latency, failure scenarios, correlation-id echo and persistence.
 * `network_after_commit` runs the resolver (the write is applied) and then drops the response.
 */
export function route<Params extends PathParams>(
  method: Method,
  path: string,
  resolver: HttpResponseResolver<Params>,
) {
  return http[method]<Params>(`${API_PREFIX}${path}`, async (info) => {
    const latency = scenarios.getLatency();
    if (latency > 0) await delay(latency);
    const url = new URL(info.request.url);
    const failure = scenarios.take(info.request.method, url.pathname);
    if (failure === 'timeout') {
      await delay('infinite');
    }
    if (failure === 'network_before_commit') return HttpResponse.error();
    if (failure === 'server') return problem(500, 'INTERNAL_ERROR');
    if (failure === 'unavailable') return problem(503, 'SERVICE_UNAVAILABLE');
    if (failure === 'forbidden') return problem(403, 'FORBIDDEN');
    if (failure === 'unauthenticated') {
      db.sessionUsername = null;
      saveDb();
      return problem(401, 'SESSION_EXPIRED');
    }
    const response = (await resolver(info)) as Response | undefined;
    saveDb();
    if (failure === 'network_after_commit') return HttpResponse.error();
    if (!response) return problem(500, 'INTERNAL_ERROR');
    const correlationId = info.request.headers.get('X-Correlation-Id');
    if (correlationId) response.headers.set('X-Correlation-Id', correlationId);
    return response;
  });
}

/**
 * Simulated idempotency (FAP B7): a repeated key returns the stored response; the operation
 * record lets the client verify an uncertain outcome via GET /v1/operations/{key}.
 */
export async function withIdempotency(
  request: Request,
  resourceType: string,
  run: () => Promise<Response> | Response,
): Promise<Response> {
  const key = request.headers.get('Idempotency-Key');
  if (!key) {
    return problem(400, 'VALIDATION_FAILED', {
      errors: [{ field: 'Idempotency-Key', code: 'required' }],
    });
  }
  const existing = db.operations[key];
  if (existing) {
    return HttpResponse.json(existing.response as DefaultBodyType, {
      status: existing.httpStatus,
      headers: {
        'Content-Type':
          existing.httpStatus >= 400 ? 'application/problem+json' : 'application/json',
        'Idempotent-Replayed': 'true',
      },
    });
  }
  const response = await run();
  const body: unknown = response.status === 204 ? null : await response.clone().json();
  const resourceId =
    response.ok && typeof body === 'object' && body !== null ? extractId(body) : null;
  db.operations[key] = {
    key,
    status: response.ok ? 'completed' : 'failed',
    httpStatus: response.status,
    resourceType,
    resourceId,
    response: body,
  };
  return response;
}

function extractId(body: object): string | null {
  if ('id' in body && typeof body.id === 'string') return body.id;
  if (
    'queueEntry' in body &&
    typeof body.queueEntry === 'object' &&
    body.queueEntry &&
    'id' in body.queueEntry
  ) {
    return String(body.queueEntry.id);
  }
  return null;
}

export function encodeCursor(offset: number): string {
  return btoa(`o:${String(offset)}`);
}

export function decodeCursor(cursor: string | null): number {
  if (!cursor) return 0;
  try {
    const decoded = atob(cursor);
    const value = Number(decoded.slice(2));
    return decoded.startsWith('o:') && Number.isInteger(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function paginate<T>(
  items: T[],
  url: URL,
): { items: T[]; nextCursor: string | null; total: number } {
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? 20) || 20));
  const offset = decodeCursor(url.searchParams.get('cursor'));
  const page = items.slice(offset, offset + limit);
  const nextOffset = offset + limit;
  return {
    items: page,
    nextCursor: nextOffset < items.length ? encodeCursor(nextOffset) : null,
    total: items.length,
  };
}
