import AxeBuilder from '@axe-core/playwright';
import { expect, signIn, test } from '../fixtures';

/**
 * Cross-module journey (Patient Access → Outpatient): register → book → check in → queue →
 * doctor consultation → completed. The page clock is pinned to a clinic day (Monday 09:00 Cairo)
 * so the run is deterministic on any weekday. Synthetic data only.
 */
const MONDAY_9AM_CAIRO = new Date('2026-12-07T07:00:00Z');
const NID = '28807150101244'; // synthetic: 1988-07-15, female (even 13th digit), Cairo

test.describe('Patient journey @tablet', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(MONDAY_9AM_CAIRO);
  });

  test('register, book, check in, consult and complete', async ({ page }) => {
    // Reception: register a verified patient.
    await signIn(page, 'reception1', '/patients/new');
    await page.getByLabel(/الاسم بالعربية/).fill('هند مصطفى كامل');
    await page.getByLabel(/الرقم القومي/).fill(NID);
    await page.getByLabel(/رقم الموبايل/).fill('01022223333');
    await page.getByLabel(/الاسم بالإنجليزية/).fill('Hend Mostafa Kamel');
    await page.getByLabel(/البريد الإلكتروني/).fill('hend@example.test');
    await page.getByLabel(/تحققت من هوية المريض/).check();
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).click();
    const mrn = (await page.getByTestId('registered-mrn').textContent()) ?? '';
    expect(mrn).toMatch(/^J-\d{6}$/);

    // Book straight from the confirmation (patient preselected).
    await page.getByRole('link', { name: 'حجز موعد عيادة' }).click();
    await expect(page.getByTestId('selected-patient')).toContainText(mrn);
    await page.getByLabel(/^الطبيب/).selectOption('doc-1');
    await page.getByLabel(/^نوع الموعد/).selectOption('type-new');
    await page.getByTestId('slot-picker').getByRole('button', { name: /متاح/ }).first().click();
    await page.getByRole('button', { name: 'تأكيد الحجز' }).click();
    await expect(page.getByTestId('booking-confirmed')).toContainText(mrn);

    // Check in from the day list.
    await page.getByRole('link', { name: 'عرض مواعيد اليوم' }).click();
    const row = page.getByRole('row').filter({ hasText: mrn });
    await row.getByRole('button', { name: /^تسجيل حضور/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('check-in-identity')).toContainText(mrn);
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'تسجيل الحضور' }).click();
    await expect(row.getByText('حضر')).toBeVisible();

    // Queue shows the patient waiting.
    await page.goto('/outpatient/queue');
    const queueRow = page.getByRole('row').filter({ hasText: mrn });
    await expect(queueRow.getByText('في الانتظار')).toBeVisible();

    // Sign out: cached patient data is cleared.
    await page.getByTestId('sign-out').click();
    await expect(page.getByText('تم تسجيل الخروج ومسح البيانات المؤقتة')).toBeVisible();

    // Doctor: call, start, open consultation is offered, finish.
    await page.locator('input[autocomplete="username"]').fill('doctor1');
    await page.getByRole('button', { name: 'دخول', exact: true }).click();
    await expect(page.getByTestId('sign-out')).toBeVisible();
    // My clinic day was removed (10 Dec): the doctor works from the waiting queue, filtered to
    // their own patients, opened from the overview page.
    await page
      .getByRole('navigation', { name: 'القائمة الرئيسية' })
      .getByRole('link', { name: 'نظرة عامة (اليوم)' })
      .click();
    await page.getByRole('main').getByRole('link', { name: 'افتح مرضاي في الطابور' }).click();
    await expect(page).toHaveURL(/\/outpatient\/queue\?doctorId=doc-1/);
    const mine = page.getByRole('row').filter({ hasText: 'هند مصطفى كامل' });
    await mine.getByRole('button', { name: /^نداء/ }).click();
    await mine.getByRole('button', { name: /^بدء الكشف/ }).click();
    await expect(mine.getByTestId('open-consultation')).toBeVisible();
    await mine.getByRole('button', { name: /^إنهاء الكشف/ }).click();
    await expect(mine.getByTestId('open-consultation')).toBeHidden();
  });

  test('outpatient pages have no detectable accessibility violations (axe)', async ({ page }) => {
    await signIn(page, 'reception1', '/outpatient/appointments');
    await expect(page.getByTestId('appointments-table')).toBeVisible();
    for (const path of [
      '/outpatient/appointments',
      '/outpatient/book?patientId=pat-0001',
      '/outpatient/queue',
    ]) {
      await page.goto(path);
      await page.getByRole('heading', { level: 1 }).first().waitFor();
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .exclude('#jayda-mock-toolbar')
        .analyze();
      expect(results.violations.map((v) => `${path} ${v.id}: ${String(v.nodes.length)}`)).toEqual(
        [],
      );
    }
  });

  test('a clinic that does not accept the patient shows only the reason', async ({ page }) => {
    // pat-0004 is a synthetic adult man: Gynecology and Pediatrics do not accept him (CL-07).
    await signIn(page, 'reception1', '/outpatient/book?patientId=pat-0004');
    await expect(page.getByTestId('selected-patient')).toBeVisible();
    await page.getByLabel(/^التخصص/).selectOption('spec-gyn');
    await expect(page.getByTestId('clinic-not-eligible')).toContainText('الإناث فقط');
    await expect(page.getByLabel(/^الطبيب/)).toBeDisabled();
    await expect(page.getByTestId('slot-picker')).toHaveCount(0);
    await page.getByLabel(/^التخصص/).selectOption('spec-peds');
    await expect(page.getByTestId('clinic-not-eligible')).toContainText('حتى سن 15');
    await page.getByLabel(/^التخصص/).selectOption('spec-andro');
    await expect(page.getByTestId('clinic-not-eligible')).toHaveCount(0);
    await page.getByLabel(/^الطبيب/).selectOption('doc-5');
    await expect(page.getByTestId('slot-picker')).toBeVisible();
  });

  test('two receptionists cannot book the same slot', async ({ page }) => {
    await signIn(page, 'reception1', '/outpatient/book?patientId=pat-0001');
    await page.getByLabel(/^الطبيب/).selectOption('doc-1');
    await page.getByLabel(/^نوع الموعد/).selectOption('type-new');
    const slot = page.getByTestId('slot-picker').getByRole('button', { name: /متاح/ }).first();
    const label = (await slot.getAttribute('aria-label')) ?? '';
    await slot.click();
    // Simulate the other receptionist by booking the same slot through the shared mock state.
    const slotId = (await slot.getAttribute('data-slot-id')) ?? '';
    await page.evaluate(async (id) => {
      await fetch('/api/v1/outpatient/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          patientId: 'pat-0003',
          slotId: id,
          typeId: 'type-new',
          source: 'phone',
        }),
      });
    }, slotId);
    await page.getByRole('button', { name: 'تأكيد الحجز' }).click();
    await expect(page.getByText(/تم حجز هذا الموعد للتو/)).toBeVisible();
    await expect(page.getByTestId('slot-picker').getByRole('button', { name: label })).toHaveCount(
      0,
    );
  });
});
