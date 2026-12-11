// @feature rozsviceni-s-pompou
import { test, expect, cenik } from './fixtures.mjs';

test('the leaflet prints the premium from the data', async ({ page, request }) => {
  const c = await cenik(request);
  const s = c.premium;
  await page.goto(`${s.page}/`);
  await expect(page.locator('h1')).toHaveText(s.name);
  await expect(page.locator('[data-price]')).toHaveText(`${s.price} Kč / ${s.unit}`);
  await expect(page.locator('[data-tagline] p')).toHaveText(s.tagline);
  await expect(page.locator('#retez .bulb')).toHaveCount(11);
});

test('the old address /zapal-stanek/ redirects to the renamed leaflet', async ({ request }) => {
  // Zola writes an alias page that replaces the location with the absolute production URL, so
  // the target is read from the page: locally a navigation would leave the test server.
  const c = await cenik(request);
  const alias = await request.get('zapal-stanek/');
  expect(alias.ok()).toBe(true);
  const body = await alias.text();
  const target = new RegExp(`window\\.location\\.replace\\(target`);
  expect(body).toMatch(target);
  expect(body).toContain(`/znojemska-trzni-ochrana/${c.premium.page}/"`);
});

test('the chain lights up, is remembered, and the leaflet prints', async ({ page, request }) => {
  const c = await cenik(request);
  await page.addInitScript(() => {
    window.print = () => {
      window.printed = true;
    };
  });
  await page.goto(`${c.premium.page}/`);
  const chain = page.locator('#retez');
  const button = page.locator('[data-light-chain]');
  await expect(chain).not.toHaveClass(/lit/);
  await button.click();
  await expect(chain).toHaveClass(/lit/);
  await expect(button).toHaveText('Zhasnout řetěz');
  await expect(page).toHaveURL(/svit=1/);
  await page.reload();
  await expect(chain).toHaveClass(/lit/);
  await button.click();
  await expect(page).not.toHaveURL(/svit=1/);
  await page.locator('[data-print]').click();
  expect(await page.evaluate(() => window.printed)).toBe(true);
  await page.getByRole('link', { name: 'Poptat vystoupení' }).click();
  await expect(page.locator(`[data-line="${c.premium.id}"]`)).toBeVisible();
});

// Chromium drops a document's block counts when the page navigates away, so the interactions
// whose coverage counts happen on the last document a test opens (see fixtures.mjs).
test('on one document: light, dim, print', async ({ page, request }) => {
  const c = await cenik(request);
  await page.addInitScript(() => {
    window.print = () => {
      window.printed = true;
    };
  });
  await page.goto(`${c.premium.page}/`);
  const button = page.locator('[data-light-chain]');
  await button.click();
  await expect(page).toHaveURL(/svit=1/);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await page.locator('[data-print]').click();
  expect(await page.evaluate(() => window.printed)).toBe(true);
});
