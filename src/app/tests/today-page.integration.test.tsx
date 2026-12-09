import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithApp, signInAs } from '@/test/render';
import { routes } from '../router/routes';

/** Today page (UX-01) and work-area navigation (UX-04) against the stateful mock API. */
async function renderTodayAs(username: Parameters<typeof signInAs>[0]) {
  await signInAs(username);
  return renderWithApp(null, { path: '/', routes });
}

describe('Today page', () => {
  it('reception starts from patient search and sees today’s front desk counts', async () => {
    const { user, router } = await renderTodayAs('reception1');
    const frontDesk = await screen.findByTestId('today-front-desk');
    // Counts come from the mock appointment day, so the "not arrived yet" tile links to the
    // filtered appointments list.
    const expected = await within(frontDesk).findByRole('link', { name: /لم يحضر بعد/ });
    expect(expected).toHaveAttribute('href', '/outpatient/appointments?status=booked');
    expect(screen.queryByTestId('today-doctor')).not.toBeInTheDocument();
    expect(screen.queryByTestId('today-billing')).not.toBeInTheDocument();

    const door = screen.getByTestId('today-front-door');
    expect(within(door).getByRole('link', { name: 'تسجيل مريض جديد' })).toHaveAttribute(
      'href',
      '/patients/new',
    );
    await user.type(within(door).getByLabelText('ابحث عن مريض'), 'MRN 1');
    await user.click(within(door).getByRole('button', { name: 'بحث' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'));
    expect(router.state.location.search).toBe('?q=MRN%201');
  });

  it('a doctor sees their own day and clinical work, not the front desk', async () => {
    await renderTodayAs('doctor1');
    expect(await screen.findByTestId('today-doctor')).toBeInTheDocument();
    expect(await screen.findByTestId('today-clinical')).toBeInTheDocument();
    expect(screen.queryByTestId('today-front-desk')).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('today-front-door')).queryByRole('link', {
        name: 'تسجيل مريض جديد',
      }),
    ).not.toBeInTheDocument();
  });

  it('billing sees admissions waiting for financial clearance', async () => {
    await renderTodayAs('billing1');
    const card = await screen.findByTestId('today-billing');
    expect(await within(card).findByRole('link', { name: /بانتظار المخالصة/ })).toHaveAttribute(
      'href',
      '/admissions',
    );
  });

  it('the admission desk sees bed counts and can start a new admission', async () => {
    await renderTodayAs('admission1');
    const card = await screen.findByTestId('today-inpatients');
    expect(await within(card).findByRole('link', { name: /أسرّة متاحة/ })).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'دخول جديد' })).toHaveAttribute(
      'href',
      '/admissions/new',
    );
  });
});

describe('work-area navigation', () => {
  it('groups pages in journey order and hides groups the user cannot use', async () => {
    await renderTodayAs('reception1');
    const nav = await screen.findByRole('navigation', { name: 'القائمة الرئيسية' });
    const text = nav.textContent;
    const order = ['اليوم', 'المرضى', 'مكتب الاستقبال والعيادات'].map((label) =>
      text.indexOf(label),
    );
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Registration is reached by searching first, not from the menu.
    expect(within(nav).queryByRole('link', { name: 'تسجيل مريض جديد' })).not.toBeInTheDocument();
    expect(nav).not.toHaveTextContent('الإدارة');
  });
});
