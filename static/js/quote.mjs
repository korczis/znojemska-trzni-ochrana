// Pricing logic shared by the page (static/js/app.mjs), the MCP server (mcp/server.mjs) and the
// build (scripts/lib.mjs). Pure functions over the derived price list, no DOM, no I/O.

export const SIDES = ['bordel', 'klid'];
export const MAX_QTY = 99;
// A market is in balance when the bordel share of the order is within 50 % +- TOLERANCE.
export const TOLERANCE = 0.05;
const KIND_RANK = { klasika: 0, advent: 1, noc: 2 };

// The derived order: kind (classic, advent, night), then price, then id. Shown step by step on
// /technologie/algoglyph/razeni-ceniku/.
export function compareServices(a, b) {
  return KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.price - b.price || a.id.localeCompare(b.id);
}

export function sortServices(list) {
  return [...list].sort(compareServices);
}

export function formatKc(amount) {
  const sign = amount < 0 ? '−' : '';
  const digits = String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return `${sign}${digits}\u00a0Kč`;
}

// "id:qty,id:qty" from the address; unknown ids and non-positive quantities are dropped.
export function parseOrder(text, ids) {
  const order = {};
  for (const part of String(text ?? '').split(',')) {
    const [id, raw] = part.split(':');
    const qty = Number.parseInt(raw ?? '1', 10);
    if (!ids.has(id) || !(qty > 0)) continue;
    order[id] = Math.min((order[id] ?? 0) + qty, MAX_QTY);
  }
  return order;
}

export function formatOrder(order) {
  return Object.entries(order)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => `${id}:${qty}`)
    .join(',');
}

export function setQty(order, id, qty) {
  const next = { ...order };
  const clamped = Math.max(0, Math.min(MAX_QTY, qty));
  if (clamped === 0) delete next[id];
  else next[id] = clamped;
  return next;
}

// The bordel share of an amount split, 0.5 for an empty one.
export function share(sides) {
  const gross = sides.bordel + sides.klid;
  return gross === 0 ? 0.5 : sides.bordel / gross;
}

export function verdict(sides) {
  if (sides.bordel + sides.klid === 0) {
    return { key: 'prazdne', label: 'Zatím nic. Trh čeká.' };
  }
  const s = share(sides);
  if (Math.abs(s - 0.5) <= TOLERANCE) return { key: 'rovnovaha', label: 'Trh v rovnováze' };
  return s > 0.5
    ? { key: 'bordel', label: 'Převaha bordelu' }
    : { key: 'klid', label: 'Převaha klidu' };
}

export function quote(cenik, order) {
  const byId = new Map(cenik.services.map((s) => [s.id, s]));
  const lines = [];
  const sides = { bordel: 0, klid: 0 };
  for (const s of sortServices(cenik.services)) {
    const qty = order[s.id] ?? 0;
    if (qty <= 0) continue;
    const amount = s.price * qty;
    lines.push({ id: s.id, name: s.name, side: s.side, unit: s.unit, price: s.price, qty, amount });
    sides[s.side] += amount;
  }
  const bundles = [];
  for (const b of cenik.bundles) {
    const count = Math.min(...b.includes.map((id) => order[id] ?? 0));
    if (count <= 0) continue;
    const full = b.includes.reduce((sum, id) => sum + byId.get(id).price, 0);
    bundles.push({ id: b.id, name: b.name, count, discount: (full - b.price) * count });
  }
  const gross = sides.bordel + sides.klid;
  const discount = bundles.reduce((sum, b) => sum + b.discount, 0);
  return {
    lines,
    bundles,
    sides,
    gross,
    discount,
    total: gross - discount,
    share: share(sides),
    verdict: verdict(sides),
  };
}

// The inquiry as plain text for an e-mail: every act with its count and indicative amount, the
// bundle discounts, the indicative total, and the link that reopens exactly this inquiry.
export function inquiryText(cenik, order, link) {
  const q = quote(cenik, order);
  const rows = q.lines.map((l) => `- ${l.name} ×${l.qty} (${l.unit}): ${formatKc(l.amount)}`);
  const bundles = q.bundles.map((b) => `- ${b.name} ×${b.count}: ${formatKc(-b.discount)}`);
  return [
    `Nezávazná poptávka: ${cenik.meta.name}`,
    '',
    ...(rows.length ? rows : ['- zatím žádné vystoupení']),
    ...bundles,
    '',
    `Celkem orientačně: ${formatKc(q.total)}`,
    cenik.meta.disclaimer,
    '',
    `Odkaz na poptávku: ${link}`,
    '',
    'Termín a místo u našeho stánku:',
  ].join('\n');
}

// Adds services of the lighter side until the order is in balance: each step takes the most
// expensive service that still fits the gap, or the cheapest one when none fits. onStep, when
// given, hears every step (/technologie/algoglyph/dorovnani-50-50/ draws them).
export function balanceOrder(cenik, order, onStep = () => {}) {
  let next = { ...order };
  const settled = (q) => q.verdict.key === 'prazdne' || q.verdict.key === 'rovnovaha';
  for (let step = 0, q = quote(cenik, next); step < 200 && !settled(q); step += 1) {
    const { sides } = q;
    const light = sides.bordel < sides.klid ? 'bordel' : 'klid';
    const gap = Math.abs(sides.bordel - sides.klid);
    const pool = cenik.services.filter((s) => s.side === light).sort((a, b) => a.price - b.price);
    const fit = pool.filter((s) => s.price <= gap).pop() ?? pool[0];
    next = setQty(next, fit.id, (next[fit.id] ?? 0) + 1);
    q = quote(cenik, next);
    onStep({
      step: step + 1,
      light,
      gap,
      fits: fit.price <= gap,
      pick: fit,
      order: next,
      quote: q,
    });
  }
  return next;
}
