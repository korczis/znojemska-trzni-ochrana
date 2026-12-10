// Every e2e test's page records Chromium's V8 block coverage of the site's own scripts, for
// scripts/coverage.mjs (local runs only: production is checked, not measured). Chromium keeps
// only the last document's counts: what happened before a navigation or reload is not recorded.
import { test as base, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const test = base.extend({
  page: async ({ page, baseURL }, use, testInfo) => {
    const dir = process.env.COVERAGE_DIR;
    const measure = Boolean(dir) && baseURL.startsWith('http://127.0.0.1');
    if (measure) await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await use(page);
    if (measure) {
      const entries = (await page.coverage.stopJSCoverage()).filter(
        (e) => e.url.includes('/js/') && !e.url.includes('/vendor/'),
      );
      mkdirSync(join(dir, 'browser'), { recursive: true });
      const name = `${testInfo.testId}-${testInfo.retry}.json`;
      writeFileSync(join(dir, 'browser', name), JSON.stringify(entries));
    }
  },
});

export { expect };

// The price list as the site publishes it: tests assert against data, never typed numbers.
export async function cenik(request) {
  const response = await request.get('api/v1/cenik.json');
  expect(response.ok()).toBe(true);
  return response.json();
}

export const kc = (n) =>
  `${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}\u00a0Kč`;
