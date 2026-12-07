import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { createQueryClient } from './query-client';

describe('query client policy', () => {
  const client = createQueryClient();
  const retry = client.getDefaultOptions().queries?.retry as (
    count: number,
    error: unknown,
  ) => boolean;

  it('retries transient read failures a bounded number of times', () => {
    expect(retry(0, new ApiError({ kind: 'server' }))).toBe(true);
    expect(retry(1, new ApiError({ kind: 'network' }))).toBe(true);
    expect(retry(2, new ApiError({ kind: 'network' }))).toBe(false);
  });

  it('never retries client errors', () => {
    expect(retry(0, new ApiError({ kind: 'forbidden' }))).toBe(false);
    expect(retry(0, new ApiError({ kind: 'not_found' }))).toBe(false);
  });

  it('never retries writes automatically', () => {
    expect(client.getDefaultOptions().mutations?.retry).toBe(0);
  });
});
