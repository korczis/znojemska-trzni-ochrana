// @feature pretahovana
import { test, expect, cenik } from './fixtures.mjs';

const ready = (page) => expect(page.locator('html')).toHaveAttribute('data-chart', 'ready');

// The pixel of a bar's end, from the chart's own coordinate system.
async function barPoint(page, seriesIndex, rank) {
  return page.locator('#chart').evaluate(
    (el, [series, row]) => {
      el.scrollIntoView({ block: 'center' }); // mouse coordinates are the viewport's
      const chart = window.echarts.getInstanceByDom(el);
      const value = chart.getOption().series[series].data[row].value;
      const [x, y] = chart.convertToPixel({ seriesIndex: series }, [value / 2, row]);
      const box = el.getBoundingClientRect();
      return { x: box.left + x, y: box.top + y };
    },
    [seriesIndex, rank],
  );
}

test('the chart renders, a click on a bar orders it, hover names it', async ({ page, request }) => {
  const c = await cenik(request);
  await page.emulateMedia({ reducedMotion: 'reduce' }); // bars stand still where they are drawn
  await page.goto('');
  await ready(page);
  const box = await page.locator('#chart canvas').first().boundingBox();
  expect(box.width).toBeGreaterThan(200);
  const target = c.sides.klid[1];
  const point = await barPoint(page, 1, 1);
  await page.mouse.move(point.x - 4, point.y);
  await page.mouse.move(point.x, point.y, { steps: 3 });
  await expect(page.locator('#chart')).toContainText(target.name);
  await page.mouse.click(point.x, point.y);
  await expect(page.locator(`[data-line="${target.id}"] [data-qty]`)).toHaveText('1');
});

test('the metric and the maximized frame live in the address', async ({ page }) => {
  await page.goto('');
  await ready(page);
  await page.locator('[data-metric="objednavka"]').click();
  await expect(page).toHaveURL(/m=objednavka/);
  await expect(page.locator('#chart-caption')).toHaveText(/Objednávka/);
  const max = page.locator('[data-frame-max]');
  await max.click();
  await expect(page.locator('#chart-frame')).toHaveClass(/frame-max/);
  await expect(page).toHaveURL(/max=1/);
  await expect(page.locator('nav').first()).toHaveJSProperty('inert', true);
  await page.reload();
  await ready(page);
  await expect(page.locator('#chart-frame')).toHaveClass(/frame-max/);
  await expect(page.locator('[data-metric="objednavka"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#chart-frame')).not.toHaveClass(/frame-max/);
  await expect(max).toBeFocused();
  await expect(page).not.toHaveURL(/max=1/);
  await page.locator('[data-metric="cena"]').click();
  await expect(page).not.toHaveURL(/m=/);
  await max.click();
  await max.click();
  await expect(page.locator('#chart-frame')).not.toHaveClass(/frame-max/);
});

test('the chart follows the theme and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await page.goto('');
  await ready(page);
  await page.locator('#theme-toggle').click();
  const color = await page
    .locator('#chart')
    .evaluate((el) => window.echarts.getInstanceByDom(el).getOption().color[0]);
  expect(color).toBe('#e66767');
  const animated = await page
    .locator('#chart')
    .evaluate((el) => window.echarts.getInstanceByDom(el).getOption().animation);
  expect(animated).toBe(false);
});

// Every bar label stays inside the chart: a long name ends in an ellipsis, the tooltip has it.
async function labelOverflow(page, selector) {
  return page.locator(selector).evaluate((el) => {
    const chart = window.echarts.getInstanceByDom(el);
    const width = chart.getWidth();
    const out = [];
    for (const index of [0, 1]) {
      const data = chart.getModel().getSeriesByIndex(index).getData();
      for (let i = 0; i < data.count(); i += 1) {
        const text = data.getItemGraphicEl(i)?.getTextContent();
        if (!text || !text.style.text) continue;
        const r = text.getBoundingRect().clone();
        r.applyTransform(text.getComputedTransform());
        if (r.x < -1 || r.x + r.width > width + 1) out.push(text.style.text);
      }
    }
    return out;
  });
}

test('at 390px no bar label is clipped, and the tooltip names it whole', async ({
  page,
  request,
}) => {
  const c = await cenik(request);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await ready(page);
  expect(await labelOverflow(page, '#chart')).toEqual([]);
  const longest = [...c.sides.bordel].sort((a, b) => b.name.length - a.name.length)[0];
  const rank = c.sides.bordel.indexOf(longest);
  const point = await barPoint(page, 0, rank);
  await page.mouse.move(point.x + 4, point.y);
  await page.mouse.move(point.x, point.y, { steps: 3 });
  await expect(page.locator('#chart')).toContainText(longest.name);
  await page.goto(`sluzby/${longest.id}/`);
  await expect(page.locator('html')).toHaveAttribute('data-chart', 'ready');
  expect(await labelOverflow(page, '#graf')).toEqual([]);
});
