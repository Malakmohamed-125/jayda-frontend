import { describe, expect, it } from 'vitest';
import { ApiError, kindFromStatus, normalizeApiError, toApiError } from './api-error';

describe('API error mapping', () => {
  it.each([
    [400, 'validation'],
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'conflict'],
    [412, 'conflict'],
    [422, 'unprocessable'],
    [429, 'rate_limited'],
    [500, 'server'],
    [503, 'unavailable'],
    [418, 'unknown'],
  ] as const)('maps HTTP %i to %s', (status, kind) => {
    expect(kindFromStatus(status)).toBe(kind);
  });

  it('keeps problem code, field errors, duplicates and request id', () => {
    const response = new Response(null, { status: 409, headers: { 'X-Request-Id': 'hdr-1' } });
    const error = normalizeApiError(
      {
        type: 't',
        title: 'x',
        status: 409,
        code: 'DUPLICATE_PATIENT',
        requestId: 'req-9',
        errors: [{ field: 'nationalId', code: 'not_unique' }],
        duplicates: [],
      },
      response,
    );
    expect(error.kind).toBe('conflict');
    expect(error.code).toBe('DUPLICATE_PATIENT');
    expect(error.fieldErrors).toEqual([{ field: 'nationalId', code: 'not_unique' }]);
    expect(error.requestId).toBe('req-9');
    expect(error.outcomeUnknown).toBe(false);
  });

  it('falls back to the response request id for non-problem bodies', () => {
    const error = normalizeApiError(
      '<html>boom</html>',
      new Response(null, { status: 502, headers: { 'X-Request-Id': 'hdr-2' } }),
    );
    expect(error.kind).toBe('unavailable');
    expect(error.code).toBeUndefined();
    expect(error.requestId).toBe('hdr-2');
  });

  it('never exposes server text in the error message', () => {
    const error = normalizeApiError(
      { detail: 'SQL syntax near patient 2950412' },
      new Response(null, { status: 500 }),
    );
    expect(error.message).toBe('API error: server (500)');
  });

  it('classifies retryable kinds (reads only)', () => {
    expect(new ApiError({ kind: 'server' }).retryable).toBe(true);
    expect(new ApiError({ kind: 'network' }).retryable).toBe(true);
    expect(new ApiError({ kind: 'validation' }).retryable).toBe(false);
    expect(new ApiError({ kind: 'conflict' }).retryable).toBe(false);
  });

  it('wraps unknown values', () => {
    expect(toApiError(new Error('x')).kind).toBe('unknown');
    const original = new ApiError({ kind: 'forbidden' });
    expect(toApiError(original)).toBe(original);
  });
});
