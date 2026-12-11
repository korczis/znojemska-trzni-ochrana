// The landing page: the order calculator over the price tables and the tug-of-war chart.
// The order (?o=), the chart metric (?m=) and the maximized chart (?max=1) live in the URL.
import {
  balanceOrder,
  formatKc,
  formatOrder,
  inquiryText,
  parseOrder,
  quote,
  setQty,
} from './quote.mjs';
import { chartOption, METRICS } from './chart-option.mjs';
import { ecInit, frame } from './viz.mjs';
import { isDark, mergeQuery } from './site.mjs';

const cenik = JSON.parse(document.getElementById('cenik-data').textContent);
const ids = new Set(cenik.services.map((s) => s.id));
const params = new URLSearchParams(window.location.search);
const state = {
  order: parseOrder(params.get('o'), ids),
  metric: Object.hasOwn(METRICS, params.get('m')) ? params.get('m') : 'cena',
  chart: null,
};

const $ = (id) => document.getElementById(id);
const esc = (text) => String(text).replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
const pct = (x) => `${Math.round(x * 100)} %`;

function lineRow(line) {
  const id = esc(line.id);
  const name = esc(line.name);
  const dot = `inline-block w-2 h-2 mr-1 rounded-full side-dot-${line.side}`;
  const unit = `${formatKc(line.price)} / ${esc(line.unit)}`;
  return `<tr class="border-b border-gray-200 dark:border-gray-700" data-line="${id}">
    <th scope="row" class="py-2 pr-2 font-medium text-gray-900 dark:text-white">
      <span class="${dot}"></span>${name}
      <span class="block text-xs font-normal text-gray-500 dark:text-gray-400">${unit}</span>
    </th>
    <td class="py-2 whitespace-nowrap">
      <button type="button" data-dec="${id}" aria-label="Ubrat ${name}" class="qty-btn">−</button>
      <span class="inline-block w-6 text-center tabular-nums" data-qty>${line.qty}</span>
      <button type="button" data-inc="${id}" aria-label="Přidat ${name}" class="qty-btn">+</button>
    </td>
    <td class="py-2 text-right tabular-nums whitespace-nowrap">${formatKc(line.amount)}</td>
  </tr>`;
}

function bundleRow(bundle) {
  return `<tr data-bundle="${esc(bundle.id)}" class="text-green-700 dark:text-green-400">
    <th scope="row" class="py-2 pr-2 font-medium">${esc(bundle.name)} ×${bundle.count}</th>
    <td></td>
    <td class="py-2 text-right tabular-nums whitespace-nowrap">${formatKc(-bundle.discount)}</td>
  </tr>`;
}

function renderOrder() {
  const q = quote(cenik, state.order);
  $('order-lines').innerHTML = q.lines.map(lineRow).join('') + q.bundles.map(bundleRow).join('');
  $('order-empty').classList.toggle('hidden', q.lines.length > 0);
  $('order-gross').textContent = formatKc(q.gross);
  $('order-discount').textContent = formatKc(-q.discount);
  $('order-total').textContent = formatKc(q.total);
  $('balance-bordel').style.width = pct(q.share);
  $('balance-klid').style.width = pct(1 - q.share);
  $('balance-share').textContent = `${pct(q.share)} bordel · ${pct(1 - q.share)} klid`;
  $('balance-label').textContent = q.verdict.label;
  $('balance-label').dataset.verdict = q.verdict.key;
  for (const el of document.querySelectorAll('[data-add]')) {
    const qty = state.order[el.dataset.add] ?? 0;
    el.querySelector('[data-count]').textContent = qty ? `×${qty}` : '';
  }
  mergeQuery({ o: formatOrder(state.order) });
  $('order-link').value = window.location.href;
  renderInquiry();
}

// "Poptat vystoupení": with a contact address (zola.toml extra.contact_email) a mailto with the
// inquiry prefilled; without one it selects the shareable link beside its "kontakt doplníme".
const poptat = document.querySelector('[data-poptat]');
function renderInquiry() {
  if (!poptat.dataset.contact) return;
  const subject = encodeURIComponent(`Nezávazná poptávka: ${cenik.meta.name}`);
  const body = encodeURIComponent(inquiryText(cenik, state.order, window.location.href));
  poptat.href = `mailto:${poptat.dataset.contact}?subject=${subject}&body=${body}`;
}
if (!poptat.dataset.contact) {
  poptat.addEventListener('click', () => {
    $('order-link').focus();
    $('order-link').select();
    document.querySelector('[data-kontakt-pozdeji]').dataset.shown = 'true';
  });
}

// The page's chart is richer than the README figure built from the same option: a bar in
// focus dims the rest, and the tooltip (enterable, so its link can be clicked) leads to the
// service's own page.
const byId = new Map(cenik.services.map((s) => [s.id, s]));
function enrich(option) {
  return {
    ...option,
    tooltip: {
      trigger: 'item',
      enterable: true,
      confine: true,
      formatter: (p) => {
        const s = byId.get(p.data.id);
        if (!s) return '';
        return `<strong>${esc(s.name)}</strong><br>${formatKc(Math.abs(p.value))}<br><a href="sluzby/${esc(s.id)}/" data-tooltip-link class="underline">Detail služby &rarr;</a>`;
      },
    },
    series: option.series.map((serie) => ({
      ...serie,
      emphasis: { focus: 'self', label: { fontWeight: 'bold' } },
      blur: { itemStyle: { opacity: 0.25 } },
    })),
  };
}

function renderChart() {
  for (const el of document.querySelectorAll('[data-metric]')) {
    el.setAttribute('aria-pressed', String(el.dataset.metric === state.metric));
  }
  $('chart-caption').textContent = METRICS[state.metric];
  state.chart?.setOption(
    enrich(
      chartOption({
        cenik,
        order: state.order,
        metric: state.metric,
        theme: isDark() ? 'dark' : 'light',
        width: $('chart').clientWidth,
      }),
    ),
    { notMerge: true },
  );
}

function change(order) {
  state.order = order;
  renderOrder();
  renderChart();
}

const add = (id, delta) => change(setQty(state.order, id, (state.order[id] ?? 0) + delta));

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-add],[data-inc],[data-dec],[data-metric]');
  if (!target) return;
  const { dataset: d } = target;
  if (d.metric) {
    state.metric = d.metric;
    mergeQuery({ m: d.metric === 'cena' ? '' : d.metric });
    renderChart();
  } else {
    add(d.add ?? d.inc ?? d.dec, d.dec ? -1 : 1);
  }
});
$('order-balance').addEventListener('click', () => change(balanceOrder(cenik, state.order)));
$('order-clear').addEventListener('click', () => change({}));
document.addEventListener('theme-change', renderChart);

const chartFrame = frame($('chart-frame'), {
  onChange: (on) => mergeQuery({ max: on ? '1' : '' }),
});
if (params.get('max') === '1') chartFrame.apply(true);

renderOrder();
// Init when the box has its width (setTimeout, never rAF: echarts-viz-layer), then settle.
setTimeout(() => {
  state.chart = ecInit($('chart'));
  state.chart.on('click', (p) => p.data.id && add(p.data.id, 1));
  renderChart();
  document.documentElement.dataset.chart = 'ready';
}, 30);
setTimeout(() => state.chart?.resize(), 300);
