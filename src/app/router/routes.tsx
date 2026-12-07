import type { RouteObject } from 'react-router';
import { authActions } from '@/lib/auth/auth-store';
import { SignInPage } from '@/features/authentication/pages/sign-in-page';
import { RouterErrorElement } from '../error-boundaries/router-error-element';
import { AppShell } from '../layouts/app-shell';
import { RootLayout } from '../layouts/root-layout';
import { HomePage } from '../pages/home-page';
import { NotFoundPage } from '../pages/not-found-page';
import { featureRoutes } from './feature-routes';

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <RouterErrorElement />,
    loader: async () => {
      await authActions.bootstrap();
      return null;
    },
    HydrateFallback: () => null,
    children: [
      { path: '/sign-in', element: <SignInPage /> },
      {
        element: <AppShell />,
        children: [
          { index: true, element: <HomePage /> },
          ...featureRoutes,
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
