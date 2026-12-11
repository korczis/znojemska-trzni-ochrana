// @feature technologie
// The /technologie/ section: every page from technologie.json renders its title, description,
// h1, breadcrumb and previous/next, all of which resolve; every rule file under .ai/ is a row on
// /pravidla/ and the filter state lives in the URL; both steppers end where the site's own
// pricing logic ends (balanceOrder, sortServices); no page scrolls sideways on a 390 px phone.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, cenik } from './fixtures.mjs';
import { balanceOrder, sortServices } from '../../static/js/quote.mjs';

const ROOT = join(import.meta.dirname, '../..');
const RULE_DIRS = [
  '.ai/repo/rules/vendor/majordomus/rules',
  '.ai/repo/rules/vendor/fleet/rules',
  '.ai/repo/rules/project',
];
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const pageUrl = (path) => path.slice(1);

async function data(request) {
  const response = await request.get('api/v1/technologie.json');
  expect(response.ok()).toBe(true);
  return response.json();
}

// The active rules as the repository holds them, read from the files, not from the site's data.
function ruleFiles() {
  return RULE_DIRS.flatMap((dir) =>
    readdirSync(join(ROOT, dir))
      .filter((f) => /\.v\d+\.md$/.test(f))
      .map((f) => readFileSync(join(ROOT, dir, f), 'utf8'))
      .filter((text) => /^status: active\b/m.test(text))
      .map((text) => /^id: (\S+)/m.exec(text)[1]),
  );
}

