// The service pages (templates/sluzba.html) and the service index (templates/sluzby.html): the
// calculator (prices through quote.mjs), the price ladder chart (viz.mjs ecInit), the scroll spy
// of the sub-nav, links that open a tab, and the index search, its query in the URL (?q=).
import { MAX_QTY, formatKc, formatOrder, quote } from './quote.mjs';
import { chartOption } from './chart-option.mjs';
import { ecInit } from './viz.mjs';
import { isDark, mergeQuery } from './site.mjs';

const json = (id) => JSON.parse(document.getElementById(id).textContent);
const $ = (id) => document.getElementById(id);

// n units of the page's service, or n of each service a bundle includes.
const unitsOrder = (page, n) =>
  Object.fromEntries((page.includes.length ? page.includes : [page.id]).map((id) => [id, n]));

function initCalculator(cenik, page) {
  const input = $('pocet');
  const base = $('objednat-odkaz').dataset.base;
  const render = () => {
    const n = Math.min(MAX_QTY, Math.max(1, Number.parseInt(input.value, 10) || 1));
    input.value = String(n);
    const order = unitsOrder(page, n);
    const q = quote(cenik, order);
    $('mezisoucet').textContent = formatKc(q.gross);
    $('sleva').textContent = formatKc(-q.discount);
    $('celkem').textContent = formatKc(q.total);
    const href = `${base}?o=${formatOrder(order)}#objednavka`;
    for (const a of document.querySelectorAll('[data-sluzba] a[href*="?o="]')) a.href = href;
  };
  for (const button of document.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => {
      input.value = String(Number(input.value) + Number(button.dataset.step));
      render();
    });
  }
  input.addEventListener('input', render);
  render();
}

// The price ladder of both sides with this page's pair in full colour; a bar opens its service.
function initChart(cenik, page) {
  const el = $('graf');
  const chart = ecInit(el);
  if (!chart) return;
  const pair = new Set([page.pair.bordel.id, page.pair.klid.id]);
  const option = chartOption({ cenik, theme: isDark() ? 'dark' : 'light' });
  for (const series of option.series) {
    series.data = series.data.map((d) => ({
      ...d,
      itemStyle: { opacity: pair.has(d.id) ? 1 : 0.28 },
    }));
  }
  chart.setOption(option);
  const open = (id) => id && window.open(`${el.dataset.base}sluzby/${id}/`, '_self');
  chart.on('click', (p) => open(p.data.id));
  document.documentElement.dataset.chart = 'ready';
}

// The sub-nav marks the section in the middle of the viewport.
function initSpy() {
  const links = new Map(
    [...document.querySelectorAll('[data-spy-link]')].map((a) => [a.dataset.spyLink, a]),
  );
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const [id, a] of links) a.setAttribute('aria-current', String(id === entry.target.id));
      }
    },
    { rootMargin: '-40% 0px -55% 0px' },
  );
  for (const id of links.keys()) observer.observe($(id));
}

// A link to a tab's content (the unit chip, the unit fact) first opens that tab.
function initTabLinks() {
  for (const a of document.querySelectorAll('[data-open-tab]')) {
    a.addEventListener('click', () => $(a.dataset.openTab).click());
  }
}

// Diacritics and case do not matter to the search: "svarak" finds "Svařákový someliér".
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function initSearch() {
  const input = $('hledat');
  const cards = [...document.querySelectorAll('[data-card]')];
  const apply = () => {
    const query = input.value.trim();
    let shown = 0;
    for (const card of cards) {
      const hit = fold(card.dataset.name).includes(fold(query));
      card.style.display = hit ? '' : 'none';
      shown += Number(hit);
    }
    for (const group of document.querySelectorAll('[data-group]')) {
      const visible = [...group.querySelectorAll('[data-card]')].some((c) => !c.style.display);
      group.style.display = visible ? '' : 'none';
    }
    $('nalezeno').textContent = `${shown} z ${cards.length}`;
    $('nic').classList.toggle('hidden', shown > 0);
    mergeQuery({ q: query });
  };
  input.value = new URLSearchParams(window.location.search).get('q') ?? '';
  input.addEventListener('input', apply);
  apply();
}

if ($('sluzba-data')) {
  const cenik = json('cenik-data');
  const page = json('sluzba-data');
  initCalculator(cenik, page);
  initChart(cenik, page);
  initSpy();
  initTabLinks();
}
if ($('hledat')) initSearch();
