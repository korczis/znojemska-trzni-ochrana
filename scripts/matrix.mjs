#!/usr/bin/env node
// The existence matrix: every feature of data/features.toml against every surface it owes,
// each cell with its evidence or a written reason. A cell with neither is a gap.
// usage: node scripts/matrix.mjs [--check] [--root <dir>]
//   prints the matrix; --check exits 1 when any cell is a gap (gate `matrix`).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argRoot, loadCenik, openapi, readToml } from './lib.mjs';
import { TOOLS } from '../mcp/tools.mjs';

export const COLUMNS = [
  'tests',
  'docs',
  'enforced',
  'visible',
  'deployed',
  'explained',
  'interactive',
  'api',
  'mcp',
];

const read = (root, file) =>
  existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : '';
const ok = (evidence) => ({ ok: true, evidence });
const gap = (problem) => ({ ok: false, problem });
const na = (reason) => ({ ok: true, na: true, evidence: reason });

// One mark per cell: evidence, not applicable (with a reason), or a gap.
export const mark = (cell) => (cell.ok ? (cell.na ? '·' : '✓') : '✗');

// The README outside its generated regions: what a person wrote.
export function handWritten(markdown) {
  return markdown.replace(/<!-- generated:begin (\S+) -->[\s\S]*?<!-- generated:end \1 -->/g, '');
}

// The content file of a page path and the template it renders with.
export function pageSources(root, page) {
  const path = page.split('#')[0];
  const file = path === '/' ? 'content/_index.md' : `content/${path.replace(/^\/|\/$/g, '')}.md`;
  const content = read(root, file);
  const named = /^template\s*=\s*"([^"]+)"/m.exec(content);
  const template = `templates/${named ? named[1] : 'index.html'}`;
  // A page template may name its own slug; read it as the page renders it.
  const slug = path.replace(/^\/|\/$/g, '');
  const source = (content + read(root, template)).replaceAll('{{ page.slug }}', slug);
  return { file, content, template, source };
}

export function computeMatrix(root) {
  const features = readToml(root, 'data/features.toml').feature;
  const readme = handWritten(read(root, 'README.md'));
  const scripts = JSON.parse(read(root, 'package.json')).scripts;
  const verify = read(root, 'scripts/verify.sh');
  const paths = openapi(loadCenik(root), 'https://example.invalid/').paths;
  const tools = new Set(TOOLS.map((t) => t.name));
  const rows = features.map((f) => {
    const page = pageSources(root, f.page);
    const anchor = f.page.split('#')[1];
    const tagged = f.tests.filter((t) => read(root, t).includes(`@feature ${f.id}`));
    const e2e = tagged.filter((t) => t.startsWith('tests/e2e/'));
    const has = (attr) => page.source.includes(`${attr}="${f.id}"`);
    const cells = {
      tests:
        tagged.length === f.tests.length
          ? ok(tagged.join(', '))
          : gap(`untagged or missing: ${f.tests.filter((t) => !tagged.includes(t)).join(', ')}`),
      docs: readme.includes(f.name) ? ok('README.md') : gap(`README.md does not name ${f.name}`),
      enforced:
        scripts[f.gate] && new RegExp(`yarn (-s )?${f.gate}\\b`).test(verify)
          ? ok(`yarn ${f.gate}`)
          : gap(`gate ${f.gate} is not a script that scripts/verify.sh runs`),
      visible:
        page.content && (!anchor || page.source.includes(`id="${anchor}"`))
          ? ok(f.page)
          : gap(`page ${f.page} not found`),
      deployed: e2e.length
        ? ok(`Verify production: ${e2e.join(', ')}`)
        : gap('no e2e spec runs it on production'),
      explained: has('data-explains')
        ? ok(`${page.template} data-explains`)
        : gap(`no data-explains="${f.id}"`),
      interactive: f.interactive_reason
        ? na(f.interactive_reason)
        : has('data-interactive')
          ? ok(`${page.template} data-interactive`)
          : gap(`no data-interactive="${f.id}"`),
      api: f.api_reason
        ? na(f.api_reason)
        : paths[f.api]
          ? ok(f.api)
          : gap(`${f.api} is not in the OpenAPI document`),
      mcp: f.mcp_reason
        ? na(f.mcp_reason)
        : tools.has(f.mcp)
          ? ok(`tool ${f.mcp}`)
          : gap(`${f.mcp} is not an MCP tool`),
    };
    return { id: f.id, name: f.name, page: f.page, cells };
  });
  const gaps = rows.flatMap((r) =>
    COLUMNS.filter((c) => !r.cells[c].ok).map((c) => `${r.id}.${c}: ${r.cells[c].problem}`),
  );
  return { columns: COLUMNS, features: rows, gaps: gaps.length, problems: gaps };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const matrix = computeMatrix(argRoot(process.argv));
  for (const r of matrix.features) {
    console.log(`${r.id.padEnd(14)} ${COLUMNS.map((c) => mark(r.cells[c])).join(' ')}`);
  }
  for (const p of matrix.problems) console.error(`gap ${p}`);
  console.log(`${matrix.features.length} features, ${matrix.gaps} gaps`);
  process.exitCode = process.argv.includes('--check') && matrix.gaps ? 1 : 0;
}
