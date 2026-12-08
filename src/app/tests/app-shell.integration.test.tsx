import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { authStore } from '@/lib/auth/auth-store';
import { renderWithApp, signInAs } from '@/test/render';
import { routes } from '../router/routes';

/** The real route tree (root loader, auth bootstrap, shell, feature routes) against MSW. */
function renderApp(path: string) {
  return renderWithApp(null, { path, routes });
}

describe('application shell (integration)', () => {
  it('redirects an anonymous user to sign-in and returns to the requested page afterwards', async () => {
    const { user, router } = renderApp('/some/protected/page');
    const username = await screen.findByLabelText(/اسم المستخدم/);
    expect(router.state.location.search).toBe(
      `?returnTo=${encodeURIComponent('/some/protected/page')}`,
    );
    await user.type(username, 'reception1');
    await user.click(screen.getByRole('button', { name: 'دخول' }));
    expect(await screen.findByText('الصفحة غير موجودة')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/some/protected/page');
  });

  it('rejects an unknown simulated user', async () => {
    const { user } = renderApp('/sign-in');
    await user.type(await screen.findByLabelText(/اسم المستخدم/), 'nobody');
    await user.click(screen.getByRole('button', { name: 'دخول' }));
    expect(await screen.findByText('تعذر تسجيل الدخول')).toBeInTheDocument();
    expect(authStore.getState().status).not.toBe('authenticated');
  });

  it('ignores external return targets (no open redirect)', async () => {
    const { user, router } = renderApp('/sign-in?returnTo=//evil.example');
    await user.type(await screen.findByLabelText(/اسم المستخدم/), 'reception1');
    await user.click(screen.getByRole('button', { name: 'دخول' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('shows navigation according to the role (presentation only)', async () => {
    await signInAs('nurse1');
    renderApp('/');
    const nav = await screen.findByRole('navigation');
    expect(nav).not.toHaveTextContent('تسجيل مريض جديد');
  });

  it('signs out, clears cached data and confirms it on the sign-in page', async () => {
    await signInAs('reception1');
    const { user, queryClient } = renderApp('/');
    queryClient.setQueryData(['patients', 'detail', 'pat-0001'], { id: 'pat-0001' });
    await user.click(await screen.findByTestId('sign-out'));
    expect(await screen.findByText('تم تسجيل الخروج ومسح البيانات المؤقتة')).toBeInTheDocument();
    expect(queryClient.getQueryData(['patients', 'detail', 'pat-0001'])).toBeUndefined();
  });

  it('switches to English and left-to-right layout', async () => {
    await signInAs('reception1');
    const { user } = renderApp('/');
    await user.click(await screen.findByTestId('language-switcher'));
    await waitFor(() => expect(document.documentElement).toHaveAttribute('dir', 'ltr'));
    expect(document.documentElement).toHaveAttribute('lang', 'en');
  });

  it('shows a not-found page for unknown routes', async () => {
    await signInAs('reception1');
    renderApp('/no-such-page');
    expect(await screen.findByText('الصفحة غير موجودة')).toBeInTheDocument();
  });
});
