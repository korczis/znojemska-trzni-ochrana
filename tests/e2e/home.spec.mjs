// @feature cenik
// The landing as a product page: the mirrored hero, the side switcher (?strana=), the service
// tour, the bento, how a performance goes, the CTAs, the inquiry, the FAQ, the scroll spy, the mobile CTA bar, the
// chart's linked tooltip and the JSON-LD. Every page the landing links to is fetched.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, cenik } from './fixtures.mjs';
import { ROOT, tempRepo } from '../unit/helpers.mjs';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const indicator = (page) =>
  page.locator('#prehlidka [data-carousel-slide-to][aria-current="true"]');
const tourReady = (page) =>
  expect(page.locator('#prehlidka')).toHaveAttribute('data-ready', 'true');

test.describe('desktop 1440', () => {
  test.use({ viewport: DESKTOP });

  test('the hero is mirrored, every stat and side leads to its page', async ({ page, request }) => {
    const c = await cenik(request);
    await page.goto('');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toContainText(c.meta.name);
    await expect(page.locator('h1')).toContainText('znojemské adventní trhy');
    const bordel = await page.locator('[data-side-link="bordel"]').boundingBox();
    const vest = await page.locator('[data-hero-illustration]').boundingBox();
    const klid = await page.locator('[data-side-link="klid"]').boundingBox();
    expect(bordel.x + bordel.width).toBeLessThan(vest.x);
    expect(klid.x).toBeGreaterThan(vest.x + vest.width);
    // Symmetric about the seam of the vest, to the pixel.
    const seam = vest.x + vest.width / 2;
    expect(Math.abs(seam - bordel.x - (klid.x + klid.width - seam))).toBeLessThan(2);
    for (const side of ['bordel', 'klid']) {
      await expect(page.locator(`[data-side-link="${side}"]`)).toHaveAttribute(
        'href',
        new RegExp(`/sluzby/${side}/$`),
      );
      await expect(page.locator(`[data-count-link="${side}"]`)).toHaveText(
        `${c.counts[side]}× ${c.labels.sides[side].label.toLowerCase()}`,
      );
    }
    await expect(page.locator('[data-cta="hero"]')).toHaveAttribute('href', '#objednavka');
    await expect(page.locator('[data-cta="hero-sluzby"]')).toHaveAttribute('href', /\/sluzby\/$/);
    await page.locator('[data-balance-teaser]').hover();
    await expect(page.locator('#teaser-tip')).toBeVisible();
    await page.locator('[data-cta="hero"]').click();
    await expect(page).toHaveURL(/#objednavka$/);
  });

  test('the side switcher highlights a side, keeps it in the URL and restores it', async ({
    page,
  }) => {
    await page.goto('?strana=nic');
    await expect(page.locator('[data-strana=""]').first()).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#hero [data-strana="klid"]').click();
    await expect(page).toHaveURL(/\?strana=klid$/);
    await expect(page.locator('#cenik')).toBeInViewport();
    await expect(page.locator('[data-side="klid"]')).toHaveClass(/strana-on/);
    await expect(page.locator('[data-side="bordel"]')).toHaveClass(/strana-dim/);
    // Desktop dims the other side, it never hides it.
    await expect(page.locator('[data-side="bordel"]')).toBeVisible();
    for (const b of await page.locator('[data-strana="klid"]').all()) {
      await expect(b).toHaveAttribute('aria-pressed', 'true');
    }
    await page.reload();
    await expect(page.locator('[data-side="klid"]')).toHaveClass(/strana-on/);
    await page.locator('#cenik [data-strana=""]').click();
    await expect(page).not.toHaveURL(/strana=/);
    await expect(page.locator('[data-side="bordel"]')).not.toHaveClass(/strana-dim/);
  });

  test('every name, price, side, count and kind in the price list is a link', async ({
    page,
    request,
  }) => {
    const c = await cenik(request);
    await page.goto('');
    for (const s of c.services) {
      const row = page.locator(`[data-side="${s.side}"] [data-service="${s.id}"]`);
      const href = new RegExp(`/sluzby/${s.id}/$`);
      await expect(row.locator('[data-service-link]')).toHaveAttribute('href', href);
      await expect(row.locator('[data-service-link]')).toHaveText(s.name);
      await expect(row.locator('[data-price-link]')).toHaveAttribute('href', href);
      await expect(row.locator('[data-kind-link]')).toHaveAttribute(
        'href',
        new RegExp(`/sluzby/druh/${s.kind}/$`),
      );
    }
    for (const side of ['bordel', 'klid']) {
      await expect(page.locator(`[data-side="${side}"] [data-side-heading]`)).toHaveAttribute(
        'href',
        new RegExp(`/sluzby/${side}/$`),
      );
    }
    // Klid mirrors bordel: its + buttons sit on the outer (left) edge.
    const klidRow = page.locator('[data-side="klid"] [data-service]').first();
    const add = await klidRow.locator('[data-add]').boundingBox();
    const name = await klidRow.locator('[data-service-link]').boundingBox();
    expect(add.x).toBeLessThan(name.x);
    await page.locator('[data-side="klid"] [data-side-count]').hover();
    await expect(page.locator('#pocet-klid')).toBeVisible();
  });

  test('the bento: every tile is a full link with a visible focus ring', async ({ page }) => {
    await page.goto('');
    const expected = {
      cenik: /#cenik$/,
      objednavka: /#objednavka$/,
      dorovnani: /#objednavka$/,
      premium: /\/rozsviceni-s-pompou\/$/,
      api: /\/api\/$/,
      pretahovana: /#pretahovana$/,
      matice: /\/projekt\/$/,
      vitrina: /\/vitrina\/$/,
      technologie: /\/technologie\/$/,
    };
    await expect(page.locator('[data-bento] a[data-tile]')).toHaveCount(
      Object.keys(expected).length,
    );
    for (const [tile, href] of Object.entries(expected)) {
      await expect(page.locator(`[data-tile="${tile}"]`)).toHaveAttribute('href', href);
    }
    // A keyboard Tab draws the 4px focus-visible ring; the resting tile has only its shadow.
    const tile = page.locator('[data-tile="api"]');
    const resting = await tile.evaluate((el) => getComputedStyle(el).boxShadow);
    expect(resting).not.toMatch(/0px 0px 0px 4px/);
    await tile.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(tile).toBeFocused();
    expect(await tile.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    // The tile's transition animates the ring in: poll until it is drawn whole.
    await expect
      .poll(() => tile.evaluate((el) => getComputedStyle(el).boxShadow))
      .toMatch(/0px 0px 0px 4px/);
  });

  test('the service tour plays, pauses, and answers buttons and arrow keys', async ({
    page,
    request,
  }) => {
    const c = await cenik(request);
    await page.goto('');
    await tourReady(page);
    const slides = page.locator('#prehlidka [data-carousel-item]');
    await expect(slides).toHaveCount(c.services.length);
    for (const s of c.services) {
      const slide = page.locator(`#prehlidka [data-slide="${s.id}"]`);
      await expect(slide.locator('img')).toHaveAttribute(
        'src',
        new RegExp(`/ilustrace/${s.id}\\.svg$`),
      );
      await expect(slide.locator('[data-slide-link]')).toHaveAttribute(
        'href',
        new RegExp(`/sluzby/${s.id}/$`),
      );
    }
    const toggle = page.locator('[data-carousel-toggle]');
    await expect(page.locator('#prehlidka')).toHaveAttribute('data-playing', 'true');
    await toggle.click();
    await expect(page.locator('#prehlidka')).toHaveAttribute('data-playing', 'false');
    await expect(toggle).toHaveText('Přehrát');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#prehlidka [data-carousel-slide-to="0"]').click();
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '0');
    await page.locator('[data-carousel-next]').click();
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '1');
    await page.locator('#prehlidka').focus();
    await page.keyboard.press('ArrowRight');
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '2');
    await page.keyboard.press('ArrowLeft');
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '1');
    await page.keyboard.press('Home');
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '1');
    await toggle.click();
    await expect(page.locator('#prehlidka')).toHaveAttribute('data-playing', 'true');
  });

  test('a paused tour stays paused after next, and only the slide in view takes focus', async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto('');
    await tourReady(page);
    const tour = page.locator('#prehlidka');
    await page.locator('[data-carousel-toggle]').click();
    await expect(tour).toHaveAttribute('data-playing', 'false');
    await page.locator('#prehlidka [data-carousel-slide-to="0"]').click();
    await page.locator('[data-carousel-next]').click();
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '1');
    const interval = Number(await tour.getAttribute('data-carousel-interval'));
    await page.clock.runFor(interval * 3);
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '1');
    // Every slide but the active one is inert, so Tab never lands off-screen.
    const live = await page
      .locator('#prehlidka [data-carousel-item]')
      .evaluateAll((els) => els.filter((el) => !el.inert).map((el) => el.dataset.slide));
    const active = await page
      .locator('#prehlidka [data-carousel-item]')
      .nth(1)
      .getAttribute('data-slide');
    expect(live).toEqual([active]);
    // Playing again moves on with the clock.
    await page.locator('[data-carousel-toggle]').click();
    await page.clock.runFor(interval + 100);
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '2');
  });

  test('every page the landing links to answers, and every tour image loads', async ({
    page,
    request,
    baseURL,
  }) => {
    await page.goto('');
    const site = new URL(baseURL).href;
    const hrefs = await page
      .locator('a[href]')
      .evaluateAll((as) => as.map((a) => a.href.split('#')[0]));
    const targets = [...new Set(hrefs.filter((h) => h.startsWith(site)))];
    for (const path of ['sluzby/', 'vitrina/', 'technologie/']) {
      expect(targets, path).toContain(`${site}${path}`);
    }
    for (const href of targets) expect((await request.get(href)).status(), href).toBe(200);
    const images = await page
      .locator('#prehlidka img')
      .evaluateAll((imgs) => imgs.map((i) => i.src));
    expect(images.length).toBeGreaterThan(10);
    for (const src of images) {
      const res = await request.get(src);
      expect(res.status(), src).toBe(200);
      expect(res.headers()['content-type'], src).toMatch(/image\/svg/);
    }
    // The slide in view shows its picture, decoded.
    await page.locator('#prehlidka').scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        page
          .locator('#prehlidka [data-carousel-item]')
          .first()
          .locator('img')
          .evaluate((i) => i.complete && i.naturalWidth > 0),
      )
      .toBe(true);
  });

  test('reduced motion: the tour stands still and the teaser does not pull', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('');
    await tourReady(page);
    await expect(page.locator('#prehlidka')).toHaveAttribute('data-playing', 'false');
    await expect(page.locator('[data-carousel-toggle]')).toHaveText('Přehrát');
    const animation = await page
      .locator('[data-teaser-bar]')
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toBe('none');
    await page.locator('#hero [data-strana="bordel"]').click();
    await expect(page.locator('#cenik')).toBeInViewport();
  });

  test('the sub-nav follows the section in view', async ({ page }) => {
    await page.goto('');
    const spy = page.locator('[data-spy]');
    await expect(spy).toBeVisible();
    for (const id of ['funkce', 'reference', 'otazky']) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      await page.evaluate((target) => {
        const el = document.getElementById(target);
        window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 200);
      }, id);
      await expect(spy.locator(`a[href="#${id}"]`)).toHaveAttribute('aria-current', 'true');
    }
    await expect(spy.locator('a[aria-current="true"]')).toHaveCount(1);
  });

  // The other state of zola.toml's contact: a scratch copy with an address, built by the same
  // prebuild and Zola, its landing served in place of the real one (the scripts and the data
  // stay the site's). Production serves the state that is configured, the empty one.
  test('the inquiry with a contact address is a prefilled mailto', async ({
    page,
    request,
    baseURL,
  }) => {
    test.skip(!baseURL.startsWith('http://127.0.0.1'), 'built from a scratch copy, locally');
    const c = await cenik(request);
    const root = tempRepo();
    const toml = join(root, 'zola.toml');
    writeFileSync(
      toml,
      readFileSync(toml, 'utf8').replace(
        'contact_email = ""',
        'contact_email = "poptavka@example.org"',
      ),
    );
    const env = { ...process.env, GITHUB_SHA: '0'.repeat(40) };
    execFileSync(process.execPath, [join(ROOT, 'scripts/prebuild.mjs'), '--root', root], { env });
    execFileSync('zola', ['build', '--output-dir', join(root, 'out')], {
      cwd: root,
      stdio: 'ignore',
    });
    const html = readFileSync(join(root, 'out/index.html'), 'utf8');
    await page.route(
      (url) => url.pathname === new URL(baseURL).pathname,
      (route) => route.fulfill({ contentType: 'text/html', body: html }),
    );
    const [a, b] = [c.sides.bordel[0], c.sides.klid[0]];
    await page.goto(`?o=${a.id}:2,${b.id}:1`);
    const poptat = page.locator('[data-poptat]');
    await expect(poptat).toHaveText('Poptat vystoupení e-mailem');
    await expect(page.locator('[data-kontakt-pozdeji]')).toHaveCount(0);
    const href = await poptat.getAttribute('href');
    const mail = new URL(href);
    expect(mail.protocol).toBe('mailto:');
    expect(mail.pathname).toBe('poptavka@example.org');
    const body = new URLSearchParams(mail.search).get('body');
    expect(new URLSearchParams(mail.search).get('subject')).toBe(
      `Nezávazná poptávka: ${c.meta.name}`,
    );
    expect(body).toContain(`- ${a.name} ×2`);
    expect(body).toContain(`- ${b.name} ×1`);
    expect(body).toContain('Celkem orientačně:');
    expect(body).toContain(`Odkaz na poptávku: ${page.url()}`);
    // A change of the inquiry rewrites the mail.
    await page.locator(`[data-inc="${b.id}"]`).click();
    await expect(poptat).toHaveAttribute('href', new RegExp(encodeURIComponent(`${b.name} ×2`)));
  });

  test('how a performance goes: four steps, each a link, no testimonials', async ({ page }) => {
    await page.goto('');
    const how = page.locator('[data-jak-probiha]');
    await expect(how.locator('h2')).toHaveText('Jak probíhá vystoupení');
    await expect(how).toContainText('s jeho souhlasem');
    const steps = how.locator('[data-how-step] a');
    await expect(steps).toHaveCount(4);
    for (const a of await steps.all()) await expect(a).toHaveAttribute('href', /\S/);
    await expect(page.locator('[data-reference], blockquote')).toHaveCount(0);
    await steps.first().click();
    await expect(page).toHaveURL(/#objednavka$/);
  });

  test('the inquiry: no contact yet, so Poptat selects the link and says it is coming', async ({
    page,
    request,
  }) => {
    const c = await cenik(request);
    await page.goto(`?o=${c.sides.bordel[0].id}:1`);
    await expect(page.locator('#objednavka h2').first()).toHaveText('Nezávazná poptávka');
    const poptat = page.locator('[data-poptat]');
    await expect(poptat).toHaveText('Poptat vystoupení');
    await expect(page.locator('[data-kontakt-pozdeji]')).toContainText('Kontakt doplníme');
    await poptat.click();
    await expect(page.locator('#order-link')).toBeFocused();
    expect(await page.locator('#order-link').evaluate((i) => i.selectionEnd > 0)).toBe(true);
    await expect(page.locator('[data-kontakt-pozdeji]')).toHaveAttribute('data-shown', 'true');
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  });

  test('the FAQ opens and closes from the keyboard', async ({ page, request }) => {
    const c = await cenik(request);
    await page.goto('');
    const buttons = page.locator('#faq [data-accordion-target]');
    await expect(buttons).toHaveCount(8);
    await expect(page.locator('#faq')).toContainText(c.premium.name);
    for (const button of await buttons.all()) {
      const panel = page.locator(await button.getAttribute('data-accordion-target'));
      await button.focus();
      await page.keyboard.press('Enter');
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      await expect(panel).toBeVisible();
      await page.keyboard.press('Space');
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(panel).toBeHidden();
    }
    await buttons.last().click();
    await expect(page.locator('#faq a[href$="/technologie/"]')).toBeVisible();
  });

  test('CTAs: hero, mid-page band and the final one before the order', async ({ page }) => {
    await page.goto('');
    for (const cta of ['hero', 'stred', 'konec']) {
      await expect(page.locator(`[data-cta="${cta}"]`)).toHaveAttribute('href', '#objednavka');
    }
    const order = await page.locator('#objednavka').boundingBox();
    const cenikBox = await page.locator('#cenik').boundingBox();
    const middle = await page.locator('[data-cta-band="stred"]').boundingBox();
    const last = await page.locator('[data-cta-band="konec"]').boundingBox();
    expect(middle.y).toBeGreaterThan(cenikBox.y + cenikBox.height);
    expect(last.y).toBeLessThan(order.y);
    // The mobile bar is not part of a wide screen.
    await expect(page.locator('[data-cta-bar]')).toBeHidden();
  });

  test('the chart tooltip leads to the service page', async ({ page, request }) => {
    const c = await cenik(request);
    const first = c.sides.bordel[0];
    await page.goto('');
    await expect(page.locator('html')).toHaveAttribute('data-chart', 'ready');
    await page.evaluate(() => {
      const chart = window.echarts.getInstanceByDom(document.getElementById('chart'));
      chart.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: 0 });
    });
    const link = page.locator('#chart [data-tooltip-link]');
    await expect(link).toHaveAttribute('href', `sluzby/${first.id}/`);
    await expect(page.locator('#chart')).toContainText(first.name);
  });

  test('JSON-LD names the organisation and every service with its page and price', async ({
    page,
    request,
  }) => {
    const c = await cenik(request);
    await page.goto('');
    const ld = JSON.parse(await page.locator('#ld-landing').textContent());
    const [org, list] = ld['@graph'];
    expect(org['@type']).toBe('PerformingGroup');
    expect(org.name).toBe(c.meta.name);
    expect(list.itemListElement).toHaveLength(c.services.length);
    for (const [i, item] of list.itemListElement.entries()) {
      const s = c.services[i];
      expect(item.url).toMatch(new RegExp(`/sluzby/${s.id}/$`));
      expect(item.item.name).toBe(s.name);
      expect(item.item.offers.price).toBe(s.price);
      expect(item.item.offers.priceCurrency).toBe('CZK');
      expect(item.item.offers.description).toMatch(/^Orientační cena/);
      expect(item.item.offers.availability).toBeUndefined();
    }
  });
});

