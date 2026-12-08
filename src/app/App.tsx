import { useState } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { authActions } from '@/lib/auth/auth-store';
import { createQueryClient } from '@/lib/query/query-client';
import { AppProviders } from './providers/app-providers';
import { routes } from './router/routes';

export function App() {
  const [queryClient] = useState(() => {
    const client = createQueryClient();
    authActions.configure({ onIdentityChange: () => client.clear() });
    return client;
  });
  const [router] = useState(() => createBrowserRouter(routes));
  return (
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
