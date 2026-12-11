// @feature cenik
import { existsSync } from 'node:fs';
import { test, expect, cenik } from './fixtures.mjs';

const TECHNOLOGIE = existsSync('content/technologie');

test('the landing shows both sides 50:50 in derived order', async ({ page, request }) => {
  const c = await cenik(request);
  await page.goto('');
  await expect(page).toHaveTitle(c.meta.name);
  await expect(page.locator('[data-counts]')).toHaveText(
    `${c.counts.bordel}× bordel, ${c.counts.klid}× klid`,
  );
  for (const side of ['bordel', 'klid']) {
    const rows = page.locator(`[data-side="${side}"] [data-service]`);
    await expect(rows).toHaveCount(c.counts[side]);
    expect(await rows.evaluateAll((els) => els.map((e) => e.dataset.service))).toEqual(
      c.sides[side].map((s) => s.id),
    );
    await expect(page.locator(`[data-side="${side}"] [data-side-count]`)).toHaveText(
      `${c.counts[side]}×`,
    );
  }
  const premium = page.locator('[data-premium]');
  await expect(premium).toContainText(c.premium.name);
  await expect(premium).toContainText(c.premium.tagline.join(' '));
  await premium.click();
  await expect(page).toHaveURL(/rozsviceni-s-pompou\/$/);
});

test('the theme toggle switches and is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('');
  const html = page.locator('html');
  await expect(html).not.toHaveClass(/dark/);
  await page.locator('#theme-toggle').click();
  await expect(html).toHaveClass(/dark/);
  await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await page.locator('#theme-toggle').click();
  await expect(html).not.toHaveClass(/dark/);
});

test('the mobile menu opens (Flowbite collapse) and every link resolves', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('');
  const menu = page.locator('#navbar-main');
  await expect(menu).toBeHidden();
  await page.locator('[data-collapse-toggle="navbar-main"]').click();
  await expect(menu).toBeVisible();
  const hrefs = await page
    .locator('nav a[href], footer a[href]')
    .evaluateAll((as) => as.map((a) => a.href));
  for (const href of new Set(hrefs.map((h) => h.split('#')[0]))) {
    if (href.startsWith('https://github.com/')) continue;
    // The technology pages arrive with their own branch; until content/technologie/ exists the
    // footer's links to them are asserted by href only (tests/e2e/sluzby.spec.mjs).
    if (href.includes('/technologie/') && !TECHNOLOGIE) continue;
    expect((await request.get(href)).status(), href).toBe(200);
  }
});

test('the footer names the commit production serves', async ({ page, request }) => {
  await page.goto('');
  const revision = (await (await request.get('revision.txt')).text()).trim();
  expect(revision).toMatch(/^[0-9a-f]{40}$/);
  await expect(page.locator('[data-revision]')).toHaveAttribute(
    'href',
    new RegExp(`/commit/${revision}$`),
  );
});

test('the 404 page leads back', async ({ page }) => {
  await page.goto('404.html');
  await expect(page.locator('h1')).toHaveText('404');
  await page.getByRole('link', { name: 'Zpět na ceník' }).click();
  await expect(page.locator('[data-counts]')).toBeVisible();
});
