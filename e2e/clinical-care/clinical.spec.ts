import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, failNext, signIn, test } from '../fixtures';

/**
 * Clinical Care (provisional) in the real app with MSW: ward round, medication safety,
 * consent signing on a real canvas, and the operating-room board. Synthetic data only.
 */
const MONDAY_9AM_CAIRO = new Date('2026-12-07T07:00:00Z');

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .exclude('#jayda-mock-toolbar')
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${String(v.nodes.length)}`)).toEqual([]);
}

async function openFirstStay(page: Page) {
  // Not in the sidebar since 9 Dec: the ward list opens from the overview page.
  await page.getByRole('main').getByRole('link', { name: 'الأقسام الداخلية' }).click();
  // The seeded stay in room 201 has the Penicillin allergy, notes and medication orders.
  await page
    .getByTestId('ward-table')
    .getByRole('row', { name: /غرفة 201/ })
    .getByRole('link')
    .click();
  await expect(page.getByTestId('clinical-patient-banner')).toBeVisible();
}

test.describe('Clinical care @tablet', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(MONDAY_9AM_CAIRO);
  });

  test('ward round: allergy banner, vital signs with a high flag', async ({ page }) => {
    await signIn(page, 'nurse1');
    await openFirstStay(page);
    await expect(page.getByTestId('allergy-banner')).toContainText('Penicillin');
    await expectNoAxeViolations(page);
    await page.getByRole('tab', { name: 'العلامات الحيوية' }).click();
    const form = page.getByTestId('vitals-form');
    await form.getByRole('textbox', { name: /النبض/ }).fill('130');
    await expect(form.getByTestId('vital-flag')).toContainText('مرتفع');
    await form.getByRole('button', { name: 'حفظ القياس' }).click();
    await expect(page.getByTestId('vitals-table')).toContainText('130');
    await expect(page.getByTestId('vitals-trend')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('offline: a reading is kept on the tablet, marked unsent, and sent when Wi-Fi returns', async ({
    page,
    context,
  }) => {
    await signIn(page, 'nurse1');
    await openFirstStay(page);
    await page.getByRole('tab', { name: 'العلامات الحيوية' }).click();
    const form = page.getByTestId('vitals-form');
    await context.setOffline(true);
    await expect(form.getByTestId('offline-capture-notice')).toBeVisible();
    await form.getByRole('textbox', { name: /النبض/ }).fill('93');
    await form.getByRole('button', { name: 'حفظ القياس' }).click();
    await expect(form.getByTestId('offline-kept')).toContainText('لم تُرسل بعد');
    await expect(page.getByTestId('offline-indicator')).toContainText('غير مرسلة: 1');
    await expect(page.getByRole('cell', { name: '93', exact: true })).toHaveCount(0);
    await expectNoAxeViolations(page);

    await context.setOffline(false);
    await expect(page.getByTestId('offline-indicator')).toBeHidden();
    await expect(page.getByTestId('vitals-table')).toContainText('93');
  });

  test('lost response: the reading can be kept on the tablet and is not duplicated', async ({
    page,
  }) => {
    await signIn(page, 'nurse1');
    await openFirstStay(page);
    await page.getByRole('tab', { name: 'العلامات الحيوية' }).click();
    const form = page.getByTestId('vitals-form');
    await failNext(page, { kind: 'network_after_commit', method: 'POST', path: '/vitals' });
    await form.getByRole('textbox', { name: /النبض/ }).fill('94');
    await form.getByRole('button', { name: 'حفظ القياس' }).click();
    await form.getByTestId('keep-on-device').click();
    await expect(form.getByTestId('offline-kept')).toBeVisible();
    // Online, so the kept reading is replayed with its original key and the indicator clears.
    await expect(page.getByTestId('offline-indicator')).toBeHidden();
    await expect(
      page.getByTestId('vitals-table').getByRole('cell', { name: '94', exact: true }),
    ).toHaveCount(1);
  });

  test('medication order needs a documented reason when it matches an allergy', async ({
    page,
  }) => {
    await signIn(page, 'doctor1');
    await openFirstStay(page);
    await page.getByRole('tab', { name: 'الأدوية' }).click();
    const form = page.getByTestId('medication-order-form');
    await form.getByLabel(/^الدواء/).selectOption('AMOXCLAV-1G');
    await form.getByLabel(/^الجرعة/).fill('1');
    await form.getByLabel(/^التكرار/).selectOption('Q8H');
    await form.getByRole('button', { name: 'حفظ الوصفة' }).click();
    await expect(form.getByTestId('allergy-warning')).toContainText('Penicillin');
    await form.getByLabel(/^سبب التجاوز/).fill('لا يوجد بديل، تمت مناقشة الاستشاري');
    await form.getByRole('button', { name: 'حفظ رغم تنبيه الحساسية' }).click();
    await expect(page.getByText('تم تجاوز تنبيه الحساسية')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('pre-operative checklist is signed on the canvas and locked', async ({ page }) => {
    await signIn(page, 'nurse1');
    // Not in the sidebar since 9 Dec: opened from the overview page.
    await page.getByRole('main').getByRole('link', { name: 'العمليات الجراحية' }).click();
    await page.getByTestId('or-room-1').getByTestId('case-card').first().click();
    await expectNoAxeViolations(page);
    await page.getByRole('tab', { name: 'الإقرارات والتخدير' }).click();
    await page.getByTestId('new-form').getByRole('combobox').selectOption('preop_checklist');
    await page.getByRole('button', { name: 'بدء النموذج' }).click();
    const editor = page.getByTestId('form-editor');
    for (const name of [
      'identityConfirmed',
      'jewelleryDenturesRemoved',
      'fastingConfirmed',
      'consentSigned',
    ]) {
      await editor.getByTestId(`field-${name}`).getByRole('radio').first().check();
    }
    await editor.getByRole('button', { name: 'حفظ المسودة' }).click();
    const panel = page.getByTestId('sign-panel');
    await panel.getByLabel(/^اسم الموقّع/).fill('منى سعيد');
    const pad = panel.getByTestId('signature-pad');
    await pad.scrollIntoViewIfNeeded();
    const box = await pad.boundingBox();
    if (!box) throw new Error('signature pad not visible');
    await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.7, { steps: 8 });
    await page.mouse.move(box.x + box.width * 0.66, box.y + box.height * 0.4, { steps: 8 });
    await page.mouse.up();
    await panel.getByRole('button', { name: 'توقيع' }).click();
    await expect(editor.getByTestId('signature')).toContainText('منى سعيد');
    await expect(editor.getByText('موقّع', { exact: true })).toBeVisible();
    await expect(
      editor.getByTestId('field-identityConfirmed').getByRole('radio').first(),
    ).toBeDisabled();
    await expectNoAxeViolations(page);
  });

  test('results worklist: a doctor acknowledges a critical result', async ({ page }) => {
    await signIn(page, 'doctor1');
    await page.getByRole('main').getByRole('link', { name: 'النتائج', exact: true }).click();
    await page.getByLabel('العرض').selectOption('critical');
    await expectNoAxeViolations(page);
    await page.getByTestId('acknowledge-critical').first().click();
    await expect(page.getByText('لا يوجد شيء هنا الآن')).toBeVisible();
  });

  test('read-only users see clinical records without write actions', async ({ page }) => {
    await signIn(page, 'admin1');
    await openFirstStay(page);
    await page.getByRole('tab', { name: 'الملاحظات' }).click();
    await expect(page.getByTestId('note-item').first()).toBeVisible();
    await expect(page.getByTestId('new-note-form')).toHaveCount(0);
  });
});
