#!/usr/bin/env node
// The existence matrix: every feature of data/features.toml against every surface it owes,
// each cell with its evidence or a written reason. A cell with neither is a gap. Every cell
// carries `href`, derived from the files it read: the evidence (a GitHub line or a page of the
// site, as a path under its root), or for a gap and a reason the feature's own record.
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

// The 1-based line of the first line holding `needle` at or after line `from`, or 0.
export function lineOf(text, needle, from = 1) {
  const i = text.split('\n').findIndex((line, n) => n + 1 >= from && line.includes(needle));
  return i + 1;
}

// Where evidence lives: a file on GitHub (at a line when there is one), a path of the site.
export function linker(root) {
  const { repo, site_root: site } = readToml(root, 'zola.toml').extra;
  const at = (file, line) => `${repo}/blob/main/${file}${line ? `#L${line}` : ''}`;
  const blob = (file, needle, from) =>
    at(file, needle ? lineOf(read(root, file), needle, from) : 0);
  return { at, blob, site: (path) => `${site}${path}` };
}

// One mark per cell: evidence, not applicable (with a reason), or a gap.
export const mark = (cell) => (cell.ok ? (cell.na ? '·' : '✓') : '✗');

// The README outside its generated regions: what a person wrote. A region becomes as many empty
// lines as it had, so a line found here is the same line in the file.
export function handWritten(markdown) {
  return markdown.replace(/<!-- generated:begin (\S+) -->[\s\S]*?<!-- generated:end \1 -->/g, (m) =>
    m.replace(/[^\n]/g, ''),
  );
}

// The content file of a page path and the template it renders with.
export function pageSources(root, page) {
  const path = page.split('#')[0];
  const bare = path.replace(/^\/|\/$/g, '');
  // A page is content/<path>.md; a section (a page with children) is content/<path>/_index.md.
  const leaf = path === '/' ? 'content/_index.md' : `content/${bare}.md`;
  const file = read(root, leaf) || !bare ? leaf : `content/${bare}/_index.md`;
  const content = read(root, file);
  const named = /^template\s*=\s*"([^"]+)"/m.exec(content);
  // The template and every template it extends: the page renders all of them.
  const chain = [`templates/${named ? named[1] : 'index.html'}`];
  for (let up; (up = /{%\s*extends\s+"([^"]+)"/.exec(read(root, chain.at(-1))));) {
    chain.push(`templates/${up[1]}`);
  }
  // A page template may name its own slug; read it as the page renders it.
  const slug = path.replace(/^\/|\/$/g, '');
  const source = [content, ...chain.map((t) => read(root, t))]
    .join('')
    .replaceAll('{{ page.slug }}', slug);
  return { file, content, template: chain[0], chain, source };
}

export function computeMatrix(root) {
  const features = readToml(root, 'data/features.toml').feature;
  const readme = handWritten(read(root, 'README.md'));
  const scripts = JSON.parse(read(root, 'package.json')).scripts;
  const verify = read(root, 'scripts/verify.sh');
  const paths = openapi(loadCenik(root), 'https://example.invalid/').paths;
  const tools = new Set(TOOLS.map((t) => t.name));
  const link = linker(root);
  const rows = features.map((f) => {
    const page = pageSources(root, f.page);
    const anchor = f.page.split('#')[1];
    const tagged = f.tests.filter((t) => read(root, t).includes(`@feature ${f.id}`));
    const e2e = tagged.filter((t) => t.startsWith('tests/e2e/'));
    const has = (attr) => page.source.includes(`${attr}="${f.id}"`);
    // The line of the attribute in the file that carries it: the template, else the content.
    const marked = (attr) => {
      const needle = `${attr}="${f.id}"`;
      const slug = f.page.split('#')[0].replace(/^\/|\/$/g, '');
      const lines = page.chain.map((t) =>
        lineOf(read(root, t).replaceAll('{{ page.slug }}', slug), needle),
      );
      const at = lines.findIndex(Boolean);
      return at >= 0 ? `${link.blob(page.chain[at])}#L${lines[at]}` : link.blob(page.file, needle);
    };
    const record = link.blob('data/features.toml', `id = "${f.id}"`);
    const reason = (column) =>
      link.blob(
        'data/features.toml',
        `${column}_reason`,
        lineOf(read(root, 'data/features.toml'), `id = "${f.id}"`),
      );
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
    const hrefs = {
      tests: link.blob(tagged[0] ?? 'data/features.toml'),
      docs: link.at(
        'README.md',
        lineOf(readme, readme.includes(`**${f.name}**`) ? `**${f.name}**` : f.name),
      ),
      enforced: link.blob('scripts/verify.sh', `yarn -s ${f.gate}`),
      visible: link.site(f.page),
      deployed: link.blob(e2e[0] ?? 'data/features.toml'),
      explained: marked('data-explains'),
      interactive: f.interactive_reason ? reason('interactive') : marked('data-interactive'),
      api: f.api_reason ? reason('api') : link.site(f.api),
      mcp: f.mcp_reason ? reason('mcp') : link.blob('mcp/tools.mjs', `name: '${f.mcp}'`),
    };
    for (const c of COLUMNS) cells[c].href = cells[c].ok ? hrefs[c] : record;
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
