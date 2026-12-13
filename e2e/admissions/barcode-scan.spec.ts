import zxing from '@zxing/library';
import { PNG } from 'pngjs';
import { expect, signIn, test } from '../fixtures';

/**
 * The admission packet's barcodes are real Code 128 symbols (13 Dec): each one is captured from
 * the print layout as an image and decoded with ZXing, and must give back the stored value.
 */
const {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} = zxing;

function decode(png: Buffer): string {
  const image = PNG.sync.read(png);
  const luminance = new Uint8ClampedArray(image.width * image.height);
  for (let i = 0; i < luminance.length; i += 1) {
    const r = image.data[i * 4] ?? 255;
    const g = image.data[i * 4 + 1] ?? 255;
    const b = image.data[i * 4 + 2] ?? 255;
    luminance[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  const source = new RGBLuminanceSource(luminance, image.width, image.height);
  const reader = new MultiFormatReader();
  const hints = new Map<zxing.DecodeHintType, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  return reader.decode(new BinaryBitmap(new HybridBinarizer(source)), hints).getText();
}

test.describe('Admission packet barcodes', () => {
  test.use({ deviceScaleFactor: 1 });

  test('every packet barcode scans back to its stored value', async ({ page }) => {
    await signIn(page, 'admission1');
    await page.goto('/admissions');
    await page.getByTestId('admissions-table').getByRole('link').first().click();
    await page.waitForURL(/\/admissions\/adm-/);
    await expect(page.getByTestId('print-packet')).toBeVisible();
    const stored = await page.evaluate(async () => {
      const id = location.pathname.split('/').pop() ?? '';
      const res = await fetch(`/api/v1/admissions/${id}`);
      const body = (await res.json()) as { packet: { kind: string; barcode: string }[] };
      return body.packet;
    });
    expect(stored).toHaveLength(3);
    await page.getByTestId('print-packet').click();
    await expect(page.getByTestId('packet-print')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    for (const doc of stored) {
      const svg = page.getByTestId(`barcode-${doc.kind}`).locator('svg');
      await expect(svg).toHaveAttribute('data-barcode', doc.barcode);
      const shot = await svg.screenshot();
      if (process.env.BARCODE_DEBUG)
        (await import('node:fs')).writeFileSync(`/tmp/bc-${doc.kind}.png`, shot);
      const text = decode(shot);
      expect(text, doc.kind).toBe(doc.barcode);
    }
  });
});
