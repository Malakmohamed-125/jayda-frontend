import { setupWorker } from 'msw/browser';
import { enableMockPersistence } from './db';
import { handlers } from './handlers';
import { mountMockToolbar } from './dev-toolbar';
import { exposeMockControls } from './controls';

/**
 * Development/demo mock REST API. Loaded only via the guarded dynamic import in main.tsx;
 * never part of a production build.
 */
export async function startMockWorker(): Promise<void> {
  enableMockPersistence();
  exposeMockControls();
  const worker = setupWorker(...handlers);
  await worker.start({
    quiet: true,
    onUnhandledFrame({ frame, defaults }) {
      // API calls must never silently fall through to a real backend in mock mode.
      const data = frame.data as { request?: Request } | undefined;
      if (data?.request && new URL(data.request.url).pathname.startsWith('/api/')) defaults.error();
    },
  });
  mountMockToolbar();
}
