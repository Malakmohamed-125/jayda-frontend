import { test as base, expect, type Page } from '@playwright/test';

type DemoUser =
  | 'reception1'
  | 'doctor1'
  | 'nurse1'
  | 'manager1'
  | 'admin1'
  | 'anesthetist1'
  | 'lab1'
  | 'admission1'
  | 'billing1';

/** Reset mock state, then sign in through the simulated sign-in page. */
export async function signIn(page: Page, username: DemoUser, path = '/') {
  await page.goto('/sign-in');
  await page.evaluate(() => {
    window.__jaydaMock?.reset();
    window.__jaydaMock?.setLatency(150);
  });
  await page.reload();
  await page.getByTestId('mock-mode-banner').waitFor();
  await page.locator('input[autocomplete="username"]').fill(username);
  await page.getByRole('button', { name: /^(دخول|Sign in)$/ }).click();
  await expect(page.getByTestId('sign-out')).toBeVisible();
  if (path !== '/') await page.goto(path);
}

export async function failNext(page: Page, rule: { kind: string; method?: string; path?: string }) {
  await page.evaluate((r) => {
    window.__jaydaMock?.failNext(r as never);
  }, rule);
}

export const test = base.extend<{ blockLiveApi: undefined }>({
  // Any request that escapes MSW to the network is a test failure (CHK 06/22).
  blockLiveApi: [
    async ({ page }, use) => {
      const escaped: string[] = [];
      page.on('requestfinished', (request) => {
        const url = new URL(request.url());
        if (url.pathname.startsWith('/api/') && request.serviceWorker() === null) {
          void request.response().then((response) => {
            if (response && !response.fromServiceWorker()) escaped.push(url.pathname);
          });
        }
      });
      await use(undefined);
      expect(escaped, 'API requests reached the network instead of MSW').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

declare global {
  interface Window {
    __jaydaMock?: { reset(): void; setLatency(ms: number): void; failNext(rule: never): void };
  }
}
