import { Outlet } from 'react-router';
import { Toaster } from 'sonner';
import { MockModeBanner } from '@/components/layout/mock-mode-banner';
import { env } from '@/lib/env';

export function RootLayout() {
  return (
    <>
      {env.mocksEnabled ? <MockModeBanner /> : null}
      <Outlet />
      <Toaster position="top-center" richColors closeButton />
    </>
  );
}
