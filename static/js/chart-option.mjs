// The tug-of-war chart: bordel pulls left, klid pulls right, one row per rank on each side.
// One option builder for the page (static/js/viz.mjs) and the README figure (scripts/readme.mjs).

// Slots 8 and 1 of the validated palette (echarts-viz-layer), ink and grid from the Pro grays.
export const THEMES = {
  light: { bordel: '#e34948', klid: '#2a78d6', ink: '#111827', muted: '#6b7280', grid: '#e5e7eb' },
  dark: { bordel: '#e66767', klid: '#3987e5', ink: '#f9fafb', muted: '#9ca3af', grid: '#374151' },
};

export const METRICS = {
  cena: 'Ceník (orientačně Kč za jednotku)',
  objednavka: 'Poptávka (Kč celkem, orientačně)',
};

export function pairRows(sides) {
  const count = Math.max(sides.bordel.length, sides.klid.length);
  return Array.from({ length: count }, (_, i) => ({
    bordel: sides.bordel[i] ?? null,
    klid: sides.klid[i] ?? null,
  }));
}

// width: the chart's pixel width, when known. A label then gets at most the room beside the
// longest bar (about 0.22 of the width) and ends in an ellipsis; the tooltip names it whole.
export function chartOption({ cenik, order = {}, metric = 'cena', theme = 'light', width }) {
  const c = THEMES[theme] ?? THEMES.light;
  const rows = pairRows(cenik.sides);
  const value = (s) => (metric === 'objednavka' ? (order[s.id] ?? 0) * s.price : s.price);
  const point = (s, sign) =>
    s ? { value: sign * value(s), name: s.name, id: s.id } : { value: 0, name: '', id: '' };
  const values = rows.flatMap((r) => [r.bordel, r.klid].filter(Boolean).map(value));
  // Room for the labels outside the longest bar on both sides.
  const reach = Math.max(1, ...values) * 1.9;
  const label = (position) => ({
    show: true,
    position,
    color: c.ink,
    fontSize: 12,
    formatter: (p) => p.data.name,
    ...(width ? { width: Math.max(48, Math.floor(width * 0.22)), overflow: 'truncate' } : {}),
  });
  return {
    color: [c.bordel, c.klid],
    grid: { left: 8, right: 8, top: 40, bottom: 28, containLabel: true },
    legend: { top: 4, data: ['Bordel', 'Klid'], textStyle: { color: c.ink } },
    tooltip: {
      trigger: 'item',
      formatter: (p) => `${p.data.name}<br>${Math.abs(p.value)} Kč`,
    },
    xAxis: {
      type: 'value',
      min: -reach,
      max: reach,
      axisLabel: {
        color: c.muted,
        showMinLabel: false,
        showMaxLabel: false,
        formatter: (v) => String(Math.abs(Math.round(v))),
      },
      splitLine: { lineStyle: { color: c.grid } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      show: false,
      data: rows.map((_, i) => String(i + 1)),
    },
    series: [
      {
        // Overlaid, not stacked: a zero on one side must not ride on the other side's bar.
        name: 'Bordel',
        type: 'bar',
        barGap: '-100%',
        barWidth: '60%',
        label: label('left'),
        data: rows.map((r) => point(r.bordel, -1)),
      },
      {
        name: 'Klid',
        type: 'bar',
        barGap: '-100%',
        barWidth: '60%',
        label: label('right'),
        data: rows.map((r) => point(r.klid, 1)),
      },
    ],
  };
}
