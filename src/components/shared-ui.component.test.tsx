import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RouteErrorBoundary } from '@/app/error-boundaries/route-error-boundary';
import { RouterErrorElement } from '@/app/error-boundaries/router-error-element';
import { RequirePermission } from '@/components/layout/require-permission';
import { ErrorState } from '@/components/feedback/error-state';
import { Spinner } from '@/components/feedback/spinner';
import { Ltr } from '@/components/patient/bidi-text';
import { ApiError } from '@/lib/api/api-error';
import { Can } from '@/lib/auth/can';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { renderWithApp, signInAs } from '@/test/render';

function Boom(): never {
  throw new Error('render failure (test)');
}

describe('shared UI building blocks', () => {
  it('ErrorState shows a localized message, the request id and a retry for transient errors', async () => {
    const onRetry = vi.fn();
    const { user } = renderWithApp(
      <ErrorState
        error={new ApiError({ kind: 'unavailable', status: 503, requestId: 'req-123' })}
        onRetry={onRetry}
      />,
    );
    expect(await screen.findByText('الخدمة غير متاحة')).toBeInTheDocument();
    expect(screen.getByText('req-123')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'إعادة المحاولة' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('ErrorState offers no retry for a definite rejection', async () => {
    renderWithApp(
      <ErrorState error={new ApiError({ kind: 'forbidden', status: 403 })} onRetry={vi.fn()} />,
    );
    expect(await screen.findByText('غير مصرح')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('Can and RequirePermission follow the session permissions (presentation only)', async () => {
    await signInAs('nurse1');
    renderWithApp(null, {
      path: '/x',
      routes: [
        {
          path: '/x',
          element: (
            <>
              <Can permission={PERMISSIONS.patientRegister} fallback={<p>no-register</p>}>
                <p>can-register</p>
              </Can>
              <RequirePermission permission={PERMISSIONS.patientRegister} />
            </>
          ),
        },
      ],
    });
    expect(await screen.findByText('no-register')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'غير مصرح' })).toBeInTheDocument();
  });

  it('error boundaries replace a crashed screen with a safe fallback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithApp(
      <RouteErrorBoundary>
        <Boom />
      </RouteErrorBoundary>,
    );
    expect(await screen.findByText('حدث خطأ غير متوقع في الواجهة')).toBeInTheDocument();
    expect(screen.queryByText(/render failure/)).not.toBeInTheDocument();
  });

  it('the router error element shows the same safe fallback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithApp(null, {
      path: '/',
      routes: [{ path: '/', element: <Boom />, errorElement: <RouterErrorElement /> }],
    });
    expect(await screen.findByText('حدث خطأ غير متوقع في الواجهة')).toBeInTheDocument();
  });

  it('identifiers stay left-to-right inside Arabic text', () => {
    renderWithApp(
      <p>
        <Ltr>J-100001</Ltr>
        <Spinner />
      </p>,
    );
    expect(screen.getByText('J-100001')).toHaveAttribute('dir', 'ltr');
  });
});
