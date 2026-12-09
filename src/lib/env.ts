/**
 * Central, typed access to build-time configuration.
 * Every VITE_ variable is PUBLIC in the bundle: never place secrets here.
 */
function readNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
  mode: import.meta.env.MODE,
  isProduction: import.meta.env.PROD,
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api',
  apiTimeoutMs: readNumber(import.meta.env.VITE_API_TIMEOUT_MS, 15_000),
  idleTimeoutMinutes: readNumber(import.meta.env.VITE_IDLE_TIMEOUT_MINUTES, 15),
  appVersion: __APP_VERSION__,
  /** Offline drafts are deleted after this many hours, sent or not (O-03, provisional). */
  offlineDraftRetentionHours: readNumber(import.meta.env.VITE_OFFLINE_DRAFT_RETENTION_HOURS, 12),
  /**
   * Mock mode can never be active in a production-mode build (CHK 06 / M.6).
   * `import.meta.env.PROD` is statically replaced, so the mock branch is dead code in production.
   */
  mocksEnabled: !import.meta.env.PROD && import.meta.env.VITE_ENABLE_MOCKS === 'true',
} as const;