test('every page has its title, description, h1, social tags and JSON-LD', async ({
  page,
  request,
}) => {
  const t = await data(request);
  expect(t.pages.length).toBeGreaterThanOrEqual(10);
  for (const p of t.pages) {
    await page.goto(pageUrl(p.path));
    await expect(page.locator('h1')).toHaveText(p.title);
    await expect(page).toHaveTitle(
      new RegExp(`^${p.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      p.description,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', p.title);
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    const crumbs = ld['@graph'][1].itemListElement;
    expect(crumbs.at(-1).name).toBe(p.title);
    expect(crumbs.length).toBe(p.crumbs.length + 2);
    await expect(page.locator('[data-explains="technologie"]')).toBeVisible();
    expect(await page.locator('h2').count()).toBeGreaterThan(0);
  }
});

test('breadcrumbs, previous and next resolve and walk the whole section', async ({
  page,
  request,
}) => {
  const t = await data(request);
  for (const p of t.pages) {
    await page.goto(pageUrl(p.path));
    const links = page.locator('[data-crumbs] a');
    await expect(links).toHaveCount(p.crumbs.length + 1);
    for (const href of await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
      expect((await request.get(href)).status(), href).toBe(200);
    }
    for (const kind of ['prev', 'next']) {
      const link = page.locator(`[data-${kind}]`);
      await expect(link).toHaveCount(p[kind] ? 1 : 0);
      if (p[kind]) expect(await link.getAttribute('href')).toMatch(new RegExp(`${p[kind].path}$`));
    }
    for (const href of await page
      .locator('[data-child], [data-tile]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
      expect((await request.get(href)).status(), href).toBe(200);
    }
  }
  // Walk forward by clicking Next from the first page to the last.
  await page.goto(pageUrl(t.pages[0].path));
  for (const p of t.pages.slice(1)) {
    await page.locator('[data-next]').click();
    await expect(page.locator('h1')).toHaveText(p.title);
  }
  await expect(page.locator('[data-next]')).toHaveCount(0);
});

test('every .ai rule is a row on /pravidla/, and the filter lives in the URL', async ({
  page,
  request,
}) => {
  const t = await data(request);
  const ids = ruleFiles();
  const rules = t.majordomus.rules;
  expect(rules.map((r) => r.id).sort()).toEqual([...ids].sort());
  const shown = () =>
    page.locator('tr[data-rule]:visible').evaluateAll((rows) => rows.map((r) => r.dataset.rule));
  const expectShown = async (keep) => {
    const want = rules.filter(keep).map((r) => r.id);
    await expect.poll(shown).toEqual(want);
    await expect(page.locator('[data-rules-shown]')).toHaveText(String(want.length));
    await expect(page.locator('[data-rules-empty]')).toBeVisible({ visible: want.length === 0 });
  };

  // A deep link restores the filter.
  await page.goto('technologie/majordomus/pravidla/?puvod=fleet&trida=blocking');
  await expect(page.locator('[data-rules-class]')).toHaveValue('blocking');
  await expect(page.locator('[data-rules-origin="fleet"]')).toHaveAttribute('aria-pressed', 'true');
  await expectShown((r) => r.origin === 'fleet' && r.class === 'blocking');

  await page.locator('[data-rules-origin=""]').click();
  await page.locator('[data-rules-class]').selectOption('');
  await expectShown(() => true);
  for (const id of ids) await expect(page.locator(`tr[data-rule="${id}"]`)).toHaveCount(1);
  await expect(page).not.toHaveURL(/puvod=|trida=/);
  // Who enforces a rule: its commands, yarn verify for a project rule, a titled dash for text.
  for (const r of rules) {
    const cell = page.locator(`tr[data-rule="${r.id}"] td`).last();
    if (r.enforcedBy.length) await expect(cell).toHaveText(r.enforcedBy.join(', '));
    else await expect(cell.locator('[data-no-enforcer]')).toHaveAttribute('title', /Normativní/);
  }
  expect(rules.filter((r) => r.origin === 'project').every((r) => r.enforcedBy.length)).toBe(true);

  await page.locator('[data-rules-origin="project"]').click();
  await expect(page).toHaveURL(/puvod=project/);
  await expectShown((r) => r.origin === 'project');

  await page.locator('[data-rules-origin=""]').click();
  await page.locator('[data-rules-q]').fill('Prumerna');
  await expectShown(() => false);
  const word = 'scope';
  await page.locator('[data-rules-q]').fill(word);
  await expect(page).toHaveURL(/q=scope/);
  await expectShown((r) => fold(`${r.id} ${r.title} ${r.statement}`).includes(word));
  await page.locator('[data-rules-class]').selectOption('advisory');
  await expectShown(
    (r) => fold(`${r.id} ${r.title} ${r.statement}`).includes(word) && r.class === 'advisory',
  );
});

test('the balance stepper ends at the order balanceOrder gives', async ({ page, request }) => {
  const c = await cenik(request);
  const t = await data(request);
  const stepper = page.locator('[data-stepper="balance"]');
  const parse = (text) => Object.fromEntries(text.split(',').map((p) => p.split(':')));
  const expectFinal = async (order) => {
    const final = balanceOrder(c, order);
    await expect(stepper).toHaveAttribute('data-done', 'true');
    expect(parse(await stepper.getAttribute('data-order'))).toEqual(
      Object.fromEntries(Object.entries(final).map(([id, n]) => [id, String(n)])),
    );
  };

  // The derived default start, played to the end.
  const { id, qty, steps } = t.algoglyph.start;
  await page.goto('technologie/algoglyph/dorovnani-50-50/');
  await expect(stepper.locator('[data-step-total]')).toHaveText(String(steps));
  await expect(stepper.locator('[data-step-text]')).toContainText('Výchozí objednávka');
  await stepper.locator('[data-step-play]').click();
  await expect(stepper.locator('[data-step-play]')).toHaveAttribute('aria-pressed', 'true');
  await expectFinal({ [id]: qty });
  await expect(stepper.locator('[data-step-play]')).toHaveAttribute('aria-pressed', 'false');
  await expect(stepper.locator('[data-step-list] li')).toHaveCount(steps);
  await expect(stepper.locator('[data-step-list] [aria-current="step"]')).toHaveCount(1);
  await expect(page).toHaveURL(new RegExp(`krok=${steps}`));

  // Play again from the end restarts at step 0 (read in the click's own task, before the
  // first 500 ms tick can move it on); a second click stops it.
  const restart = await stepper.evaluate((el) => {
    el.querySelector('[data-step-play]').click();
    return { step: el.dataset.step, krok: new URLSearchParams(window.location.search).get('krok') };
  });
  expect(restart.step).toBe('0');
  expect(restart.krok ?? '0').toBe('0');
  await stepper.locator('[data-step-play]').click();
  await expect(stepper.locator('[data-step-play]')).toHaveText('Přehrát');

  // Step by step: first, next, previous, last.
  await stepper.locator('[data-step-first]').click();
  await expect(stepper).toHaveAttribute('data-step', '0');
  await stepper.locator('[data-step-next]').click();
  await expect(stepper).toHaveAttribute('data-step', '1');
  await expect(stepper.locator('[data-step-text]')).toContainText('byl lehčí o');
  await stepper.locator('[data-step-prev]').click();
  await expect(stepper).toHaveAttribute('data-step', '0');
  await stepper.locator('[data-step-last]').click();
  await expectFinal({ [id]: qty });

  // Another start: every service, through the controls, ends where balanceOrder ends.
  for (const s of c.services) {
    await stepper.locator('[data-start-id]').selectOption(s.id);
    await stepper.locator('[data-start-qty]').selectOption('2');
    await stepper.locator('[data-step-last]').click();
    await expectFinal({ [s.id]: 2 });
  }
  await expect(page).toHaveURL(new RegExp(`start=${c.services.at(-1).id}&ks=2`));
});

// Chromium keeps the counts of the last document only: the deep link is a test of its own.
test('a deep link restores the start, the step and the maximized stepper', async ({
  page,
  request,
}) => {
  const c = await cenik(request);
  const stepper = page.locator('[data-stepper="balance"]');
  const s = c.services[0];
  await page.goto(`technologie/algoglyph/dorovnani-50-50/?start=${s.id}&ks=1&krok=1&max=1`);
  await expect(stepper.locator('[data-start-id]')).toHaveValue(s.id);
  await expect(stepper.locator('[data-start-qty]')).toHaveValue('1');
  await expect(stepper).toHaveAttribute('data-step', '1');
  await expect(stepper).toHaveClass(/frame-max/);
  await expect(stepper.locator('[data-step-text]')).toContainText('nevejde');
  await page.keyboard.press('Escape');
  await expect(stepper).not.toHaveClass(/frame-max/);
  await expect(page).not.toHaveURL(/max=1/);
  await stepper.locator('[data-frame-max]').click();
  await expect(page).toHaveURL(/max=1/);
  await stepper.locator('[data-frame-max]').click();
  await page.locator('#theme-toggle').click();
  await expect(stepper).toHaveAttribute('data-step', '1');
  await expect(stepper.locator('canvas')).toHaveCount(1);
});

test('the sort stepper ends at the order sortServices gives', async ({ page, request }) => {
  const c = await cenik(request);
  const t = await data(request);
  const byId = new Map(c.services.map((s) => [s.id, s]));
  const sorted = sortServices(t.algoglyph.order.raw.map((id) => byId.get(id))).map((s) => s.id);
  expect(sorted).toEqual(c.services.map((s) => s.id));
  const stepper = page.locator('[data-stepper="sort"]');
  await page.goto('technologie/algoglyph/razeni-ceniku/?krok=1');
  await expect(stepper.locator('[data-step-total]')).toHaveText(String(c.services.length - 1));
  await expect(stepper.locator('[data-step-text]')).toContainText('zůstává');
  await stepper.locator('[data-step-first]').click();
  await expect(stepper).toHaveAttribute('data-order', t.algoglyph.order.raw.join(','));
  await expect(stepper.locator('[data-step-text]')).toContainText('data/services.toml');
  await stepper.locator('[data-step-last]').click();
  await expect(stepper).toHaveAttribute('data-order', sorted.join(','));
  await expect(stepper.locator('[data-step-text]')).toContainText('posouvá');
  const names = await stepper.locator('[data-step-list] li').allTextContents();
  expect(names.map((n) => n.split(' · ')[0])).toEqual(sorted.map((id) => byId.get(id).name));
  await expect(stepper.locator('[data-step-list] [aria-current="step"]')).toHaveCount(1);
});

test('no page scrolls sideways on a 390 px phone', async ({ page, request }) => {
  const t = await data(request);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const p of t.pages) {
    await page.goto(pageUrl(p.path));
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(wide, p.path).toBeLessThanOrEqual(0);
  }
});
