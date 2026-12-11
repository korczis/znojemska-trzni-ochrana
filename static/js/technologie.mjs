// /technologie/: the rule filter on /majordomus/pravidla/ and the two algorithm steppers under
// /algoglyph/. Every step is computed by static/js/algoritmy.mjs over quote.mjs, the pricing logic
// of the whole site. State lives in the URL: ?q=&puvod=&trida= for the rules; ?start=&ks=&krok=
// for the balance; ?krok= for the sort; ?max=1 for a maximized stepper.
import { formatKc, formatOrder } from './quote.mjs';
import { balanceSteps, insertionSteps } from './algoritmy.mjs';
import { THEMES } from './chart-option.mjs';
import { ecInit, frame } from './viz.mjs';
import { isDark, mergeQuery } from './site.mjs';

const ORIGINS = ['majordomus', 'fleet', 'project'];
const CLASSES = ['blocking', 'advisory'];
// The three kinds of the price list, apart from the red and blue that mean the two sides.
const KIND_COLORS = { klasika: '#6b7280', advent: '#d97706', noc: '#7c3aed' };

export const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const esc = (text) => String(text).replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
const pct = (q) => Math.round(q.share * 1000) / 10;

export function readRules(search) {
  const params = new URLSearchParams(search);
  const pick = (key, allowed) => (allowed.includes(params.get(key)) ? params.get(key) : '');
  return { q: params.get('q') ?? '', puvod: pick('puvod', ORIGINS), trida: pick('trida', CLASSES) };
}

function initRules(root) {
  const input = root.querySelector('[data-rules-q]');
  const buttons = [...root.querySelectorAll('[data-rules-origin]')];
  const select = root.querySelector('[data-rules-class]');
  const rows = [...root.querySelectorAll('tr[data-rule]')];
  let state = readRules(window.location.search);
  const apply = () => {
    input.value = state.q;
    select.value = state.trida;
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(b.dataset.rulesOrigin === state.puvod));
    }
    const q = fold(state.q.trim());
    let count = 0;
    for (const row of rows) {
      const { text, origin } = row.dataset;
      row.hidden = !(
        fold(text).includes(q) &&
        (!state.puvod || origin === state.puvod) &&
        (!state.trida || row.dataset.class === state.trida)
      );
      count += row.hidden ? 0 : 1;
    }
    root.querySelector('[data-rules-empty]').classList.toggle('hidden', count > 0);
    root.querySelector('[data-rules-shown]').textContent = String(count);
  };
  const commit = (changes) => {
    state = { ...state, ...changes };
    apply();
    mergeQuery(state);
  };
  input.addEventListener('input', () => commit({ q: input.value }));
  for (const b of buttons) {
    b.addEventListener('click', () => commit({ puvod: b.dataset.rulesOrigin }));
  }
  select.addEventListener('change', () => commit({ trida: select.value }));
  apply();
}

// The balance: a stacked share of bordel and klid after every step, the 45-55 % band of balance.
function balanceModel(root, cenik, params) {
  const id = root.querySelector('[data-start-id]');
  const qty = root.querySelector('[data-start-qty]');
  if (cenik.services.some((s) => s.id === params.get('start'))) id.value = params.get('start');
  if (/^[1-5]$/.test(params.get('ks') ?? '')) qty.value = params.get('ks');
  const side = (key) => cenik.labels.sides[key].label;
  const verdict = (q) => `${q.verdict.label}, bordel ${pct(q)} %.`;
  return {
    controls: [id, qty],
    steps: () => balanceSteps(cenik, { [id.value]: Number(qty.value) }).steps,
    query: () => ({ start: id.value, ks: qty.value }),
    text: (s) => {
      if (!s.pick) return `Výchozí objednávka za ${formatKc(s.quote.gross)}. ${verdict(s.quote)}`;
      const rule = s.fits
        ? 'Nejdražší služba, která se do rozdílu vejde'
        : 'Do rozdílu se nevejde nic, tedy nejlevnější';
      const pick = `${s.pick.name} (${formatKc(s.pick.price)})`;
      return `${side(s.light)} byl lehčí o ${formatKc(s.gap)}. ${rule}: ${pick}. ${verdict(s.quote)}`;
    },
    item: (s) =>
      `${s.step}. +1 ${esc(s.pick.name)} <span class="text-gray-500 dark:text-gray-400">` +
      `(${side(s.pick.side)}) → bordel ${pct(s.quote)} %</span>`,
    list: (steps) => steps.slice(1),
    current: (s, k) => s.step === k,
    option: (steps, k, c) => ({
      color: [c.bordel, c.klid],
      tooltip: { trigger: 'axis', valueFormatter: (v) => `${v} %` },
      legend: { top: 0, textStyle: { color: c.ink } },
      grid: { left: 48, right: 16, top: 36, bottom: 28 },
      xAxis: {
        type: 'category',
        data: steps.map((s) => (s.step ? `${s.step}` : 'start')),
        axisLabel: { color: c.muted },
      },
      yAxis: { type: 'value', max: 100, axisLabel: { color: c.muted, formatter: '{value} %' } },
      series: [
        {
          name: side('bordel'),
          type: 'bar',
          stack: 'podil',
          data: steps.map((s, i) => (i <= k ? pct(s.quote) : null)),
          markArea: {
            silent: true,
            itemStyle: { color: 'rgba(34, 197, 94, 0.18)' },
            data: [[{ yAxis: 45 }, { yAxis: 55 }]],
          },
        },
        {
          name: side('klid'),
          type: 'bar',
          stack: 'podil',
          data: steps.map((s, i) => (i <= k ? Math.round(1000 - pct(s.quote) * 10) / 10 : null)),
        },
      ],
    }),
  };
}

