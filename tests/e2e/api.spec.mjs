// @feature api-mcp
// @feature matice
import { test, expect } from './fixtures.mjs';

test('the API page lists every OpenAPI path and each one answers', async ({ page, request }) => {
  const api = await (await request.get('api/openapi.json')).json();
  await page.goto('api/');
  const paths = Object.keys(api.paths);
  await expect(page.locator('[data-endpoint]')).toHaveCount(paths.length);
  for (const path of paths) {
    const link = page.locator(`[data-endpoint="${path}"] a`);
    const response = await request.get(await link.getAttribute('href'));
    expect(response.status(), path).toBe(200);
  }
  const tools = (await (await request.get('api/v1/mcp-tools.json')).json()).tools;
  await expect(page.locator('[data-tool]')).toHaveCount(tools.length);
});

test('the existence matrix has a row per feature and no gap', async ({ page, request }) => {
  const matrix = await (await request.get('api/v1/matrix.json')).json();
  expect(matrix.gaps).toBe(0);
  await page.goto('projekt/');
  await expect(page.locator('[data-feature]')).toHaveCount(matrix.features.length);
  await expect(page.locator('[data-gaps]')).toHaveText('0');
  await expect(page.locator('[aria-label="mezera"]')).toHaveCount(0);
});
