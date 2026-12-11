// @feature sluzby
// The service pages: one per service and bundle, read from the published price list, each with
// its meta, social card, JSON-LD, illustration, links, calculator, chart and order link; the
// index and its search; the global social tags, the navbar and the fat footer.
import { test, expect, cenik, kc } from './fixtures.mjs';

const pageIds = (c) => [...c.sides.bordel, ...c.sides.klid, ...c.bundles].map((s) => s.id);

// The width and height of a PNG, from its IHDR chunk.
const pngSize = (bytes) => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];

const meta = (page, key) =>
  page.locator(`meta[property="${key}"], meta[name="${key}"]`).getAttribute('content');

const SOCIAL = [
  'og:site_name',
  'og:locale',
  'og:type',
  'og:title',
  'og:description',
  'og:url',
  'og:image',
  'og:image:secure_url',
  'og:image:type',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
  'twitter:card',
  'twitter:title',
  'twitter:description',
  'twitter:image',
  'twitter:image:alt',
];

// Every social tag is present, the URLs are absolute and the card is a 1200x630 PNG served.
async function checkSocial(page, request) {
  for (const key of SOCIAL) expect(await meta(page, key), key).toBeTruthy();
  for (const key of ['og:url', 'og:image', 'og:image:secure_url', 'twitter:image']) {
    expect(await meta(page, key), key).toMatch(/^https:\/\//);
  }
  expect(await meta(page, 'og:locale')).toBe('cs_CZ');
  expect(await meta(page, 'twitter:card')).toBe('summary_large_image');
  const image = (await meta(page, 'og:image')).replace(/^https:\/\/[^/]+\/[^/]+\//, '');
  const response = await request.get(image);
  expect(response.status(), image).toBe(200);
  expect(response.headers()['content-type']).toBe('image/png');
  expect(pngSize(await response.body())).toEqual([1200, 630]);
}

test('every service page has its meta, card, JSON-LD and illustration', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const c = await cenik(request);
  const titles = new Set();
  for (const id of pageIds(c)) {
    const data = await (await request.get(`api/v1/sluzby/${id}.json`)).json();
    await page.goto(`sluzby/${id}/`);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(data.name);
    expect(await page.locator('html').getAttribute('lang')).toBe('cs');
    const title = await page.title();
    expect(title).toContain(data.name);
    expect(title).toContain('znojemské vánoční trhy');
    titles.add(title);
    expect(await page.locator('meta[name="description"]').getAttribute('content')).toContain(
      data.name,
    );
    expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(data.url);
    expect(await meta(page, 'og:type')).toBe('product');
    expect(await meta(page, 'og:url')).toBe(data.url);
    expect(await meta(page, 'product:price:amount')).toBe(String(data.price));
    await checkSocial(page, request);
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    const service = ld['@graph'].find((n) => n['@type'] === 'Service');
    expect(service.offers.price).toBe(data.price);
    expect(service.offers.priceCurrency).toBe('CZK');
    const img = page.locator('[data-illustration]');
    await expect(img).toHaveAttribute('alt', data.alt);
    expect(await img.evaluate((el) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('[data-disclaimer]')).toContainText(c.meta.disclaimer);
  }
  expect(titles.size, 'unique titles').toBe(pageIds(c).length);
});

test('a bordel page mirrors its klid counterpart', async ({ page, request }) => {
  const c = await cenik(request);
  const [bordel, klid] = [c.sides.bordel[0], c.sides.klid[0]];
  await page.goto(`sluzby/${bordel.id}/`);
  const order = (sel) => page.locator(sel).evaluate((el) => getComputedStyle(el).order);
  expect(await order('[data-hero-figure]')).toBe('0');
  await expect(page.locator('[data-compare-side="bordel"]')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.goto(`sluzby/${klid.id}/`);
  expect(await order('[data-hero-figure]')).not.toBe('0');
  await expect(page.locator('[data-compare-side="klid"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-compare-side="bordel"]')).toHaveAttribute(
    'href',
    new RegExp(`/sluzby/${bordel.id}/$`),
  );
  await expect(page.locator('[data-fact="protejsek"]')).toContainText(bordel.name);
});

test('every link on a service page and on the index resolves', async ({ page, request }) => {
  const c = await cenik(request);
  const hrefs = new Set();
  for (const path of [`sluzby/${c.sides.klid[0].id}/`, `sluzby/${c.bundles[0].id}/`, 'sluzby/']) {
    await page.goto(path);
    const list = await page.locator('main a[href]').evaluateAll((as) => as.map((a) => a.href));
    for (const href of list) hrefs.add(href.split('#')[0].split('?')[0]);
  }
  for (const href of hrefs) {
    if (href.startsWith('https://github.com/')) continue;
    expect((await request.get(href)).status(), href).toBe(200);
  }
});

test('the breadcrumb, the chips and the pager lead to their pages', async ({ page, request }) => {
  const c = await cenik(request);
  const s = c.sides.bordel[1];
  await page.goto(`sluzby/${s.id}/`);
  await expect(page.locator('[data-breadcrumb]')).toHaveText([
    'Ceník',
    'Služby',
    c.labels.sides.bordel.label,
    s.name,
  ]);
  await page.locator('[data-kind-chip]').click();
  await expect(page).toHaveURL(new RegExp(`/sluzby/druh/${s.kind}/$`));
  await expect(page.locator(`[data-card="${s.id}"]`)).toBeVisible();
  // The whole card is the link (stretched): a click anywhere on it opens its service.
  await page.locator(`[data-card="${s.id}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/sluzby/${s.id}/$`));
  await expect(page.locator('h1')).toHaveText(s.name);
  await page.locator('[data-side-chip]').first().click();
  await expect(page).toHaveURL(/\/sluzby\/bordel\/$/);
  await expect(page.locator('[data-card]')).toHaveCount(c.sides.bordel.length);
  await page.goto(`sluzby/${s.id}/`);
  await page.locator('[data-next]').click();
  await expect(page.locator('h1')).toHaveText(c.sides.bordel[2].name);
  await page.locator('[data-prev]').click();
  await expect(page.locator('h1')).toHaveText(s.name);
});

test('the calculator prices through the quote and carries the count to the order', async ({
  page,
  request,
}) => {
  const c = await cenik(request);
  const s = c.sides.bordel[0];
  await page.goto(`sluzby/${s.id}/`);
  await page.locator('[data-step="1"]').click();
  await page.locator('[data-step="1"]').click();
  await expect(page.locator('#celkem')).toHaveText(kc(s.price * 3));
  await expect(page.locator('#objednat-odkaz')).toHaveAttribute(
    'href',
    new RegExp(`\\?o=${s.id}:3#objednavka$`),
  );
  await expect(page.locator('[data-cta="hero"]')).toHaveAttribute('href', new RegExp(`${s.id}:3`));
  await page.locator('[data-step="-1"]').click();
  // Typing over the selection gives what was typed: the field is never rewritten mid-typing.
  const field = page.locator('#pocet');
  await field.selectText();
  await page.keyboard.type('5');
  await expect(field).toHaveValue('5');
  await expect(page.locator('#celkem')).toHaveText(kc(s.price * 5));
  await field.fill('');
  await expect(field).toHaveValue('');
  await expect(page.locator('#celkem')).toHaveText(kc(s.price));
  await field.blur();
  await expect(field).toHaveValue('1');
  await field.fill('500');
  await expect(field).toHaveValue('500');
  await field.blur();
  await expect(field).toHaveValue('99');
  await page.locator('#pocet').fill('2');
  await page.locator('#objednat-odkaz').click();
  await expect(page.locator(`[data-line="${s.id}"] [data-qty]`)).toHaveText('2');
});

test('a bundle calculator orders one of each and shows its discount', async ({ page, request }) => {
  const c = await cenik(request);
  const b = c.bundles[0];
  await page.goto(`sluzby/${b.id}/`);
  await page.locator('[data-step="1"]').click();
  await expect(page.locator('#celkem')).toHaveText(kc(b.price * 2));
  await expect(page.locator('#sleva')).toHaveText(`\u2212${kc((b.full - b.price) * 2)}`);
  await page.locator('[data-sticky-order-link]').evaluate((a) => a.click());
  for (const id of b.includes) {
    await expect(page.locator(`[data-line="${id}"] [data-qty]`)).toHaveText('2');
  }
});

test('the chart highlights the pair and a bar opens its service', async ({ page, request }) => {
  const c = await cenik(request);
  const s = c.sides.klid[2];
  await page.addInitScript(() => {
    window.open = (url, target) => {
      window.opened = [url, target];
    };
  });
  await page.goto(`sluzby/${s.id}/`);
  await page.locator('#graf').scrollIntoViewIfNeeded();
  await expect(page.locator('html')).toHaveAttribute('data-chart', 'ready');
  const target = c.sides.bordel[0];
  const [x, y] = await page.locator('#graf').evaluate((el, price) => {
    const chart = window.echarts.getInstanceByDom(el);
    const [px, py] = chart.convertToPixel({ seriesIndex: 0 }, [-price / 2, 0]);
    const box = el.getBoundingClientRect();
    return [box.left + px, box.top + py];
  }, target.price);
  await page.mouse.click(x, y);
  expect(await page.evaluate(() => window.opened)).toEqual([
    expect.stringMatching(new RegExp(`/sluzby/${target.id}/$`)),
    '_self',
  ]);
});

test('the sub-nav follows the reader and a chip opens its tab', async ({ page, request }) => {
  const c = await cenik(request);
  const s = c.sides.klid[0];
  await page.goto(`sluzby/${s.id}/`);
  // The section at the top of the view, as a reader who scrolled to it sees it (the long text
  // above it makes "if needed" stop with the section at the bottom edge, outside the spy band).
  await page.locator('#kalkulacka').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await expect(page.locator('[data-spy-link="kalkulacka"]')).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(page.locator('[data-spy-link="prehled"]')).toHaveAttribute('aria-current', 'false');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('[data-unit-chip]').click();
  await expect(page.locator('#specifikace')).toBeVisible();
  await expect(page.locator('#specifikace')).toContainText(s.unit);
  await page.locator('#tab-faq').click();
  await page.locator('[data-accordion-target="#faq-b-1"]').click();
  await expect(page.locator('#faq-b-1')).toBeVisible();
  await expect(page.locator('[data-related-item]').first()).toBeAttached();
  // The steppers on the page that stays loaded (a navigation drops the browser's coverage).
  await page.locator('[data-step="1"]').click();
  await expect(page.locator('#celkem')).toHaveText(kc(s.price * 2));
});

test('the premium service leads to its leaflet', async ({ page, request }) => {
  const c = await cenik(request);
  await page.goto(`sluzby/${c.premium.id}/`);
  await page.locator('[data-leaflet]').click();
  await expect(page).toHaveURL(new RegExp(`/${c.premium.page}/$`));
  await expect(page.locator('h1')).toHaveText(c.premium.name);
});

test('the index lists every page and its search lives in the URL', async ({ page, request }) => {
  const c = await cenik(request);
  const total = pageIds(c).length;
  await page.goto('sluzby/');
  await expect(page.locator('h1')).toContainText('znojemské vánoční trhy');
  await expect(page.locator('[data-card]')).toHaveCount(total);
  await expect(page.locator('#nalezeno')).toHaveText(`${total} z ${total}`);
  await checkSocial(page, request);
  expect(await meta(page, 'og:type')).toBe('website');
  const s = c.services.find((x) => x.id === 'svarakovy-somelier');
  await page.locator('#hledat').fill('svarak');
  await expect(page.locator(`[data-card="${s.id}"]`)).toBeVisible();
  await expect(page).toHaveURL(/\?q=svarak$/);
  await page.locator('#hledat').fill('zzz');
  await expect(page.locator('#nic')).toBeVisible();
  await expect(page.locator('[data-group="bordel"]')).toBeHidden();
  await page.goto('sluzby/?q=klid');
  await expect(page.locator('#hledat')).toHaveValue('klid');
  await page.locator('#hledat').fill('');
  await expect(page).toHaveURL(/\/sluzby\/$/);
  for (const key of ['bordel', 'klid', 'balicky', 'klasika', 'advent', 'noc']) {
    await expect(page.locator(`[data-group-link="${key}"]`)).toBeVisible();
  }
});

test('every page of the site carries the social tags; others get the default card', async ({
  page,
  request,
}) => {
  for (const path of ['', 'api/', 'projekt/', `${(await cenik(request)).premium.page}/`]) {
    await page.goto(path);
    await checkSocial(page, request);
    expect(await meta(page, 'og:type')).toBe('website');
    expect(await meta(page, 'og:image')).toMatch(/\/og\/default\.png$/);
  }
});

test('the sitemap lists every service page and group', async ({ request }) => {
  const c = await cenik(request);
  const xml = await (await request.get('sitemap.xml')).text();
  for (const id of pageIds(c)) expect(xml).toContain(`/sluzby/${id}/</loc>`);
  for (const path of ['sluzby/', 'sluzby/bordel/', 'sluzby/klid/', 'sluzby/druh/advent/']) {
    expect(xml).toContain(`/${path}</loc>`);
  }
});

test('the fat footer names every service, the specials, the project and the technologies', async ({
  page,
  request,
}) => {
  const c = await cenik(request);
  await page.goto('sluzby/');
  const hrefs = async (column) =>
    page
      .locator(`[data-footer-column="${column}"] li a`)
      .evaluateAll((as) => as.map((a) => new URL(a.href).pathname));
  for (const side of ['bordel', 'klid']) {
    expect(await hrefs(side)).toEqual(
      c.sides[side].map((s) => `/znojemska-trzni-ochrana/sluzby/${s.id}/`),
    );
  }
  expect(await hrefs('specialy')).toContain(`/znojemska-trzni-ochrana/${c.premium.page}/`);
  expect(await hrefs('projekt')).toContain('/znojemska-trzni-ochrana/sitemap.xml');
  expect(await hrefs('technologie')).toEqual(
    ['', 'majordomus/', 'algoglyph/', 'prismatic/'].map(
      (p) => `/znojemska-trzni-ochrana/technologie/${p}`,
    ),
  );
  // Every footer link on a sample of page kinds answers: the landing, a service page, the
  // showcase and the technology section.
  const answered = new Set();
  for (const path of ['', `sluzby/${c.sides.klid[0].id}/`, 'vitrina/', 'technologie/']) {
    await page.goto(path);
    const links = await page
      .locator('footer a[href]')
      .evaluateAll((as) => as.map((a) => a.href.split('#')[0]));
    expect(links.length, path).toBeGreaterThan(20);
    for (const href of links.filter((h) => !h.startsWith('https://github.com/'))) {
      if (answered.has(href)) continue;
      expect((await request.get(href)).status(), `${path}: ${href}`).toBe(200);
      answered.add(href);
    }
  }
  await page.goto('sluzby/');
  await expect(page.locator('footer')).toContainText(c.meta.motto);
  await page.locator('[data-back-to-top]').click();
  await expect(page).toHaveURL(/#top$/);
  await expect(page.locator('nav a[aria-current="page"]').first()).toHaveText('Služby');
});

test('at 1280px Tab never stops inside the closed contents drawer', async ({ page, request }) => {
  const c = await cenik(request);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`sluzby/${c.sides.klid[0].id}/`);
  await expect(page.locator('[data-toc-drawer]')).toHaveJSProperty('inert', true);
  const stops = await page.locator('[data-toc-drawer] a, [data-toc-drawer] button').count();
  expect(stops).toBeGreaterThan(0);
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press('Tab');
    const inside = await page
      .locator('[data-toc-drawer]')
      .evaluate((d) => d.contains(document.activeElement));
    expect(inside, `Tab ${i + 1}`).toBe(false);
  }
});

test.describe('on a phone', () => {
  test('at 390px a service page does not overflow, orders from the bar and opens its contents', async ({
    page,
    request,
  }) => {
    const c = await cenik(request);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const id of [c.sides.bordel[0].id, c.bundles[0].id]) {
      await page.goto(`sluzby/${id}/`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        390,
      );
      await expect(page.locator('[data-sticky-order]')).toBeVisible();
    }
    const drawer = page.locator('[data-toc-drawer]');
    await page.locator('[data-toc-toggle]').click();
    await expect(drawer).toBeInViewport();
    // Opening puts focus inside; the close button returns it to the toggle.
    await expect.poll(() => drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await drawer.locator('[data-drawer-hide]').first().click();
    await expect(page.locator('[data-toc-toggle]')).toBeFocused();
    await expect(drawer).toHaveJSProperty('inert', true);
    // At the footer the order bar steps aside: its last row is clickable, the bar is inert.
    await page.locator('[data-footer]').evaluate((f) => f.scrollIntoView({ block: 'end' }));
    const bar = page.locator('[data-sticky-order]');
    await expect(bar).toHaveJSProperty('inert', true);
    await expect
      .poll(() =>
        page.locator('[data-back-to-top]').evaluate((a) => {
          const r = a.getBoundingClientRect();
          return a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }),
      )
      .toBe(true);
    await page.goto('sluzby/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  });

  test('at 360px the navbar stays one row and no page overflows', async ({ page, request }) => {
    const c = await cenik(request);
    await page.setViewportSize({ width: 360, height: 740 });
    // The leaflet's own layout (templates/leaflet.html) is checked by its spec; its navbar here.
    for (const path of ['', 'sluzby/', `sluzby/${c.premium.id}/`, `${c.premium.page}/`]) {
      await page.goto(path);
      const tops = await page
        .locator('nav a[href]:first-child, #theme-toggle, [data-collapse-toggle="navbar-main"]')
        .evaluateAll((els) =>
          els.slice(0, 3).map((el) => Math.round(el.getBoundingClientRect().top)),
        );
      expect(Math.max(...tops) - Math.min(...tops), `${path}: one row`).toBeLessThan(12);
      const height = await page
        .locator('nav')
        .first()
        .evaluate((el) => el.offsetHeight);
      expect(height, `${path}: navbar height`).toBeLessThan(80);
      if (path === `${c.premium.page}/`) continue;
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        path,
      ).toBeLessThanOrEqual(360);
    }
  });
});

// Every page of the sitemap, as a crawler reads it: one og:title, one og:description, and the
// site's name never twice in a title.
test('every page has exactly one social title, and none repeats the site name', async ({
  request,
}) => {
  const c = await cenik(request);
  const xml = await (await request.get('sitemap.xml')).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs.length).toBeGreaterThan(30);
  const site = locs.reduce((a, b) => (a.length <= b.length ? a : b)); // the home page
  for (const loc of locs) {
    const html = await (await request.get(loc.slice(site.length))).text();
    for (const prop of ['og:title', 'og:description', 'og:image', 'og:url']) {
      const n = html.split(`property="${prop}"`).length - 1;
      expect(n, `${prop} on ${loc}`).toBe(1);
    }
    const title = /property="og:title" content="([^"]*)"/.exec(html)[1];
    expect(title.split(c.meta.name).length - 1, `${loc}: ${title}`).toBeLessThanOrEqual(1);
  }
});
