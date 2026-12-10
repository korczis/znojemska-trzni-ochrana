// @feature kalkulace
// @feature dorovnani
import { test, expect, cenik, kc } from './fixtures.mjs';

test('services add up, the bundle applies per pair, and the order lives in the address', async ({
  page,
  request,
}) => {
  const c = await cenik(request);
  const [dvojka] = c.bundles;
  const [a, b] = dvojka.includes.map((id) => c.services.find((s) => s.id === id));
  await page.goto('');
  await expect(page.locator('#order-empty')).toBeVisible();
  await page.locator(`[data-add="${a.id}"]`).click();
  await page.locator(`[data-add="${a.id}"]`).click();
  await page.locator(`[data-add="${b.id}"]`).click();
  await expect(page.locator(`[data-add="${a.id}"] [data-count]`)).toHaveText('×2');
  await expect(page.locator('#order-empty')).toBeHidden();
  await expect(page.locator(`[data-bundle="${dvojka.id}"]`)).toContainText(`${dvojka.name} ×1`);
  const gross = 2 * a.price + b.price;
  await expect(page.locator('#order-gross')).toHaveText(kc(gross));
  await expect(page.locator('#order-discount')).toHaveText(`−${kc(dvojka.full - dvojka.price)}`);
  await expect(page.locator('#order-total')).toHaveText(kc(gross - (dvojka.full - dvojka.price)));
  await expect(page).toHaveURL(new RegExp(`o=${a.id}%3A2%2C${b.id}%3A1|o=${a.id}:2,${b.id}:1`));
  await expect(page.locator('#order-link')).toHaveValue(page.url());

  await page.reload();
  await expect(page.locator(`[data-line="${a.id}"] [data-qty]`)).toHaveText('2');
  await page.locator(`[data-dec="${a.id}"]`).click();
  await page.locator(`[data-inc="${b.id}"]`).click();
  await expect(page.locator(`[data-line="${a.id}"] [data-qty]`)).toHaveText('1');
  await expect(page.locator(`[data-line="${b.id}"] [data-qty]`)).toHaveText('2');
  await page.locator(`[data-dec="${a.id}"]`).click();
  await expect(page.locator(`[data-line="${a.id}"]`)).toHaveCount(0);
  await expect(page.locator(`[data-bundle="${dvojka.id}"]`)).toHaveCount(0);

  await page.locator('#order-clear').click();
  await expect(page.locator('#order-empty')).toBeVisible();
  await expect(page).not.toHaveURL(/o=/);
});

test('an unknown service in the address is ignored', async ({ page, request }) => {
  const c = await cenik(request);
  await page.goto(`?o=nic:3,${c.premium.id}:1`);
  await expect(page.locator('[data-line]')).toHaveCount(1);
  await expect(page.locator('#order-total')).toHaveText(kc(c.premium.price));
});

test('balancing brings the market to 50:50', async ({ page, request }) => {
  const c = await cenik(request);
  await page.goto(`?o=${c.premium.id}:2`);
  await expect(page.locator('#balance-label')).toHaveAttribute('data-verdict', 'bordel');
  await page.locator('#order-balance').click();
  await expect(page.locator('#balance-label')).toHaveAttribute('data-verdict', 'rovnovaha');
  await expect(page.locator('#balance-label')).toHaveText('Trh v rovnováze');
  const widths = await page.locator('#balance-bordel').evaluate((e) => parseFloat(e.style.width));
  expect(Math.abs(widths - 50)).toBeLessThanOrEqual(5);
  await page.goto(`?o=${c.sides.klid.at(-1).id}:3`);
  await expect(page.locator('#balance-label')).toHaveAttribute('data-verdict', 'klid');
});
