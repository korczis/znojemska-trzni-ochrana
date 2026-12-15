// @feature standard-webu
// The owner's site bar on every page the site links to (crawled from the landing, never a typed
// list): the head from the route layer (title, description, canonical, OpenGraph, Twitter,
// JSON-LD with BreadcrumbList), one h1, anchors that resolve, no console error; on a phone
// (390 px) no sideways scrolling, 44 px tap targets and a 16 px base; axe-core WCAG 2.2 AA in
// light and dark at 390 and 1280 px; llms.txt and sitemap.xml list exactly these pages; Alpine
// runs the theme store and the route inspector. Verify production runs the same file.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test, expect } from './fixtures.mjs';

const SITE = /^base_url = "([^"]+)"/m.exec(readFileSync('zola.toml', 'utf8'))[1];
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const FILES = /\.(json|xml|txt|svg|png|css|m?js|ico|webmanifest)$/;
const AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Every HTML page reachable by links from the landing, as paths below the site ('' is the
// landing), each with the hrefs it carries.
async function crawl(request, baseURL) {
  const base = new URL(baseURL);
  const pages = new Map();
  const queue = [''];
  const seen = new Set(queue);
  while (queue.length) {
    const path = queue.shift();
    const response = await request.get(path);
    expect(response.status(), `/${path}`).toBe(200);
    const html = await response.text();
    const hrefs = [...html.matchAll(/\shref="([^"]*)"/g)].map((m) => m[1].replaceAll('&amp;', '&'));
    pages.set(path, hrefs);
    for (const href of hrefs) {
      const url = new URL(href, new URL(path, base));
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) continue;
      const next = url.pathname.slice(base.pathname.length);
      if (FILES.test(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return pages;
}

// Runs fn over the list with n pages of one browser context at a time.
async function each(context, list, n, fn) {
  const todo = [...list];
  await Promise.all(
    Array.from({ length: n }, async () => {
      const page = await context.newPage();
      for (let item = todo.shift(); item !== undefined; item = todo.shift()) await fn(page, item);
      await page.close();
    }),
  );
}

const len = (s) => [...s].length;

test('every linked page has its head, one h1, resolving anchors and no console error', async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const pages = await crawl(request, baseURL);
  expect(pages.size).toBeGreaterThan(30);
  const ids = new Map();
  const problems = [];
  await each(page.context(), [...pages.keys()], 4, async (tab, path) => {
    const errors = [];
    tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(path, { waitUntil: 'networkidle' });
    const head = await tab.evaluate(() => {
      const meta = (k) =>
        document.querySelector(`meta[name="${k}"], meta[property="${k}"]`)?.content ?? '';
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
        JSON.parse(s.textContent),
      );
      const nodes = [];
      const walk = (x) => {
        if (Array.isArray(x)) x.forEach(walk);
        else if (x && typeof x === 'object') {
          nodes.push(x);
          Object.values(x).forEach(walk);
        }
      };
      walk(ld);
      return {
        lang: document.documentElement.lang,
        viewport: meta('viewport'),
        title: document.title,
        description: meta('description'),
        canonical: document.querySelector('link[rel="canonical"]')?.href ?? '',
        og: ['og:title', 'og:description', 'og:image', 'og:url'].map(meta),
        twitter: meta('twitter:card'),
        ld: ld.every((x) => x['@context'] && (x['@type'] || x['@graph'])),
        crumbs: nodes.some((n) => n['@type'] === 'BreadcrumbList' && n.itemListElement?.length),
        h1: document.querySelectorAll('h1').length,
        ids: [...document.querySelectorAll('[id], a[name]')].map((e) => e.id || e.name),
      };
    });
    ids.set(path, new Set(head.ids));
    const fail = (what) => problems.push(`/${path}: ${what}`);
    if (head.lang !== 'cs') fail(`lang ${head.lang}`);
    if (!/width=device-width/.test(head.viewport)) fail('no viewport');
    if (len(head.title) < 10 || len(head.title) > 65) fail(`title ${head.title}`);
    if (len(head.description) < 50 || len(head.description) > 170) fail('description');
    if (head.canonical !== `${SITE}${path}`) fail(`canonical ${head.canonical}`);
    if (head.og.some((v) => !v) || head.twitter !== 'summary_large_image') fail('social tags');
    if (!head.ld) fail('JSON-LD without @context and @type');
    if (path && !head.crumbs) fail('no BreadcrumbList');
    if (head.h1 !== 1) fail(`${head.h1} h1`);
    if (errors.length) fail(`console: ${errors.join(' | ')}`);
  });
  const base = new URL(baseURL);
  for (const [path, hrefs] of pages) {
    for (const href of hrefs.filter((h) => h.includes('#') && h !== '#top')) {
      const url = new URL(href, new URL(path, base));
      const target = url.pathname.slice(base.pathname.length);
      if (url.origin !== base.origin || !ids.has(target) || !url.hash) continue;
      const id = decodeURIComponent(url.hash.slice(1));
      if (!ids.get(target).has(id)) problems.push(`/${path}: ${href} has no target`);
    }
  }
  expect(problems).toEqual([]);
});

test('llms.txt and sitemap.xml list exactly the linked pages', async ({ request, baseURL }) => {
  const pages = [...(await crawl(request, baseURL)).keys()].map((p) => `${SITE}${p}`).sort();
  const sitemap = await (await request.get('sitemap.xml')).text();
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
  expect(locs).toEqual(pages);
  const llms = await (await request.get('llms.txt')).text();
  expect(llms).toMatch(/^# .+\n\n> .+/);
  for (const url of pages) expect(llms, url).toContain(`](${url}):`);
  expect(await (await request.get('robots.txt')).text()).toContain(`Sitemap: ${SITE}sitemap.xml`);
});

test('on a phone every page fits, with 44 px tap targets and a 16 px base', async ({
  browser,
  request,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const pages = [...(await crawl(request, baseURL)).keys()];
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const problems = [];
  await each(context, pages, 4, async (tab, path) => {
    await tab.goto(path, { waitUntil: 'networkidle' });
    const facts = await tab.evaluate(() => {
      const de = document.documentElement;
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.right <= 0 || r.left >= de.clientWidth) return false;
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
        for (let a = el; a && a !== document.body; a = a.parentElement) {
          const c = getComputedStyle(a);
          const none = /^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/;
          if (none.test(c.clip) || c.clipPath === 'inset(50%)') return false;
        }
        return true;
      };
      const small = [];
      for (const el of document.querySelectorAll('a[href], button, input:not([type="hidden"])')) {
        if (!visible(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width >= 43.5 && r.height >= 43.5) continue;
        // A link inside running text is exempt (WCAG 2.5.5 inline exception).
        if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') {
          let block = el.parentElement;
          while (getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
          const text = (x) => x.textContent.replace(/\s+/g, ' ').trim().length;
          if (text(block) > text(el) + 3) continue;
        }
        small.push(`${el.tagName} "${el.textContent.trim().slice(0, 30)}" ${r.width}x${r.height}`);
      }
      const sizes = new Map();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = n.nodeValue.trim();
        const el = n.parentElement;
        if (!t || el.closest('script,style,noscript,svg,code,pre,textarea') || !visible(el)) {
          continue;
        }
        const size = parseFloat(getComputedStyle(el).fontSize);
        sizes.set(size, (sizes.get(size) ?? 0) + t.length);
      }
      const dominant = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
      return {
        overflow: de.scrollWidth - de.clientWidth,
        small,
        body: parseFloat(getComputedStyle(document.body).fontSize),
        dominant,
      };
    });
    if (facts.overflow > 0) problems.push(`/${path}: scrolls ${facts.overflow}px sideways`);
    if (facts.small.length) problems.push(`/${path}: small targets ${facts.small.join(', ')}`);
    if (facts.body < 16 || facts.dominant < 16) {
      problems.push(`/${path}: body ${facts.body}px, dominant text ${facts.dominant}px`);
    }
  });
  await context.close();
  expect(problems).toEqual([]);
});

for (const scheme of ['light', 'dark']) {
  for (const width of [390, 1280]) {
    test(`axe-core finds no WCAG 2.2 AA violation, ${scheme} at ${width} px`, async ({
      browser,
      request,
      baseURL,
    }) => {
      test.setTimeout(240_000);
      const pages = [...(await crawl(request, baseURL)).keys()];
      const context = await browser.newContext({
        baseURL,
        colorScheme: scheme,
        viewport: { width, height: 900 },
      });
      await context.addInitScript((s) => localStorage.setItem('color-theme', s), scheme);
      const problems = [];
      await each(context, pages, 4, async (tab, path) => {
        await tab.goto(path, { waitUntil: 'networkidle' });
        await expect(tab.locator('html')).toHaveClass(scheme === 'dark' ? /dark/ : /^(?!.*dark)/);
        await tab.addScriptTag({ path: AXE });
        const violations = await tab.evaluate(
          async (tags) =>
            (await window.axe.run(document, { runOnly: { type: 'tag', values: tags } })).violations,
          AA,
        );
        for (const v of violations) {
          const nodes = v.nodes.map((n) => n.target.join(' ')).slice(0, 3);
          problems.push(`/${path}: ${v.id} (${v.nodes.length}) ${nodes.join(' | ')}`);
        }
      });
      await context.close();
      expect(problems).toEqual([]);
    });
  }
}

test('Alpine runs the theme store and the route inspector, which keeps its page in the address', async ({
  page,
  request,
}) => {
  const routes = await (await request.get('api/v1/routes.json')).json();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('vitrina/?stranka=/sluzby/#standard');
  await expect.poll(() => page.evaluate(() => typeof window.Alpine?.store)).toBe('function');
  const inspector = page.locator('[data-route-inspector]');
  await expect(inspector.locator('#route-pick')).toHaveValue('/sluzby/');
  await expect(inspector.locator('[data-route-title]')).toHaveText(routes['/sluzby/'].title);
  await expect(inspector.locator('[data-route-crumbs] a')).toHaveText(
    routes['/sluzby/'].crumbs.map((c) => c.name),
  );
  const path = '/technologie/majordomus/pravidla/';
  await inspector.locator('#route-pick').selectOption(path);
  await expect(page).toHaveURL(/[?&]stranka=%2Ftechnologie%2Fmajordomus%2Fpravidla%2F/);
  const r = routes[path];
  await expect(inspector.locator('[data-route-title]')).toHaveText(r.title);
  await expect(inspector.locator('[data-route-title-length]')).toHaveText(`${len(r.title)} / 65`);
  await expect(inspector.locator('[data-route-description]')).toHaveText(r.description);
  await expect(inspector.locator('[data-route-description-length]')).toHaveText(
    `${len(r.description)} / 170`,
  );
  await expect(inspector.locator('[data-route-url]')).toHaveText(r.url);
  await expect(inspector.locator('[data-route-crumbs] a')).toHaveText(r.crumbs.map((c) => c.name));
  await expect(inspector.locator('[data-route-open]')).toHaveAttribute(
    'href',
    new RegExp(`${path}$`),
  );
  await inspector.locator('#route-pick').selectOption('/');
  await expect(page).not.toHaveURL(/stranka=/);
  await expect(inspector.locator('[data-route-crumbs]')).toContainText('bez drobečků');
  // The theme toggle is an Alpine button over $store.theme.
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.Alpine.store('theme').dark)).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('color-theme'))).toBe('dark');
});
