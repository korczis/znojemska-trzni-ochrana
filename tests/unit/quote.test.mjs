// @feature kalkulace
// @feature dorovnani
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  balanceOrder,
  formatKc,
  formatOrder,
  inquiryText,
  MAX_QTY,
  parseOrder,
  quote,
  setQty,
  share,
  sortServices,
  TOLERANCE,
  verdict,
} from '../../static/js/quote.mjs';
import { chartOption, METRICS, pairRows, THEMES } from '../../static/js/chart-option.mjs';
import { loadCenik } from '../../scripts/lib.mjs';

const cenik = loadCenik();
const ids = new Set(cenik.services.map((s) => s.id));

test('formatKc groups thousands and signs', () => {
  assert.equal(formatKc(0), '0\u00a0Kč');
  assert.equal(formatKc(1450), '1\u00a0450\u00a0Kč');
  assert.equal(formatKc(-50), '−50\u00a0Kč');
});

test('orders round-trip through the address', () => {
  const order = parseOrder(
    'vanocni-bordel:2,svaty-klid,nic:3,ticha-noc:0,ticha-noc:x,vanocni-bordel:1',
    ids,
  );
  assert.deepEqual(order, { 'vanocni-bordel': 3, 'svaty-klid': 1 });
  assert.equal(formatOrder({ ...order, 'ticha-noc': 0 }), 'vanocni-bordel:3,svaty-klid:1');
  assert.deepEqual(parseOrder(null, ids), {});
  assert.deepEqual(parseOrder('rozsviceni-s-pompou:500', ids), { 'rozsviceni-s-pompou': MAX_QTY });
});

test('setQty clamps and removes', () => {
  assert.deepEqual(setQty({ a: 1 }, 'a', 0), {});
  assert.deepEqual(setQty({}, 'a', 1000), { a: MAX_QTY });
  assert.deepEqual(setQty({}, 'a', -3), {});
});

test('sortServices ties break by id', () => {
  const list = [
    { id: 'b', kind: 'advent', price: 1 },
    { id: 'a', kind: 'advent', price: 1 },
    { id: 'n', kind: 'noc', price: 0 },
    { id: 'k', kind: 'klasika', price: 9 },
  ];
  assert.deepEqual(
    sortServices(list).map((s) => s.id),
    ['k', 'a', 'b', 'n'],
  );
});

test('verdicts', () => {
  assert.equal(share({ bordel: 0, klid: 0 }), 0.5);
  assert.equal(verdict({ bordel: 0, klid: 0 }).key, 'prazdne');
  assert.equal(verdict({ bordel: 100, klid: 100 }).key, 'rovnovaha');
  assert.equal(verdict({ bordel: 300, klid: 100 }).key, 'bordel');
  assert.equal(verdict({ bordel: 100, klid: 300 }).key, 'klid');
});

test('quote applies the bundle once per pair', () => {
  const q = quote(cenik, { 'vanocni-bordel': 3, 'svaty-klid': 2, 'rozsviceni-s-pompou': 1 });
  assert.equal(q.gross, 3 * 200 + 2 * 300 + 999);
  assert.deepEqual(q.bundles, [
    { id: 'vanocni-dvojka', name: 'Vánoční dvojka', count: 2, discount: 100 },
  ]);
  assert.equal(q.total, q.gross - 100);
  assert.deepEqual(
    q.lines.map((l) => l.id),
    ['vanocni-bordel', 'rozsviceni-s-pompou', 'svaty-klid'].sort(
      (a, b) =>
        cenik.services.findIndex((s) => s.id === a) - cenik.services.findIndex((s) => s.id === b),
    ),
  );
  assert.equal(quote(cenik, {}).verdict.key, 'prazdne');
});

test('balanceOrder settles any order within the tolerance', () => {
  for (const order of [
    { 'rozsviceni-s-pompou': 3 },
    { 'adventni-zazrak': 5 },
    { 'vanocni-bordel': 1 },
    { 'pauza-na-svarak': 1 },
    {},
    { 'vanocni-bordel': 3, 'svaty-klid': 2 },
  ]) {
    const balanced = balanceOrder(cenik, order);
    const q = quote(cenik, balanced);
    assert.ok(['rovnovaha', 'prazdne'].includes(q.verdict.key), JSON.stringify(balanced));
    assert.ok(Math.abs(q.share - 0.5) <= TOLERANCE || q.gross === 0);
    for (const [id, qty] of Object.entries(order)) assert.ok(balanced[id] >= qty, 'never removes');
  }
});

test('the chart pairs ranks and reads its metric and theme', () => {
  const rows = pairRows({ bordel: [{ id: 'a' }], klid: [] });
  assert.deepEqual(rows, [{ bordel: { id: 'a' }, klid: null }]);
  const option = chartOption({
    cenik,
    order: { 'svaty-klid': 2 },
    metric: 'objednavka',
    theme: 'dark',
  });
  assert.equal(option.color[0], THEMES.dark.bordel);
  assert.equal(option.series[1].data[0].value, 600);
  assert.equal(option.series[0].data[0].value, -0);
  assert.equal(option.tooltip.formatter({ data: { name: 'X' }, value: -200 }), 'X<br>200 Kč');
  assert.equal(option.xAxis.axisLabel.formatter(-1234.4), '1234');
  assert.equal(option.series[0].label.formatter({ data: { name: 'Y' } }), 'Y');
  const fallback = chartOption({
    cenik: { sides: { bordel: [], klid: [{ id: 'k', name: 'K', price: 5 }] } },
    theme: 'neon',
  });
  assert.equal(fallback.color[1], THEMES.light.klid);
  assert.deepEqual(fallback.series[0].data, [{ value: 0, name: '', id: '' }]);
  assert.ok(METRICS.cena && METRICS.objednavka);
});

test('the inquiry text lists the acts, the discounts, the indicative total and the link', () => {
  const pair = cenik.bundles[0].includes;
  const order = Object.fromEntries(pair.map((id) => [id, 1]));
  const text = inquiryText(cenik, order, 'https://x/?o=a');
  const q = quote(cenik, order);
  for (const l of q.lines)
    assert.ok(text.includes(`- ${l.name} ×1 (${l.unit}): ${formatKc(l.amount)}`));
  assert.ok(text.includes(`- ${cenik.bundles[0].name} ×1: ${formatKc(-q.discount)}`));
  assert.ok(text.includes(`Celkem orientačně: ${formatKc(q.total)}`));
  assert.ok(text.includes(cenik.meta.disclaimer));
  assert.ok(text.endsWith('Odkaz na poptávku: https://x/?o=a\n\nTermín a místo u našeho stánku:'));
  assert.match(inquiryText(cenik, {}, 'l'), /- zatím žádné vystoupení/);
});
