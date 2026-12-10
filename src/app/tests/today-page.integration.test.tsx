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
    const card = await screen.findByTestId('today-doctor');
    // My clinic day was removed (10 Dec): the doctor's card opens the waiting queue, filtered.
    expect(within(card).getByRole('link', { name: 'افتح مرضاي في الطابور' })).toHaveAttribute(
      'href',
      '/outpatient/queue?doctorId=doc-1',
    );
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

describe('sidebar by module (agreed 9 Dec)', () => {
  it('shows Module 1 then Module 2 then Documents, and hides what the user cannot use', async () => {
    await renderTodayAs('reception1');
    const nav = await screen.findByRole('navigation', { name: 'القائمة الرئيسية' });
    expect(
      within(nav).getByRole('region', { name: 'الوحدة 1 · الاستقبال والإدارة' }),
    ).toBeVisible();
    // Reception has no clinical access: Module 2 is hidden, not shown empty.
    expect(within(nav).queryByRole('region', { name: 'الوحدة 2 · الرعاية الطبية' })).toBeNull();
    expect(within(nav).getByRole('link', { name: 'تسجيل مريض' })).toHaveAttribute(
      'href',
      '/patients/new',
    );
    expect(nav).not.toHaveTextContent('أحداث التكامل');
  });

  it('the all-access demo account sees every module in journey order', async () => {
    await renderTodayAs('demo');
    const nav = await screen.findByRole('navigation', { name: 'القائمة الرئيسية' });
    const text = nav.textContent;
    const order = [
      'الوحدة 1 · الاستقبال والإدارة',
      'الوحدة 2 · الرعاية الطبية',
      'المستندات',
      'أحداث التكامل',
    ].map((label) => text.indexOf(label));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const name of [
      'نظرة طبية عامة',
      'النتائج',
      'العمليات الجراحية',
      'الخروج الطبي',
      'ملف الدخول (للطباعة)',
    ]) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    // Opened from the clinical overview (choose the patient, then the tab) since 9 Dec.
    for (const name of [
      'المرافقون والأزواج',
      'الزيارات والحلقات العلاجية',
      'قائمتي اليوم (العيادة)',
      'الملف الطبي للمريض',
      'التاريخ المرضي',
      'ملاحظات الطبيب والتمريض',
      'العلامات الحيوية',
      'إعطاء الأدوية',
      'طلبات الفحوصات',
      'التوليد',
      'نماذج الإقرار والموافقة',
    ]) {
      expect(within(nav).queryByRole('link', { name })).toBeNull();
    }
  });

  it('obstetrics and consent forms open from the clinical overview: patient, then tab', async () => {
    const { user, router } = await renderTodayAs('demo');
    const nav = await screen.findByRole('navigation', { name: 'القائمة الرئيسية' });
    await user.click(within(nav).getByRole('link', { name: 'نظرة طبية عامة' }));
    await waitFor(() =>
      expect(within(nav).getByRole('link', { name: 'نظرة طبية عامة' })).toHaveAttribute(
        'aria-current',
        'page',
      ),
    );
    const table = await screen.findByTestId('ward-table');
    await user.click(within(table).getAllByRole('link')[0]!);
    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(/^\/clinical\/encounters\//),
    );
    await user.click(await screen.findByRole('tab', { name: 'الإقرارات والنماذج' }));
    expect(await screen.findByTestId('new-form')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'الخروج' })).toBeInTheDocument();
  });
});
