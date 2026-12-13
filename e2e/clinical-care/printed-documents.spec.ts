import { readFileSync } from 'node:fs';
import { expect, test } from '../fixtures';

/**
 * Printed documents and archived PDFs in the real browser (10 Dec), on the browser demo's
 * prototype data. Synthetic data only.
 */
test.describe('Printed documents @desktop', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/sign-in');
    await page.waitForFunction(() => window.__jaydaMock !== undefined);
    await page.evaluate(() => window.__jaydaMock?.reset('demo'));
    await page.reload();
    await page.getByTestId('sign-in-demo').click();
    await expect(page.getByTestId('sign-out')).toBeVisible();
  });

  test('opens every form of a stay, prints it in the paper layout and downloads the archived PDF', async ({
    page,
  }) => {
    await page.goto('/clinical/ward');
    await page.getByTestId('ward-table').getByRole('link').first().click();
    await page.getByRole('tab', { name: 'الإقرارات والنماذج' }).click();
    const items = page.getByTestId('form-list').getByRole('button');
    await expect(items).not.toHaveCount(0);
    const count = await items.count();
    for (let i = 0; i < count; i += 1) {
      await items.nth(i).click();
      await expect(page.getByTestId('form-editor')).toBeVisible();
      await page.getByTestId('open-form-print').click();
      const sheet = page.getByTestId('form-print');
      await expect(sheet).toContainText('مركز جايدا للنساء والتوليد والحقن المجهري');
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
    }
    // The seeded pre-operative checklist is fully signed: its PDF is rendered and archived.
    await items.first().click();
    const download = page.waitForEvent('download');
    await page.getByTestId('download-signed-pdf').click();
    const file = await (await download).path();
    const bytes = readFileSync(file);
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    // Rendered on a canvas (Arabic shaped by the browser), not the text-only fallback.
    expect(bytes.includes(Buffer.from('/DCTDecode'))).toBe(true);
    await expect(page.getByTestId('signed-pdf-sha')).toHaveText(/^[0-9a-f]{64}$/);
    await expect(page.getByTestId('form-audit')).toContainText('أرشفة PDF');
  });

  test('prints only the sheet: the app behind the preview is hidden in print', async ({ page }) => {
    await page.goto('/admissions');
    await page.locator('a[href^="/admissions/adm"]').first().click();
    await page.getByTestId('print-packet').click();
    await expect(page.getByTestId('packet-print')).toContainText('إذن دخول رقم');
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#root')).toBeHidden();
    await expect(page.getByTestId('packet-print')).toBeVisible();
    await expect(page.getByTestId('door-card')).toBeVisible();
    await expect(page.getByTestId('wristband')).toBeVisible();
  });

  test('prints the admission packet on two A4 pages: the permit, then door card and wristband', async ({
    page,
  }) => {
    await page.goto('/admissions');
    await page.locator('a[href^="/admissions/adm"]').first().click();
    await page.getByTestId('print-packet').click();
    await expect(page.getByTestId('packet-print')).toContainText('إذن دخول رقم');
    await page.emulateMedia({ media: 'print' });
    const pdf = await page.pdf({ format: 'A4', printBackground: true });
    const pages = pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? [];
    expect(pages).toHaveLength(2);
    if (process.env.PACKET_DEBUG) {
      const { writeFileSync } = await import('node:fs');
      writeFileSync('/tmp/packet.pdf', pdf);
      await page.screenshot({ path: '/tmp/packet-print.png', fullPage: true });
    }
  });
});
