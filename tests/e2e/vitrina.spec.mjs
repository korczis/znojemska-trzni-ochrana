// @feature vitrina
import { test, expect } from './fixtures.mjs';

// The showcase as the site under test serves it: every expectation is read from its JSON.
async function vitrina(request) {
  const res = await request.get('api/v1/vitrina.json');
  expect(res.ok()).toBeTruthy();
  return res.json();
}

const flatten = (node) => [node, ...node.children.flatMap(flatten)];
// An address that ends in a node's url (the site root plus its path).
const at = (url) => new RegExp(`${url.replace(/[.?*+^$()|[\]\\]/g, '\\$&')}$`);
const ready = (page) => expect(page.locator('html')).toHaveAttribute('data-ia', 'ready');

// The pixel of a tree node: its drawn symbol's centre, in the chart's own coordinates.
async function nodePoint(page, path) {
  return page.locator('#ia-chart').evaluate((el, target) => {
    el.scrollIntoView({ block: 'center' }); // mouse coordinates are the viewport's
    const chart = window.echarts.getInstanceByDom(el);
    const data = chart.getModel().getSeriesByIndex(0).getData();
    for (let i = 0; i < data.count(); i += 1) {
      if (data.getItemModel(i).get('path') === target) {
        const [x, y] = data.getItemGraphicEl(i).transformCoordToGlobal(0, 0);
        const box = el.getBoundingClientRect();
        return { x: box.left + x, y: box.top + y };
      }
    }
    throw new Error(`no node ${target}`);
  }, path);
}

async function clickNode(page, path) {
  const { x, y } = await nodePoint(page, path);
  await page.mouse.move(x - 3, y);
  await page.mouse.move(x, y, { steps: 2 });
  await page.mouse.click(x, y);
}

// The address a click opens, caught before it loads: the request is aborted (ERR_ABORTED commits
// nothing), so the showcase stays the document and its coverage counts are kept.
async function opens(page, action) {
  let url = null;
  await page.route('**/*', (route) => {
    const req = route.request();
    if (!req.isNavigationRequest() || req.frame() !== page.mainFrame()) return route.continue();
    url = req.url();
    return route.abort('aborted');
  });
  await action();
  await expect.poll(() => url).not.toBeNull();
  await page.unroute('**/*');
  return url;
}

test('the page shows what its JSON derives', async ({ page, request }) => {
  const v = await vitrina(request);
  await page.goto('vitrina/');
  await ready(page);
  await expect(page.locator('[data-component]')).toHaveCount(v.components.length);
  await expect(page.locator('[data-flow]')).toHaveCount(v.flows.length);
  await expect(page.locator('[data-library]')).toHaveCount(v.libraries.length);
  await expect(page.locator('[data-shade]')).toHaveCount(v.tokens.ladder.length * 2);
  await expect(page.locator('[data-sitemap] [data-node]')).toHaveCount(flatten(v.pages).length - 1);
  const technologie = page.locator('[data-technologie]');
  await expect(technologie).toHaveCount(v.technologie ? 1 : 0);
  const box = await page.locator('#ia-chart canvas').first().boundingBox();
  expect(box.width).toBeGreaterThan(200);
});

test('a branch re-roots the map in the address, a leaf opens its page', async ({
  page,
  request,
}) => {
  const v = await vitrina(request);
  const branch = v.pages.children.find((n) => n.children.length && n.kind !== 'anchor');
  await page.emulateMedia({ reducedMotion: 'reduce' }); // nodes stand still where they are drawn
  await page.goto('vitrina/');
  await ready(page);
  const { x, y } = await nodePoint(page, branch.path);
  await page.mouse.move(x, y);
  await expect(page.locator('#ia-chart')).toContainText(branch.path); // the tooltip
  await clickNode(page, branch.path);
  await expect(page).toHaveURL(new RegExp(`uzel=${encodeURIComponent(branch.path)}`));
  await expect(page.locator('[data-ia-name]')).toHaveText(branch.name);
  await expect(page.locator('[data-ia-children] a')).toHaveCount(branch.children.length);
  await expect(page.locator('[data-ia-open]')).toHaveAttribute('href', branch.url);
  // Back restores the whole map, forward the branch again.
  await page.goBack();
  await expect(page.locator('[data-ia-name]')).toHaveText(v.pages.name);
  await page.goForward();
  await expect(page.locator('[data-ia-name]')).toHaveText(branch.name);
  // The breadcrumb steps back to the root, without a stale ?uzel=.
  await page.locator('[data-crumb="/"]').click();
  await expect(page.locator('[data-ia-name]')).toHaveText(v.pages.name);
  await expect(page).not.toHaveURL(/uzel=/);
  // A leaf navigates to its page.
  const leaf = v.pages.children.find((n) => !n.children.length && n.kind === 'page');
  expect(await opens(page, () => clickNode(page, leaf.path))).toMatch(at(leaf.url));
  await expect(page.locator('[data-ia-name]')).toHaveText(v.pages.name);
});

