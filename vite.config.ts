import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { rmSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

/**
 * The MSW worker lives in public/ for development. It must never ship in a production build
 * (CHK 06: exclude mock startup from production). This plugin removes it after a production build;
 * scripts/verify-prod-bundle.mjs double-checks in CI.
 */
function excludeMockWorkerFromProduction(mode: string): Plugin {
  return {
    name: 'jayda:exclude-mock-worker',
    apply: 'build',
    closeBundle() {
      if (mode === 'production') {
        rmSync(fileURLToPath(new URL('./dist/mockServiceWorker.js', import.meta.url)), {
          force: true,
        });
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    excludeMockWorkerFromProduction(mode),
    /**
     * Approved offline capture (CC-91, O-06): the service worker caches the APPLICATION SHELL
     * only, so an open ward/OR screen survives a Wi-Fi drop. It never caches API responses
     * (patient data) and never answers /api requests. It is not registered in development,
     * where the MSW worker owns the scope. No install manifest: installing is not in scope.
     */
    VitePWA({
      injectRegister: false,
      registerType: 'prompt',
      manifest: false,
      devOptions: { enabled: false },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        globIgnores: ['**/mockServiceWorker.js'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
        clientsClaim: false,
        skipWaiting: false,
      },
    }),
  ],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    sourcemap: false,
    target: 'es2022',
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: application releases do not invalidate library caches.
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
            },
            { name: 'vendor-forms', test: /node_modules[\\/](zod|react-hook-form|@hookform)[\\/]/ },
            { name: 'vendor', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
}));