// The sort: the prices in the order of the current step, coloured by kind; the moved one ringed.
function sortModel(cenik) {
  const raw = JSON.parse(document.getElementById('technologie-data').textContent).raw;
  const byId = new Map(cenik.services.map((s) => [s.id, s]));
  let shown = null;
  return {
    controls: [],
    steps: () => insertionSteps(raw.map((id) => byId.get(id))),
    query: () => ({}),
    text: (s) => {
      if (!s.id) return 'Služby v pořadí, v jakém stojí v data/services.toml.';
      const { name } = byId.get(s.id);
      const moved =
        s.from === s.to
          ? `${name} zůstává na ${s.to + 1}. místě`
          : `${name} se posouvá z ${s.from + 1}. na ${s.to + 1}. místo`;
      return `${moved} (porovnání: ${s.compared}).`;
    },
    item: (id) => {
      const s = byId.get(id);
      const kind = cenik.labels.kinds[s.kind];
      return `${esc(s.name)} <span class="text-gray-500 dark:text-gray-400">· ${kind} · ${formatKc(s.price)}</span>`;
    },
    list: (steps, k) => {
      shown = steps[k];
      return shown.ids;
    },
    current: (id) => id === shown.id,
    option: (steps, k, c) => ({
      tooltip: { trigger: 'item', formatter: (p) => `${p.name}: ${formatKc(p.value)}` },
      grid: { left: 56, right: 16, top: 16, bottom: 16 },
      xAxis: {
        type: 'category',
        data: steps[k].ids.map((id) => byId.get(id).name),
        axisLabel: { show: false },
      },
      yAxis: { type: 'value', axisLabel: { color: c.muted, formatter: '{value} Kč' } },
      series: [
        {
          type: 'bar',
          data: steps[k].ids.map((id) => ({
            value: byId.get(id).price,
            itemStyle: {
              color: KIND_COLORS[byId.get(id).kind],
              borderColor: c.ink,
              borderWidth: id === steps[k].id ? 3 : 0,
            },
          })),
        },
      ],
    }),
  };
}

function initStepper(root) {
  const cenik = JSON.parse(document.getElementById('cenik-data').textContent);
  const params = new URLSearchParams(window.location.search);
  const $ = (selector) => root.querySelector(selector);
  const model =
    root.dataset.stepper === 'balance' ? balanceModel(root, cenik, params) : sortModel(cenik);
  const chart = ecInit($('[data-chart-box]'));
  const play = $('[data-step-play]');
  let steps = [];
  let k = 0;
  let timer = null;

  const stop = () => {
    clearInterval(timer);
    timer = null;
    play.setAttribute('aria-pressed', 'false');
    play.textContent = 'Přehrát';
  };
  const row = (item) => {
    const on = model.current(item, k);
    const tone = on
      ? 'border-primary-600 bg-primary-50 dark:bg-gray-700'
      : 'border-gray-200 dark:border-gray-700';
    const current = on ? ' aria-current="step"' : '';
    return `<li class="px-3 py-2 border rounded-lg ${tone}"${current}>${model.item(item)}</li>`;
  };
  const show = (next) => {
    k = Math.max(0, Math.min(next, steps.length - 1));
    $('[data-step-n]').textContent = String(k);
    $('[data-step-total]').textContent = String(steps.length - 1);
    $('[data-step-text]').textContent = model.text(steps[k]);
    $('[data-step-list]').innerHTML = model.list(steps, k).map(row).join('');
    root.dataset.step = String(k);
    root.dataset.done = String(k === steps.length - 1);
    root.dataset.order = steps[k].order ? formatOrder(steps[k].order) : steps[k].ids.join(',');
    chart?.setOption(model.option(steps, k, THEMES[isDark() ? 'dark' : 'light']), true);
    mergeQuery({ ...model.query(), krok: k ? String(k) : '' });
  };
  const rebuild = (at) => {
    stop();
    steps = model.steps();
    show(at);
  };
  const move = (to) => () => {
    stop();
    show(to());
  };

  $('[data-step-first]').addEventListener(
    'click',
    move(() => 0),
  );
  $('[data-step-prev]').addEventListener(
    'click',
    move(() => k - 1),
  );
  $('[data-step-next]').addEventListener(
    'click',
    move(() => k + 1),
  );
  $('[data-step-last]').addEventListener(
    'click',
    move(() => steps.length - 1),
  );
  play.addEventListener('click', () => {
    if (timer) return stop();
    if (k === steps.length - 1) show(0);
    play.setAttribute('aria-pressed', 'true');
    play.textContent = 'Zastavit';
    timer = setInterval(() => {
      show(k + 1);
      if (k === steps.length - 1) stop();
    }, 500);
  });
  for (const control of model.controls) control.addEventListener('change', () => rebuild(0));
  document.addEventListener('theme-change', () => show(k));
  const framed = frame(root, {
    onChange: (on) => {
      chart?.resize();
      mergeQuery({ max: on ? '1' : '' });
    },
  });
  framed.apply(params.get('max') === '1');
  rebuild(Number.parseInt(params.get('krok') ?? '0', 10) || 0);
}

const rules = document.querySelector('[data-rules]');
if (rules) initRules(rules);
for (const root of document.querySelectorAll('[data-stepper]')) initStepper(root);
