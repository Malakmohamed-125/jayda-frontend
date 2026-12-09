import AxeBuilder from '@axe-core/playwright';
import { expect, signIn, test } from '../fixtures';

const axe = (page: import('@playwright/test').Page) =>
  new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .exclude('#jayda-mock-toolbar')
    .analyze();

test.describe('Patient records @tablet', () => {
  test('finds a patient by file number, opens the profile and keeps the search on back', async ({
    page,
  }) => {
    await signIn(page, 'reception1', '/patients');
    await expect(page.getByTestId('patient-results')).toBeVisible();
    await page.getByLabel('بحث عن مريض', { exact: true }).fill('J-100001');
    await expect(page).toHaveURL(/q=J-100001/);
    await expect(page.getByTestId('patient-results').getByRole('row')).toHaveCount(2);
    await page.getByTestId('patient-results').getByRole('link').first().click();
    await expect(page.getByTestId('patient-identity-banner')).toContainText('J-100001');
    await page.goBack();
    await expect(page.getByLabel('بحث عن مريض', { exact: true })).toHaveValue('J-100001');
  });

  test('edits details and shows them on the profile', async ({ page }) => {
    await signIn(page, 'reception1', '/patients/pat-0001');
    await page.getByRole('link', { name: 'تعديل البيانات' }).click();
    await page.getByLabel('الوظيفة').fill('معلمة');
    await page.getByRole('button', { name: 'حفظ التعديلات' }).click();
    await expect(page).toHaveURL(/\/patients\/pat-0001$/);
    await expect(page.getByText('معلمة')).toBeVisible();
  });

  test('adds a related person', async ({ page }) => {
    await signIn(page, 'reception1', '/patients/pat-0001?tab=related');
    await page.getByRole('button', { name: 'إضافة قريب / ضامن' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/صلة القرابة/).selectOption('guardian');
    await dialog.getByLabel(/^الاسم/).fill('سامية فؤاد كامل');
    await dialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('cell', { name: 'سامية فؤاد كامل', exact: true })).toBeVisible();
  });

  test('search and profile have no detectable accessibility violations (axe)', async ({ page }) => {
    await signIn(page, 'reception1', '/patients');
    await expect(page.getByTestId('patient-results')).toBeVisible();
    expect((await axe(page)).violations.map((v) => `${v.id}: ${String(v.nodes.length)}`)).toEqual(
      [],
    );
    await page.goto('/patients/pat-0001');
    await expect(page.getByTestId('patient-identity-banner')).toBeVisible();
    expect((await axe(page)).violations.map((v) => `${v.id}: ${String(v.nodes.length)}`)).toEqual(
      [],
    );
  });
});
