import { signIn, test } from '../fixtures';

/** Generates documentation screenshots (synthetic data only). Run with: npx playwright test e2e/screenshots */
test.describe('documentation screenshots', () => {
  test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to generate screenshots');
  test('registration', async ({ page }) => {
    await signIn(page, 'reception1', '/patients/new');
    await page.getByLabel(/الاسم بالعربية/).fill('سلمى عادل حسن');
    await page.getByLabel(/الرقم القومي/).fill('29504120102248');
    await page.getByLabel(/رقم الموبايل/).fill('01011112222');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: 'docs/screenshots/patient-registration-ar.png',
      fullPage: false,
    });
  });

  test('search and profile', async ({ page }) => {
    await signIn(page, 'reception1', '/patients');
    await page.getByTestId('patient-results').waitFor();
    await page.screenshot({ path: 'docs/screenshots/patient-search-ar.png' });
    await page.goto('/patients/pat-0001');
    await page.getByTestId('patient-identity-banner').waitFor();
    await page.screenshot({ path: 'docs/screenshots/patient-profile-ar.png' });
  });
});