test.describe('phone 390', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test('no horizontal scroll at 360 or 390, and the vest comes first', async ({ page }) => {
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
    }
    const vest = await page.locator('[data-hero-illustration]').boundingBox();
    const bordel = await page.locator('[data-side-link="bordel"]').boundingBox();
    const klid = await page.locator('[data-side-link="klid"]').boundingBox();
    expect(vest.y).toBeLessThan(bordel.y);
    expect(Math.abs(bordel.y - klid.y)).toBeLessThan(2);
    await expect(page.locator('[data-spy]')).toBeHidden();
  });

  test('the switcher shows only the chosen side on a phone', async ({ page }) => {
    await page.goto('?strana=bordel');
    await expect(page.locator('[data-side="bordel"]')).toBeVisible();
    await expect(page.locator('[data-side="klid"]')).toBeHidden();
    await page.locator('#cenik [data-strana="klid"]').click();
    await expect(page.locator('[data-side="bordel"]')).toBeHidden();
    await expect(page.locator('[data-side="klid"]')).toBeVisible();
  });

  test('the CTA bar stays out of the hero and the order panel', async ({ page }) => {
    await page.goto('');
    const bar = page.locator('[data-cta-bar]');
    await expect(bar).toHaveClass(/cta-bar-away/);
    await page.locator('#funkce').scrollIntoViewIfNeeded();
    await expect(bar).not.toHaveClass(/cta-bar-away/);
    await expect(bar).toBeInViewport();
    await expect(bar.locator('[data-cta="lista"]')).toHaveAttribute('href', '#objednavka');
    await page.locator('#order-balance').scrollIntoViewIfNeeded();
    await expect(bar).toHaveClass(/cta-bar-away/);
    await expect(bar).toHaveJSProperty('inert', true);
    // At the footer the bar steps aside: its last row (back to top) takes the click.
    await page.locator('[data-footer]').evaluate((f) => f.scrollIntoView({ block: 'end' }));
    await expect(bar).toHaveClass(/cta-bar-away/);
    await expect
      .poll(() =>
        page.locator('[data-back-to-top]').evaluate((a) => {
          const r = a.getBoundingClientRect();
          return a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }),
      )
      .toBe(true);
  });

  test('the dimmed side keeps its text contrast', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('?strana=klid');
    const dim = page.locator('[data-side="bordel"]');
    await expect(dim).toHaveClass(/strana-dim/);
    expect(await dim.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  });

  test('the tour answers a swipe both ways, and ignores a tap', async ({ page }) => {
    await page.goto('');
    await tourReady(page);
    await page.locator('[data-carousel-toggle]').click();
    await page.locator('#prehlidka [data-carousel-slide-to="0"]').click();
    const swipe = (from, to) =>
      page.locator('#prehlidka').evaluate(
        (el, [a, b]) => {
          const touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 100 });
          el.dispatchEvent(new TouchEvent('touchstart', { changedTouches: [touch(a)] }));
          el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [touch(b)] }));
        },
        [from, to],
      );
    await swipe(300, 100);
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '1');
    await swipe(100, 300);
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '0');
    await swipe(200, 190);
    await expect(indicator(page)).toHaveAttribute('data-carousel-slide-to', '0');
  });
});
