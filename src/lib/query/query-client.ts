import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { toApiError } from '@/lib/api/api-error';

const MAX_READ_RETRIES = 2;

/**
 * Shared QueryClient policy (ARCH 8, CHK 07):
 * - bounded retries for reads, only for transient failures (never 4xx);
 * - NO automatic retries for writes (critical-write safety);
 * - no persistence of patient data; cache is cleared on sign-out / identity change.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache(),
    mutationCache: new MutationCache(),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) =>
          failureCount < MAX_READ_RETRIES && toApiError(error).retryable,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      },
      mutations: { retry: 0 },
    },
  });
}

/** Workflow-specific freshness (documented in docs/architecture/query-keys-and-cache.md). */
export const staleTimes = {
  referenceData: 10 * 60_000, // specialties, clinics, doctors
  patientRecord: 30_000,
  search: 15_000,
  slots: 0, // always revalidate: availability changes constantly
  queue: 0,
} as const;

export const pollIntervals = {
  queue: 15_000, // ARCH 18: REST polling for queues (PROVISIONAL interval)
  doctorDay: 30_000,
} as const;