test('the current root opens its own page; a deep link restores it', async ({ page, request }) => {
  const v = await vitrina(request);
  const branch = v.pages.children.find((n) => n.children.length && n.kind !== 'anchor');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`vitrina/?uzel=${encodeURIComponent(branch.path)}`);
  await ready(page);
  await expect(page.locator('[data-ia-name]')).toHaveText(branch.name);
  await expect(page.locator('[data-ia-crumbs] [aria-current="page"]')).toHaveText(branch.name);
  expect(await opens(page, () => clickNode(page, branch.path))).toMatch(at(branch.url));
});

test('the map maximizes, Escape restores, and the address keeps it', async ({ page }) => {
  await page.goto('vitrina/');
  await ready(page);
  const max = page.locator('#ia-frame [data-frame-max]');
  await max.click();
  await expect(page.locator('#ia-frame')).toHaveClass(/frame-max/);
  await expect(page).toHaveURL(/max=1/);
  await page.reload();
  await ready(page);
  await expect(page.locator('#ia-frame')).toHaveClass(/frame-max/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#ia-frame')).not.toHaveClass(/frame-max/);
  await expect(max).toBeFocused();
  await expect(page).not.toHaveURL(/max=1/);
});

test('back and forward restore the maximized frame with the root', async ({ page, request }) => {
  const v = await vitrina(request);
  const branch = v.pages.children.find((n) => n.children.length && n.kind !== 'anchor');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('vitrina/');
  await ready(page);
  const frameEl = page.locator('#ia-frame');
  await page.locator('#ia-frame [data-frame-max]').click();
  await expect(frameEl).toHaveClass(/frame-max/);
  await clickNode(page, branch.path);
  await expect(page.locator('[data-ia-name]')).toHaveText(branch.name);
  await page.keyboard.press('Escape');
  await expect(frameEl).not.toHaveClass(/frame-max/);
  await page.goBack();
  await expect(page).toHaveURL(/max=1/);
  await expect(page).not.toHaveURL(/uzel=/);
  await expect(frameEl).toHaveClass(/frame-max/);
  await expect(page.locator('[data-ia-name]')).toHaveText(v.pages.name);
  await page.goForward();
  await expect(frameEl).not.toHaveClass(/frame-max/);
  await expect(page.locator('[data-ia-name]')).toHaveText(branch.name);
});

test('the sub-nav marks the section in view', async ({ page }) => {
  await page.goto('vitrina/');
  await ready(page);
  for (const id of ['ux', 'knihovny', 'ia']) {
    await page.locator(`[data-spy][href="#${id}"]`).click();
    await expect(page.locator(`[data-spy][href="#${id}"]`)).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('[data-spy][aria-current="true"]')).toHaveCount(1);
  }
});

test('every link to the site answers 200', async ({ page, request, baseURL }) => {
  await page.goto('vitrina/');
  await ready(page);
  const origin = new URL(baseURL).origin;
  const hrefs = await page
    .locator('a[href]')
    .evaluateAll((as) => as.map((a) => a.href.split('#')[0]));
  const site = [...new Set(hrefs.filter((h) => h.startsWith(new URL(baseURL).href)))];
  expect(site.length).toBeGreaterThan(10);
  for (const href of site) {
    const res = await request.get(href.slice(origin.length));
    expect(res.status(), href).toBe(200);
  }
});

test('a phone gets the whole page without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('vitrina/');
  await ready(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  const box = await page.locator('#ia-chart canvas').first().boundingBox();
  expect(box.width).toBeGreaterThan(250);
});

test('the dark-mode demo switches the site, and the map follows', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('vitrina/');
  await page.evaluate(() => localStorage.removeItem('color-theme'));
  await page.reload();
  await ready(page);
  const ink = () =>
    page
      .locator('#ia-chart')
      .evaluate((el) => window.echarts.getInstanceByDom(el).getOption().series[0].label.color);
  const light = await ink();
  await page.locator('[data-demo-theme]').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect.poll(ink).not.toBe(light);
  await expect(page.locator('[data-mode="light"]')).toBeVisible();
  await expect(page.locator('[data-mode="dark"]')).toBeVisible();
});
