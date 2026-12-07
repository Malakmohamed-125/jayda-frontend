import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { monitoring } from '@/lib/monitoring/monitoring';
import { RenderErrorFallback } from './render-error-fallback';

/** Router-level errorElement (loader/render errors outside the shell). */
export function RouterErrorElement() {
  const error = useRouteError();
  useEffect(() => {
    monitoring.captureRenderError('router', error);
  }, [error]);
  return <RenderErrorFallback />;
}
