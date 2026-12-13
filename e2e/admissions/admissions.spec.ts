import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, signIn, test } from '../fixtures';

/**
 * Module 1 admissions joined to Module 2 in the real app with MSW (Scenario B and D pieces):
 * admit into a bed, print the packet, move bed, housekeeping, couples and the event outbox.
 * Synthetic data only; rules are provisional (J-xx).
 */
const MONDAY_9AM_CAIRO = new Date('2026-12-07T07:00:00Z');

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .exclude('#jayda-mock-toolbar')
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${String(v.nodes.length)}`)).toEqual([]);
}

function navLink(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: 'القائمة الرئيسية' })
    .getByRole('link', { name, exact: true });
}

test.describe('Admissions and beds @tablet', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(MONDAY_9AM_CAIRO);
  });

  test('admit into a bed, print the packet, move bed and clean the old one', async ({ page }) => {
    await signIn(page, 'admission1');
    await navLink(page, 'الدخول والتحويل').click();
    await expect(page.getByTestId('admissions-table')).toContainText('غرفة 201');
    await expectNoAxeViolations(page);

    await page.getByRole('link', { name: 'دخول جديد' }).click();
    const form = page.getByTestId('admission-form');
    await form.getByRole('combobox', { name: 'المريض' }).fill('J-100008');
    await page.getByRole('option', { name: /J-100008/ }).click();
    await form.getByLabel(/^الطبيب المعالج/).selectOption('doc-1');
    await form.getByLabel(/^سبب الدخول/).fill('ملاحظة بعد حادث بسيط');
    await form.getByTestId('bed-picker').getByText('عنبر 401 · 401-A').click();
    await expectNoAxeViolations(page);
    await form.getByTestId('submit-admission').click();

    await expect(page.getByTestId('admission-status')).toHaveText('مقيم');
    await expect(page.getByTestId('bed-history')).toContainText('401-A');
    await expectNoAxeViolations(page);

    await page.getByTestId('print-packet').click();
    const packet = page.getByTestId('packet-print');
    await expect(packet).toContainText('إذن دخول رقم');
    await expect(packet).toContainText('-W');
    await page.getByRole('button', { name: 'إغلاق' }).first().click();

    await page.getByTestId('open-transfer').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('عنبر 401 · 401-B').click();
    await dialog.getByLabel(/^سبب النقل/).fill('قرب محطة التمريض');
    await dialog.getByTestId('transfer-requested-by').fill('د/ هبة النجار');
    await dialog.getByTestId('confirm-transfer').click();
    await expect(page.getByTestId('bed-history').getByRole('row')).toHaveCount(3);
    await expect(page.getByTestId('requested-by')).toContainText('د/ هبة النجار');

    await navLink(page, 'الغرف ولوحة الأسرّة').click();
    const oldBed = page.getByTestId('bed-401-A');
    await expect(oldBed).toContainText('تنظيف');
    await expect(page.getByTestId('bed-401-B')).toContainText('مشغول');
    await expectNoAxeViolations(page);
    await oldBed.getByTestId('bed-401-A-vacant').click();
    await page.getByRole('dialog').getByTestId('confirm-bed-status').click();
    await expect(oldBed).toContainText('شاغر');
  });

  test('administrator sees the simulated events between modules', async ({ page }) => {
    await signIn(page, 'admin1');
    await navLink(page, 'أحداث التكامل').click();
    const table = page.getByTestId('events-table');
    await expect(table).toContainText('PatientAdmitted');
    await expect(table).toContainText('الرعاية الإكلينيكية');
    await expectNoAxeViolations(page);
  });

  test('reception links a couple from the patient profile', async ({ page }) => {
    await signIn(page, 'reception1');
    await navLink(page, 'فهرس المرضى').click();
    await page.getByLabel('بحث عن مريض', { exact: true }).fill('J-100002');
    await page
      .getByRole('link', { name: /سارة محمد حسين/ })
      .first()
      .click();
    await page.getByRole('tab', { name: 'الزوجان' }).click();
    await expectNoAxeViolations(page);
    await page.getByTestId('add-couple').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'الطرف الآخر' }).fill('J-100004');
    await page.getByRole('option', { name: /J-100004/ }).click();
    await dialog.getByTestId('confirm-couple').click();
    await expect(page.getByTestId('couples-table')).toContainText('نشط');
    await expectNoAxeViolations(page);
  });
});
