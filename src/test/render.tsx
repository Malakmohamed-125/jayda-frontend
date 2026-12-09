import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { authActions } from '@/lib/auth/auth-store';
import { i18n } from '@/lib/i18n/i18n';
import { createQueryClient } from '@/lib/query/query-client';
import { db } from '@/mocks/db';

export type MockUsername =
  | 'demo'
  | 'reception1'
  | 'doctor1'
  | 'nurse1'
  | 'manager1'
  | 'admin1'
  | 'anesthetist1'
  | 'lab1'
  | 'admission1'
  | 'billing1';

export function createTestQueryClient(): QueryClient {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { ...client.getDefaultOptions().queries, retry: false, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  });
  return client;
}

/** Sign in a synthetic mock user through the real auth flow (simulated session API). */
export async function signInAs(username: MockUsername) {
  await authActions.signIn(username);
  return db;
}

interface RenderOptions {
  path?: string;
  routes?: RouteObject[];
  queryClient?: QueryClient;
}

/** Render a page or component inside providers and a memory router. */
export function renderWithApp(
  ui: ReactElement | null,
  { path = '/', routes, queryClient = createTestQueryClient() }: RenderOptions = {},
): RenderResult & {
  user: ReturnType<typeof userEvent.setup>;
  queryClient: QueryClient;
  router: ReturnType<typeof createMemoryRouter>;
} {
  authActions.configure({ onIdentityChange: () => queryClient.clear() });
  const router = createMemoryRouter(routes ?? [{ path: '*', element: ui }], {
    initialEntries: [path],
  });
  const user = userEvent.setup();
  const result = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { ...result, user, queryClient, router };
}
