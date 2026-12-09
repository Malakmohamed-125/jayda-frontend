import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { env } from '@/lib/env';
import '@/lib/i18n/types';
import { monitoring } from '@/lib/monitoring/monitoring';
import '@/styles/index.css';

monitoring.setAppVersion(env.appVersion);
window.addEventListener('error', (event) => monitoring.captureUnhandled(event.error));
window.addEventListener('unhandledrejection', (event) => monitoring.captureUnhandled(event.reason));

async function enableMocking(): Promise<void> {
  // Statically false in production builds: the dynamic import below is dropped (CHK 06, M.6).
  if (!import.meta.env.PROD && env.mocksEnabled) {
    const { startMockWorker } = await import('@/mocks/browser');
    await startMockWorker();
  }
}

async function registerAppShellWorker(): Promise<void> {
  // Production only: in development the MSW worker owns the service-worker scope.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    const { registerSW } = await import('virtual:pwa-register');
    // A new release waits until every tab is closed; it never reloads a screen mid-entry.
    registerSW({ immediate: true });
  }
}

void registerAppShellWorker();

void enableMocking().then(() => {
  const container = document.getElementById('root');
  if (!container) throw new Error('Root element missing');
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
