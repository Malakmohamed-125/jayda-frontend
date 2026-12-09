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
