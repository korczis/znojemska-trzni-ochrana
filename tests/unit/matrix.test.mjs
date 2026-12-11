// @feature matice
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  COLUMNS,
  computeMatrix,
  handWritten,
  lineOf,
  linker,
  pageSources,
} from '../../scripts/matrix.mjs';
import { ROOT, run, tempRepo } from './helpers.mjs';
import { readToml } from '../../scripts/lib.mjs';

test('the repository has no gap', () => {
  const m = computeMatrix(ROOT);
  assert.equal(m.gaps, 0, m.problems.join('\n'));
  const out = run('scripts/matrix.mjs', ['--check']).out;
  assert.match(out, new RegExp(`${m.features.length} features, 0 gaps`));
});

test('every kind of gap is found and refused', () => {
  const root = tempRepo();
  const edit = (file, from, to) => {
    const text = readFileSync(join(root, file), 'utf8');
    assert.ok(text.includes(from), `${file} has ${from}`);
    writeFileSync(join(root, file), text.replace(from, to));
  };
  edit('tests/e2e/leaflet.spec.mjs', '@feature rozsviceni-s-pompou', '@feature nic');
  edit('README.md', '**Dorovnání 50:50**', '**Vyrovnání**');
  edit('data/features.toml', 'gate = "matrix"', 'gate = "neexistuje"');
  edit('data/features.toml', 'page = "/projekt/"', 'page = "/projekt/#chybi"');
  edit('data/features.toml', 'api = "/api/v1/matrix.json"', 'api = "/api/v9/x.json"');
  edit('data/features.toml', 'mcp = "matice"', 'mcp = "nic"');
  edit('templates/index.html', 'data-explains="kalkulace"', 'data-x="kalkulace"');
  edit('templates/index.html', 'data-interactive="pretahovana"', 'data-x="pretahovana"');
  const m = computeMatrix(root);
  const problems = m.problems.join('\n');
  for (const text of [
    'rozsviceni-s-pompou.tests',
    'rozsviceni-s-pompou.deployed',
    'dorovnani.docs',
    'matice.enforced',
    'matice.visible',
    'matice.api',
    'matice.mcp',
    'kalkulace.explained',
    'pretahovana.interactive',
  ]) {
    assert.match(problems, new RegExp(text.replace('.', '\\.')));
  }
  const check = run('scripts/matrix.mjs', ['--check', '--root', root]);
  assert.equal(check.code, 1);
  assert.match(check.err, /gap matice\.mcp/);
  assert.match(check.out, /✗/);
  assert.equal(
    run('scripts/matrix.mjs', ['--root', root]).code,
    0,
    'without --check it only reports',
  );
});

test('helpers read what a person wrote and where a page renders', () => {
  assert.equal(handWritten('a<!-- generated:begin x -->\nb\n<!-- generated:end x -->c'), 'a\n\nc');
  assert.equal(pageSources(ROOT, '/#cenik').template, 'templates/index.html');
  assert.equal(pageSources(ROOT, '/api/').template, 'templates/api.html');
  assert.equal(pageSources(ROOT, '/nic/').content, '');
  // A section is content/<path>/_index.md; its template's whole extends chain renders.
  const section = pageSources(ROOT, '/technologie/');
  assert.equal(section.file, 'content/technologie/_index.md');
  assert.deepEqual(section.chain, [
    'templates/technologie-section.html',
    'templates/technologie.html',
    'templates/base.html',
  ]);
  assert.match(section.source, /data-explains="technologie"/);
});

test('lineOf: the first line holding the text, from a line on; 0 when none', () => {
  const text = 'a\nb x\nc\nb y';
  assert.equal(lineOf(text, 'b'), 2);
  assert.equal(lineOf(text, 'b', 3), 4);
  assert.equal(lineOf(text, 'z'), 0);
});

