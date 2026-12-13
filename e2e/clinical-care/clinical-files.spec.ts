import { readFileSync } from 'node:fs';
import { expect, signIn, test } from '../fixtures';

/**
 * Result file upload in the real browser (13 Dec, requirement 7): the file picker, the type
 * check, the stored name, preview and download. The mock keeps the bytes in this tab only.
 * Synthetic data only.
 */
test.describe('Clinical result files @desktop', () => {
  test('attaches a PDF report to a result, then previews and downloads it', async ({ page }) => {
    await signIn(page, 'lab1', '/clinical/results');
    const list = page.getByTestId('order-list');
    await list.getByRole('button', { name: 'إدخال النتيجة' }).first().click();
    const dialog = page.getByRole('dialog');
    // Wait for the reference data (units and file rules) before typing.
    await expect(dialog.getByText('المسموح: PDF, JPEG, PNG')).toBeVisible();
    await dialog.getByRole('textbox').first().fill('12');
    const input = dialog.getByTestId('result-file-input');
    // A renamed text file is refused by its content, whatever the picker allowed.
    await input.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('x'),
    });
    await expect(dialog.getByTestId('result-file-error')).toContainText('نوع الملف غير مسموح');
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
    await input.setInputFiles({ name: 'cbc-report.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(dialog.getByTestId('result-file-uploaded')).toContainText('cbc-report.pdf');
    await expect(dialog.getByTestId('file-storage-note')).toBeVisible();
    await dialog.getByRole('button', { name: 'حفظ النتيجة' }).click();
    await expect(dialog).toBeHidden();

    await page.getByLabel('العرض').selectOption('resulted');
    const file = page.getByTestId('clinical-file').filter({ hasText: 'cbc-report.pdf' });
    await expect(file).toBeVisible();
    const download = page.waitForEvent('download');
    await file.getByTestId('file-download').click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('cbc-report.pdf');
    expect(
      readFileSync(await saved.path())
        .subarray(0, 5)
        .toString('latin1'),
    ).toBe('%PDF-');
    const popup = page.waitForEvent('popup');
    await file.getByTestId('file-preview').click();
    // The new tab can report an empty URL until it commits the navigation: poll for it.
    const tab = await popup;
    await expect.poll(() => tab.url()).toMatch(/^blob:/);

    // After a reload the mock has lost the bytes: the record says so instead of failing silently.
    await page.reload();
    await page.getByLabel('العرض').selectOption('resulted');
    const again = page.getByTestId('clinical-file').filter({ hasText: 'cbc-report.pdf' });
    await again.getByTestId('file-download').click();
    await expect(again.getByTestId('file-error')).toContainText('غير متاح');
  });
});
