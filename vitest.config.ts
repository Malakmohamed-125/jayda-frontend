import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };
const shared = {
  globals: true,
  environment: 'jsdom' as const,
  setupFiles: ['./src/test/setup.ts'],
  env: { VITE_API_TIMEOUT_MS: '1500', TZ: 'UTC' },
  restoreMocks: true,
};

/** Test categories by file suffix (D-15, CHK I). */
export default defineConfig({
  plugins: [react()],
  resolve: { alias },
  define: { __APP_VERSION__: JSON.stringify('test') },
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'json-summary', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/generated/**',
        'src/mocks/**',
        'src/test/**',
        'src/**/*.test.{ts,tsx}',
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/lib/i18n/types.ts',
        'src/components/ui/**',
      ],
      thresholds: { statements: 80, lines: 80, functions: 80, branches: 75 },
    },
    projects: [
      {
        extends: true,
        test: { ...shared, name: 'unit', include: ['src/**/*.unit.test.{ts,tsx}'] },
      },
      {
        extends: true,
        test: { ...shared, name: 'component', include: ['src/**/*.component.test.{ts,tsx}'] },
      },
      {
        extends: true,
        test: {
          ...shared,
          name: 'integration',
          include: ['src/**/*.integration.test.{ts,tsx}'],
          testTimeout: 15_000,
        },
      },
      {
        extends: true,
        test: { ...shared, name: 'contract', include: ['src/**/*.contract.test.{ts,tsx}'] },
      },
    ],
  },
});