test('every cell links to its evidence, read from the files it judged', () => {
  const m = computeMatrix(ROOT);
  const { repo, site_root: site } = readToml(ROOT, 'zola.toml').extra;
  const file = (path) => readFileSync(join(ROOT, path), 'utf8');
  const at = (path, needle, from, text = file(path)) =>
    `${repo}/blob/main/${path}#L${lineOf(text, needle, from)}`;
  const features = readToml(ROOT, 'data/features.toml').feature;
  for (const row of m.features) {
    const f = features.find((x) => x.id === row.id);
    const c = row.cells;
    for (const col of COLUMNS) assert.ok(c[col].href, `${row.id}.${col} has an href`);
    assert.equal(c.tests.href, `${repo}/blob/main/${f.tests[0]}`);
    assert.equal(c.docs.href, at('README.md', `**${f.name}**`));
    assert.equal(c.enforced.href, at('scripts/verify.sh', `yarn -s ${f.gate}`));
    assert.equal(c.visible.href, `${site}${f.page}`);
    assert.match(c.deployed.href, new RegExp(`/blob/main/tests/e2e/.+\\.spec\\.mjs$`));
    const slug = f.page.split('#')[0].replace(/^\/|\/$/g, '');
    // The template of the chain (the page's and every one it extends) that holds the attribute.
    const rendered = (t) => file(t).replaceAll('{{ page.slug }}', slug);
    const holder = (attr) => {
      const template = pageSources(ROOT, f.page).chain.find((t) => rendered(t).includes(attr));
      return [template, rendered(template)];
    };
    const [template, text] = holder(`data-explains="${f.id}"`);
    assert.equal(c.explained.href, at(template, `data-explains="${f.id}"`, 1, text));
    const record = lineOf(file('data/features.toml'), `id = "${f.id}"`);
    for (const col of ['interactive', 'api', 'mcp']) {
      if (f[`${col}_reason`]) {
        assert.equal(c[col].href, at('data/features.toml', `${col}_reason`, record));
      }
    }
    if (!f.interactive_reason) {
      const [where, text] = holder(`data-interactive="${f.id}"`);
      assert.equal(c.interactive.href, at(where, `data-interactive="${f.id}"`, 1, text));
    }
    if (!f.api_reason) assert.equal(c.api.href, `${site}${f.api}`);
    if (!f.mcp_reason) assert.equal(c.mcp.href, at('mcp/tools.mjs', `name: '${f.mcp}'`));
  }
});

test('a gap links to the feature record; an attribute in the content file links there', () => {
  const root = tempRepo();
  const edit = (path, from, to) => {
    const text = readFileSync(join(root, path), 'utf8');
    assert.ok(text.includes(from), `${path} has ${from}`);
    writeFileSync(join(root, path), text.replace(from, to));
  };
  edit('templates/matrix.html', 'data-explains="matice"', 'data-x="matice"');
  edit('content/projekt.md', '+++\n', '+++\n<p data-explains="matice"></p>\n');
  edit('README.md', '**Dorovnání 50:50**', 'Dorovnání 50:50');
  edit('tests/e2e/leaflet.spec.mjs', '@feature rozsviceni-s-pompou', '@feature nic');
  const m = computeMatrix(root);
  const row = (id) => m.features.find((f) => f.id === id).cells;
  const link = linker(root);
  const lines = readFileSync(join(root, 'content/projekt.md'), 'utf8').split('\n');
  const line = lines.findIndex((l) => l.includes('data-explains="matice"')) + 1;
  assert.equal(row('matice').explained.href, `${link.blob('content/projekt.md')}#L${line}`);
  assert.equal(row('dorovnani').docs.href, link.blob('README.md', 'Dorovnání 50:50'));
  assert.equal(link.at('README.md', 0), link.blob('README.md'));
  const record = link.blob('data/features.toml', 'id = "rozsviceni-s-pompou"');
  assert.equal(row('rozsviceni-s-pompou').tests.ok, false);
  assert.equal(row('rozsviceni-s-pompou').tests.href, record);
  assert.equal(row('rozsviceni-s-pompou').deployed.href, record);
  assert.equal(link.blob('nic.txt'), link.blob('nic.txt', 'nic'));
  assert.equal(link.site('/api/'), `${readToml(root, 'zola.toml').extra.site_root}/api/`);
});

test('the docs link lands on the hand-written line, never in a generated region', () => {
  const root = tempRepo();
  const path = join(root, 'README.md');
  const readme = readFileSync(path, 'utf8');
  const region = '<!-- generated:begin x -->\nObjednávka\n<!-- generated:end x -->\n';
  writeFileSync(path, readme.replace('**Objednávka**', 'Objednávka').replace('\n', `\n${region}`));
  const kept = handWritten(readFileSync(path, 'utf8'));
  assert.equal(kept.split('\n').length, readFileSync(path, 'utf8').split('\n').length);
  const href = computeMatrix(root).features.find((f) => f.id === 'kalkulace').cells.docs.href;
  const line = Number(href.split('#L')[1]);
  const written = readFileSync(path, 'utf8').split('\n')[line - 1];
  assert.ok(written.includes('Objednávka') && !written.startsWith('<!--'), written);
  assert.ok(line > 4, `line ${line} is past the planted region`);
});

// The matrix judges the templates; this judges what was built from them. A marker inside a
// branch the page never takes (an {% if %} of another page) shows in the template and in no
// page: every feature's own built page must carry its explained and interactive markers.
// scripts/verify.sh builds the site before the unit tests run.
test('every feature page, as built, carries its explained and interactive markers', () => {
  const site = join(ROOT, 'public');
  assert.ok(existsSync(site), 'public/ is missing: build the site first (yarn build)');
  for (const f of readToml(ROOT, 'data/features.toml').feature) {
    const path = f.page.split('#')[0];
    const html = readFileSync(join(site, path, 'index.html'), 'utf8');
    assert.ok(html.includes(`data-explains="${f.id}"`), `${f.id}: explained on ${path}`);
    if (!f.interactive_reason) {
      assert.ok(html.includes(`data-interactive="${f.id}"`), `${f.id}: interactive on ${path}`);
    }
  }
});
