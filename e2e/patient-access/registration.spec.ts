import AxeBuilder from '@axe-core/playwright';
import { expect, failNext, signIn, test } from '../fixtures';

const NEW_NID = '29504120102248'; // synthetic: 1995-04-12, female, Cairo

async function fillMinimum(page: import('@playwright/test').Page, nid = NEW_NID) {
  await page.getByLabel(/الاسم بالعربية/).fill('سلمى عادل حسن');
  await page.getByLabel(/الرقم القومي/).fill(nid);
  await page.getByLabel(/رقم الموبايل/).fill('01011112222');
  await page.getByLabel(/الاسم بالإنجليزية/).fill('Salma Adel Hassan');
  await page.getByLabel(/البريد الإلكتروني/).fill('salma@example.test');
}

test.describe('Patient registration @tablet', () => {
  test('registers a patient, derives data from the national ID and shows the MRN', async ({
    page,
  }) => {
    await signIn(page, 'reception1', '/patients/new');
    await expect(page.getByRole('heading', { name: 'تسجيل مريض جديد' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await fillMinimum(page);
    await expect(page.getByLabel(/تاريخ الميلاد/)).toHaveValue('12/04/1995');
    await expect(page.getByLabel(/^النوع/)).toHaveValue('female');
    await page.getByLabel(/تحققت من هوية المريض/).check();
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).click();
    await expect(page.getByText('تم تسجيل المريض')).toBeVisible();
    await expect(page.getByTestId('registered-mrn')).toHaveText(/^J-\d{6}$/);
    // Cross-module: the new patient can be opened and searched.
    await page.getByRole('link', { name: 'فتح ملف المريض' }).click();
    await expect(page).toHaveURL(/\/patients\/pat-\d+/);
  });

  test('takes a 9-character passport number and a photo of the passport (CL-05, CL-18)', async ({
    page,
  }) => {
    await signIn(page, 'reception1', '/patients/new');
    await fillMinimum(page);
    await page.getByLabel(/تحققت من هوية المريض/).check();
    await page.getByRole('button', { name: 'إضافة رقم' }).click();
    await page.getByLabel('نوع الرقم').selectOption('PASSPORT');
    const passport = page.getByLabel('الرقم', { exact: true });
    // The field stops at 9 characters; fewer is refused on save.
    await passport.fill('A123456789');
    await expect(passport).toHaveValue('A12345678');
    await passport.fill('A1234567');
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).click();
    await expect(
      page.getByText('رقم جواز السفر 9 حروف أو أرقام بالضبط (بدون مسافات)'),
    ).toBeVisible();

    await expect(page.getByRole('button', { name: 'التقاط صورة' })).toBeVisible();
    await page.getByTestId('identifier-photo-0-library').setInputFiles({
      name: 'passport.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    await expect(page.getByAltText('صورة مستند الرقم 1')).toBeVisible();
    await passport.fill('A12345678');
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).click();
    await expect(page.getByTestId('registered-mrn')).toBeVisible();
    await page.getByRole('link', { name: 'فتح ملف المريض' }).click();
    await expect(page.getByAltText('صورة مستند جواز السفر')).toBeVisible();
  });

  test('shows field errors and prevents submission of invalid data', async ({ page }) => {
    await signIn(page, 'reception1', '/patients/new');
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).click();
    await expect(page.getByText('هذا الحقل مطلوب').first()).toBeVisible();
    await page.getByLabel(/الاسم بالعربية/).fill('سلمى');
    await page.getByLabel(/الاسم بالعربية/).blur();
    await expect(page.getByText('اكتب الاسم الأول واسم الأب على الأقل')).toBeVisible();
    await expect(page).toHaveURL(/\/patients\/new$/);
    await page.getByLabel(/الرقم القومي/).fill('29513120102248');
    await page.getByLabel(/الرقم القومي/).blur();
    await expect(page.getByText('تاريخ الميلاد داخل الرقم القومي غير صحيح')).toBeVisible();
  });

  test('requires the English name, e-mail and national ID and checks name scripts', async ({
    page,
  }) => {
    await signIn(page, 'reception1', '/patients/new');
    await page.getByLabel(/الاسم بالعربية/).fill('Salma عادل');
    await page.getByLabel(/الاسم بالإنجليزية/).fill('سلمى');
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).click();
    await expect(page.getByText('استخدم حروفاً عربية فقط')).toBeVisible();
    await expect(page.getByText('استخدم حروفاً إنجليزية فقط')).toBeVisible();
    await expect(page.getByLabel(/البريد الإلكتروني/)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel(/الرقم القومي/)).toHaveAttribute('aria-invalid', 'true');
  });

  test('blocks a duplicate national ID and links to the existing record', async ({ page }) => {
    await signIn(page, 'reception1', '/patients/new');
    // Register once, then try again with the same national ID.
    await fillMinimum(page);
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).click();
    await page.getByRole('button', { name: 'تسجيل مريض آخر' }).click();
    await page.getByLabel(/الاسم بالعربية/).fill('اسم مختلف تماما');
    await page.getByLabel(/الرقم القومي/).fill(NEW_NID);
    await expect(page.getByText('يوجد مريض مسجل بنفس الرقم القومي')).toBeVisible();
    await expect(page.getByRole('button', { name: 'حفظ في الفهرس' })).toBeDisabled();
  });

  test('network loss after commit shows an uncertain outcome and verification recovers it', async ({
    page,
  }) => {
    await signIn(page, 'reception1', '/patients/new');
    await fillMinimum(page);
    await failNext(page, { kind: 'network_after_commit', method: 'POST', path: '/v1/patients' });
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).click();
    await expect(page.getByText('نتيجة العملية غير مؤكدة')).toBeVisible();
    await expect(page.getByRole('button', { name: 'حفظ في الفهرس' })).toBeDisabled();
    await page.getByTestId('verify-outcome').click();
    await expect(page.getByText('تم تسجيل المريض')).toBeVisible();
  });

  test('double click submits only once', async ({ page }) => {
    await signIn(page, 'reception1', '/patients/new');
    await fillMinimum(page);
    const requests: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/v1/patients')
        requests.push(r.url());
    });
    await page.getByRole('button', { name: 'حفظ في الفهرس' }).dblclick();
    await expect(page.getByText('تم تسجيل المريض')).toBeVisible();
    expect(requests).toHaveLength(1);
  });

  test('has no detectable accessibility violations (axe)', async ({ page }) => {
    await signIn(page, 'reception1', '/patients/new');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .exclude('#jayda-mock-toolbar')
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });

  test('works in English (LTR)', async ({ page }) => {
    await signIn(page, 'reception1', '/patients/new');
    await page.getByTestId('language-switcher').click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByRole('heading', { name: 'Register new patient' })).toBeVisible();
  });

  test('users without permission cannot open registration', async ({ page }) => {
    await signIn(page, 'nurse1', '/patients/new');
    await expect(page.getByRole('heading', { name: 'غير مصرح' })).toBeVisible();
  });
});
