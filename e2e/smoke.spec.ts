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
});
