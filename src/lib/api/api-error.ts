import type { ErrorCode, FieldError, Problem, Schemas } from './schema';

/**
 * One frontend error model for every REST failure (ARCH 22, CHK 12).
 * - `validation`/`conflict`/... : definite failure, the server rejected the request.
 * - `timeout`/`network` on a write: the outcome is UNKNOWN (the server may have committed it).
 */
export type ApiErrorKind =
  | 'validation'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'unprocessable'
  | 'rate_limited'
  | 'server'
  | 'unavailable'
  | 'timeout'
  | 'network'
  | 'unknown';

export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;
  readonly code: ErrorCode | undefined;
  readonly fieldErrors: FieldError[];
  readonly duplicates: Schemas['DuplicateCandidate'][];
  /** Clinical warnings that may be overridden with a documented reason (e.g. ALLERGY_WARNING). */
  readonly warnings: NonNullable<Problem['warnings']>;
  readonly requestId: string | undefined;
  /** True when a write may or may not have been applied by the server. */
  readonly outcomeUnknown: boolean;

  constructor(init: {
    kind: ApiErrorKind;
    status?: number | undefined;
    code?: ErrorCode | undefined;
    fieldErrors?: FieldError[] | undefined;
    duplicates?: Schemas['DuplicateCandidate'][] | undefined;
    warnings?: Problem['warnings'] | undefined;
    requestId?: string | undefined;
    outcomeUnknown?: boolean | undefined;
  }) {
    // The message is intentionally generic: it may reach logs and must not carry patient data.
    super(`API error: ${init.kind}${init.status ? ` (${init.status})` : ''}`);
    this.kind = init.kind;
    this.status = init.status;
    this.code = init.code;
    this.fieldErrors = init.fieldErrors ?? [];
    this.duplicates = init.duplicates ?? [];
    this.warnings = init.warnings ?? [];
    this.requestId = init.requestId;
    this.outcomeUnknown = init.outcomeUnknown ?? false;
  }

  /** Safe to retry automatically for READS only. */
  get retryable(): boolean {
    return ['server', 'unavailable', 'timeout', 'network', 'rate_limited', 'unknown'].includes(
      this.kind,
    );
  }
}

export function kindFromStatus(status: number): ApiErrorKind {
  if (status === 400) return 'validation';
  if (status === 401) return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409 || status === 412) return 'conflict';
  if (status === 422) return 'unprocessable';
  if (status === 429) return 'rate_limited';
  if (status === 502 || status === 503 || status === 504) return 'unavailable';
  if (status >= 500) return 'server';
  return 'unknown';
}

function isProblem(value: unknown): value is Problem {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    'code' in value &&
    typeof (value as { code: unknown }).code === 'string'
  );
}

/** Build an ApiError from an openapi-fetch `error` body and the HTTP response. */
export function normalizeApiError(body: unknown, response: Response): ApiError {
  const requestId =
    response.headers.get('X-Request-Id') ?? response.headers.get('X-Correlation-Id') ?? undefined;
  if (isProblem(body)) {
    return new ApiError({
      kind: kindFromStatus(response.status),
      status: response.status,
      code: body.code,
      fieldErrors: body.errors,
      duplicates: body.duplicates,
      warnings: body.warnings,
      requestId: body.requestId ?? requestId,
    });
  }
  return new ApiError({
    kind: kindFromStatus(response.status),
    status: response.status,
    requestId,
  });
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError({ kind: 'unknown' });
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
