import AxeBuilder from '@axe-core/playwright';
import { expect, signIn, test } from './fixtures';

test.describe('Application shell @tablet', () => {
  test('signs in with a simulated user, shows the shell and signs out', async ({ page }) => {
    await signIn(page, 'reception1');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByTestId('mock-mode-banner')).toBeVisible();
    await page.getByTestId('sign-out').click();
    await expect(page.getByText('تم تسجيل الخروج ومسح البيانات المؤقتة')).toBeVisible();
  });

  test('one demo account opens every module; consent forms open from the clinical overview', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    await page.waitForFunction(() => window.__jaydaMock !== undefined);
    await page.evaluate(() => window.__jaydaMock?.reset('demo'));
    await page.reload();
    await page.getByTestId('sign-in-demo').click();
    const nav = page.getByRole('navigation', { name: 'القائمة الرئيسية' });
    for (const module of [
      'الوحدة 1 · الاستقبال والإدارة',
      'الوحدة 2 · الرعاية الطبية',
      'المستندات',
    ]) {
      await expect(nav.getByRole('region', { name: module })).toBeVisible();
    }
    for (const removed of ['العلامات الحيوية', 'التوليد', 'نماذج الإقرار والموافقة']) {
      await expect(nav.getByRole('link', { name: removed, exact: true })).toHaveCount(0);
    }
    await nav.getByRole('link', { name: 'نظرة طبية عامة', exact: true }).click();
    // The browser demo starts from the prototype's own inpatients (none added).
    await expect(page.getByTestId('ward-table')).toContainText(
      'آلاء عبد الغني عبد الجواد الصوفاني',
    );
    await expect(page.getByTestId('ward-table').getByRole('row')).toHaveCount(8);
    await page.getByTestId('ward-table').getByRole('link').first().click();
    await page.getByRole('tab', { name: 'الإقرارات والنماذج' }).click();
    await expect(page.getByTestId('new-form')).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .exclude('#jayda-mock-toolbar')
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${String(v.nodes.length)}`)).toEqual([]);
  });

  test('the sidebar scrolls on its own; Discharge Administration lists only pending discharges', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    await page.waitForFunction(() => window.__jaydaMock !== undefined);
    await page.evaluate(() => window.__jaydaMock?.reset('demo'));
    await page.reload();
    await page.getByTestId('sign-in-demo').click();
    const nav = page.getByTestId('sidebar-nav');
    await expect(nav).toBeVisible();
    // The menu is taller than the screen: it gets its own scrollbar instead of growing the page.
    const box = await nav.evaluate((el) => ({
      overflow: getComputedStyle(el).overflowY,
      scrollable: el.scrollHeight > el.clientHeight,
    }));
    expect(box).toEqual({ overflow: 'auto', scrollable: true });
    const link = nav.getByRole('link', { name: 'إدارة الخروج', exact: true });
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(page).toHaveURL(/\/admissions\/discharge$/);
    await expect(page.getByRole('heading', { level: 1, name: 'إدارة الخروج' })).toBeVisible();
    const table = page.getByTestId('discharge-table');
    // The prototype has two clinically cleared stays (29198, 29210); the others are not listed.
    await expect(table.getByRole('row')).toHaveCount(3);
    await expect(table).toContainText('29198');
    await expect(table).toContainText('29210');
    await expect(table).not.toContainText('29220');
    await table.getByTestId('process-discharge').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByLabel(/^نوع الخروج/)).toBeVisible();
  });

  test('switches to English (LTR)', async ({ page }) => {
    await signIn(page, 'reception1');
    await page.getByTestId('language-switcher').click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });

  test('home page has no detectable accessibility violations (axe)', async ({ page }) => {
    await signIn(page, 'reception1');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .exclude('#jayda-mock-toolbar')
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${String(v.nodes.length)}`)).toEqual([]);
  });

  test('Today page: reception sees the front desk and searches before registering', async ({
    page,
  }) => {
    await signIn(page, 'reception1');
    await expect(page.getByTestId('today-front-desk')).toBeVisible();
    await page.getByLabel('ابحث عن مريض', { exact: true }).fill('J-100001');
    await page.getByRole('button', { name: 'بحث', exact: true }).click();
    await expect(page).toHaveURL(/\/patients\?q=J-100001/);
    await expect(page.getByTestId('patient-results').getByRole('link').first()).toBeVisible();
  });

  test('Today page: the admission desk sees beds, not the front desk', async ({ page }) => {
    await signIn(page, 'admission1');
    await expect(page.getByTestId('today-inpatients')).toBeVisible();
    await expect(page.getByTestId('today-front-desk')).toHaveCount(0);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .exclude('#jayda-mock-toolbar')
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${String(v.nodes.length)}`)).toEqual([]);
  });
});
