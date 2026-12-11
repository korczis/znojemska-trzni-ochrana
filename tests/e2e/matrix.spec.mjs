// @feature matice
// The existence matrix page: every cell links to the evidence matrix.json names, the filters
// (name, cell state, column) narrow the rows, and their state lives in the URL, restored from a
// deep link and on back and forward. Every expectation is computed from matrix.json.
import { test, expect } from './fixtures.mjs';

const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const STATE = { mezery: (c) => !c.ok, na: (c) => c.ok && c.na };

async function load(request) {
  return (await request.get('api/v1/matrix.json')).json();
}

// The features the page must show for a state, from the data alone.
function expected(matrix, { q = '', stav = 'vse', sloupec = '' }) {
  return matrix.features
    .filter((f) => fold(f.name).includes(fold(q)))
    .filter((f) => {
      if (stav === 'vse') return true;
      const columns = sloupec ? [sloupec] : matrix.columns;
      return columns.some((c) => STATE[stav](f.cells[c]));
    })
    .map((f) => f.id);
}

async function shownIds(page) {
  return page
    .locator('tr[data-feature]:visible')
    .evaluateAll((rows) => rows.map((r) => r.dataset.feature));
}

async function expectState(page, matrix, state) {
  const ids = expected(matrix, state);
  await expect.poll(() => shownIds(page)).toEqual(ids);
  await expect(page.locator('[data-matrix-shown]')).toHaveText(String(ids.length));
  await expect(page.locator('[data-matrix-empty]')).toBeVisible({ visible: ids.length === 0 });
  await expect(page.locator('[data-filter-q]')).toHaveValue(state.q ?? '');
  await expect(page.locator('[data-filter-sloupec]')).toHaveValue(state.sloupec ?? '');
  const stav = state.stav ?? 'vse';
  for (const value of ['vse', 'mezery', 'na']) {
    await expect(page.locator(`[data-filter-stav="${value}"]`)).toHaveAttribute(
      'aria-pressed',
      String(value === stav),
    );
  }
  const columns = state.sloupec ? 1 : matrix.columns.length;
  await expect(page.locator('thead th[data-column]:visible')).toHaveCount(columns);
}

test('every cell links to the evidence matrix.json names', async ({ page, request }) => {
  const matrix = await load(request);
  await page.goto('projekt/');
  for (const f of matrix.features) {
    for (const c of matrix.columns) {
      const cell = page.locator(`tr[data-feature="${f.id}"] td[data-column="${c}"]`);
      const state = f.cells[c].ok ? (f.cells[c].na ? 'na' : 'ok') : 'gap';
      await expect(cell).toHaveAttribute('data-state', state);
      await expect(cell.locator('a')).toHaveAttribute('href', f.cells[c].href);
    }
  }
  // Links into the site answer; the rest lead to the repository on GitHub.
  const hrefs = matrix.features.flatMap((f) => matrix.columns.map((c) => f.cells[c].href));
  for (const href of new Set(hrefs.filter((h) => h.startsWith('/')))) {
    expect((await request.get(href.split('#')[0])).status(), href).toBe(200);
  }
  for (const href of hrefs.filter((h) => !h.startsWith('/'))) {
    expect(href).toMatch(/^https:\/\/github\.com\/korczis\/znojemska-trzni-ochrana\/blob\/main\//);
  }
});

test('the matrix shows its own interactivity as proven', async ({ page, request }) => {
  const matrix = await load(request);
  const own = matrix.features.find((f) => f.id === 'matice').cells.interactive;
  expect(own.ok && !own.na).toBe(true);
  await page.goto('projekt/');
  const cell = page.locator('tr[data-feature="matice"] td[data-column="interactive"]');
  await expect(cell.locator('[aria-label="důkaz"]')).toBeVisible();
  await expect(page.locator('[data-interactive="matice"]')).toBeVisible();
});

test('typing filters by name, without diacritics, and keeps it in the URL', async ({
  page,
  request,
}) => {
  const matrix = await load(request);
  await page.goto('projekt/');
  await expectState(page, matrix, {});
  const name = matrix.features.find((f) => fold(f.name) !== f.name.toLowerCase()).name;
  const q = fold(name).slice(0, 8);
  await page.locator('[data-filter-q]').fill(q);
  await expectState(page, matrix, { q });
  expect(new URL(page.url()).searchParams.get('q')).toBe(q);
  await page.locator('[data-filter-q]').fill('zzz nic takoveho');
  await expectState(page, matrix, { q: 'zzz nic takoveho' });
  await page.locator('[data-filter-q]').fill('');
  await expectState(page, matrix, {});
  expect(new URL(page.url()).search).toBe('');
});

test('state and column filters push history, back and forward restore them', async ({
  page,
  request,
}) => {
  const matrix = await load(request);
  const withReason = matrix.columns.find((c) => matrix.features.some((f) => f.cells[c].na));
  await page.goto('projekt/');
  await page.locator('[data-filter-stav="na"]').click();
  await expectState(page, matrix, { stav: 'na' });
  await page.locator('[data-filter-sloupec]').selectOption(withReason);
  await expectState(page, matrix, { stav: 'na', sloupec: withReason });
  expect(new URL(page.url()).searchParams.get('sloupec')).toBe(withReason);
  await page.locator('[data-filter-stav="mezery"]').click();
  await expectState(page, matrix, { stav: 'mezery', sloupec: withReason });
  expect(new URL(page.url()).searchParams.get('stav')).toBe('mezery');

  await page.goBack();
  await expectState(page, matrix, { stav: 'na', sloupec: withReason });
  await page.goBack();
  await expectState(page, matrix, { stav: 'na' });
  await page.goForward();
  await expectState(page, matrix, { stav: 'na', sloupec: withReason });
  await page.locator('[data-filter-stav="vse"]').click();
  await expectState(page, matrix, { sloupec: withReason });
  // Clicking the active button again adds no history entry.
  const length = await page.evaluate(() => window.history.length);
  await page.locator('[data-filter-stav="vse"]').click();
  await page.locator('[data-filter-stav="vse"]').click();
  expect(await page.evaluate(() => window.history.length)).toBe(length);
});

test('a deep link restores the filters; unknown values fall back to all', async ({
  page,
  request,
}) => {
  const matrix = await load(request);
  const f = matrix.features.find((x) => matrix.columns.some((c) => x.cells[c].na));
  const sloupec = matrix.columns.find((c) => f.cells[c].na);
  const q = fold(f.name).split(' ')[0];
  await page.goto(`projekt/?q=${encodeURIComponent(q)}&stav=na&sloupec=${sloupec}`);
  await expectState(page, matrix, { q, stav: 'na', sloupec });
  expect(await shownIds(page)).toContain(f.id);
  await page.goto('projekt/?stav=nic&sloupec=neni');
  await expectState(page, matrix, {});
});
