#!/usr/bin/env node
// Derives the README's generated regions and its figure from the repository data:
//   <!-- generated:begin <name> --> ... <!-- generated:end <name> -->  prices, matrix
//   docs/pretahovana.svg  the tug-of-war chart, ECharts server-side rendered (SVG)
// usage: node scripts/readme.mjs [--check] [--root <dir>]
//   --check writes nothing and exits 1 naming each stale file (CI, gate readme).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as echarts from 'echarts';
import { argRoot, loadCenik } from './lib.mjs';
import { computeMatrix, COLUMNS, mark } from './matrix.mjs';
import { chartOption } from '../static/js/chart-option.mjs';
import { formatKc } from '../static/js/quote.mjs';

const FIGURE = 'docs/pretahovana.svg';

export function figure(cenik) {
  const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 860, height: 420 });
  chart.setOption({ ...chartOption({ cenik }), animation: false, backgroundColor: '#ffffff' });
  const svg = chart.renderToSVGString();
  chart.dispose();
  // One decimal everywhere: the figure is byte-stable across machines and architectures.
  return `${svg.replace(/-?\d+\.\d{2,}/g, (n) => String(Number(Number(n).toFixed(1))))}\n`;
}

function pricesBlock(cenik) {
  const table = (side) => [
    `### ${cenik.labels.sides[side].label} (${cenik.counts[side]}×)`,
    '',
    '| Služba | Cena | Co je v ceně |',
    '|---|---|---|',
    ...cenik.sides[side].map(
      (s) =>
        `| **${s.name}** · ${cenik.labels.kinds[s.kind]} ` +
        `| ${formatKc(s.price)} / ${s.unit} | ${s.description} |`,
    ),
    '',
  ];
  const bundles = cenik.bundles.map(
    (b) => `**${b.name} · ${formatKc(b.price)}** (místo ${formatKc(b.full)}): ${b.description}`,
  );
  return [...table('bordel'), ...table('klid'), ...bundles, '', `*${cenik.meta.disclaimer}*`].join(
    '\n',
  );
}

function matrixBlock(matrix) {
  return [
    `| Funkce | ${COLUMNS.join(' | ')} |`,
    `|---|${COLUMNS.map(() => ':-:').join('|')}|`,
    ...matrix.features.map(
      (f) => `| ${f.name} | ${COLUMNS.map((c) => mark(f.cells[c])).join(' | ')} |`,
    ),
    '',
    `✓ důkaz · · nevztahuje se (s důvodem) · ✗ mezera. Mezer: ${matrix.gaps}.`,
  ].join('\n');
}

export function render(markdown, blocks) {
  return markdown.replace(
    /(<!-- generated:begin (\S+) -->)[\s\S]*?(<!-- generated:end \2 -->)/g,
    (whole, open, name, close) =>
      blocks[name] === undefined ? whole : `${open}\n${blocks[name]}\n${close}`,
  );
}

const root = argRoot(process.argv);
const cenik = loadCenik(root);
const outputs = {
  'README.md': render(readFileSync(join(root, 'README.md'), 'utf8'), {
    prices: pricesBlock(cenik),
    matrix: matrixBlock(computeMatrix(root)),
  }),
  [FIGURE]: figure(cenik),
};
const stale = Object.keys(outputs).filter(
  (file) =>
    !existsSync(join(root, file)) || readFileSync(join(root, file), 'utf8') !== outputs[file],
);
if (process.argv.includes('--check')) {
  for (const file of stale) console.error(`stale: ${file} (run: just readme)`);
  process.exitCode = stale.length ? 1 : 0;
} else {
  for (const file of stale) writeFileSync(join(root, file), outputs[file]);
  console.log(`readme: ${stale.length ? `wrote ${stale.join(', ')}` : 'up to date'}`);
}
