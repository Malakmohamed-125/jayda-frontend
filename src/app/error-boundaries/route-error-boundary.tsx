import { Component, type ReactNode } from 'react';
import { monitoring } from '@/lib/monitoring/monitoring';
import { RenderErrorFallback } from './render-error-fallback';

/** Catches rendering errors only. API failures are handled by queries/mutations (ARCH 22). */
export class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    monitoring.captureRenderError('route', error);
  }

  override render(): ReactNode {
    return this.state.failed ? <RenderErrorFallback /> : this.props.children;
  }
}
