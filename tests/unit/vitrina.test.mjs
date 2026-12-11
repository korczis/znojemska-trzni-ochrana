// @feature vitrina
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FLOWBITE,
  LIBS,
  computeVitrina,
  contentPages,
  flatten,
  flows,
  isComment,
  outline,
  uses,
  frontMatter,
  pageMap,
  pageResolver,
  sources,
} from '../../scripts/vitrina.mjs';
import { loadCenik, openapi, readToml } from '../../scripts/lib.mjs';
import { ROOT, tempRepo } from './helpers.mjs';

const v = computeVitrina(ROOT);
const nodes = flatten(v.pages);
const line = (root, use) => readFileSync(join(root, use.file), 'utf8').split('\n')[use.line - 1];

test('the page map is the content tree; an alias is a redirect, never a page', () => {
  const site = readToml(ROOT, 'zola.toml').extra.site_root;
  for (const file of readdirSync(join(ROOT, 'content')).filter((f) => f.endsWith('.md'))) {
    const fm = frontMatter(readFileSync(join(ROOT, 'content', file), 'utf8'));
    const path = file === '_index.md' ? '/' : `/${fm.slug ?? file.replace(/\.md$/, '')}/`;
    const node = nodes.find((n) => n.path === path);
    assert.ok(node, `${file} is ${path} in the map`);
    assert.equal(node.name, fm.title);
    assert.equal(node.url, `${site}${path}`);
    for (const alias of fm.aliases ?? []) {
      assert.ok(
        node.redirects.some((r) => r.path === `/${alias}`),
        `${alias} redirects`,
      );
      assert.ok(!nodes.some((n) => n.path === `/${alias}`), `${alias} is no page`);
    }
  }
  const api = nodes.find((n) => n.path === '/api/');
  const paths = openapi(loadCenik(ROOT), readToml(ROOT, 'zola.toml').base_url).paths;
  assert.deepEqual(
    api.children.map((n) => n.path),
    Object.keys(paths),
  );
  const templated = api.children.find((n) => n.path.includes('{'));
  assert.doesNotMatch(templated.url, /\{/, 'a templated endpoint links to an example');
  const anchors = readToml(ROOT, 'data/features.toml').feature.filter((f) => f.page.includes('#'));
  for (const f of anchors) {
    assert.ok(nodes.find((n) => n.path === f.page).name.includes(f.name), f.page);
  }
  assert.equal(v.counts.nodes, nodes.length);
  assert.deepEqual(frontMatter('no front matter'), {});
});

test('a section nests its pages, a slug names one, and new pages join by themselves', () => {
  const root = tempRepo();
  mkdirSync(join(root, 'content/kronika'));
  writeFileSync(join(root, 'content/kronika/_index.md'), '+++\ntitle = "Kronika"\n+++\n');
  writeFileSync(
    join(root, 'content/kronika/a.md'),
    '+++\ntitle = "První trh"\nslug = "prvni-trh"\n+++\n',
  );
  writeFileSync(join(root, 'content/technologie.md'), '+++\ntitle = "Technologie"\n+++\n');
  const toml = readFileSync(join(root, 'data/features.toml'), 'utf8');
  writeFileSync(
    join(root, 'data/features.toml'),
    `${toml}\n[[feature]]\nid = "x"\nname = "X"\ntests = []\ngate = "test:unit"\n` +
      'page = "/nikde/#x"\n',
  );
  const pages = contentPages(root);
  const section = pages.find((p) => p.path === '/kronika/');
  assert.equal(section.template, 'section.html');
  assert.equal(pages.find((p) => p.path === '/kronika/prvni-trh/').template, 'page.html');
  const map = flatten(pageMap(root, pages));
  const node = map.find((n) => n.path === '/kronika/');
  assert.equal(node.kind, 'section');
  assert.deepEqual(
    node.children.map((n) => n.path),
    ['/kronika/prvni-trh/'],
  );
  assert.ok(!map.some((n) => n.path.startsWith('/nikde/')), 'an anchor of no page is left out');
  const w = computeVitrina(root);
  assert.equal(w.technologie.path, '/technologie/');
  rmSync(join(root, 'content/sluzby.md'));
  assert.ok(
    !computeVitrina(root).flows.some((f) => f.id === 'sluzba'),
    'no service flow without /sluzby/',
  );
});

test('the service flow walks the index, one service page and its order', () => {
  const service = v.flows.find((f) => f.id === 'sluzba');
  const first = loadCenik(ROOT).services[0];
  assert.deepEqual(
    service.steps.map((s) => s.path),
    ['/sluzby/', `/sluzby/${first.id}/`, `/?o=${encodeURIComponent(`${first.id}:2`)}#objednavka`],
  );
});

test('every component is found on the lines it names and shows on its pages', () => {
  assert.equal(v.counts.components, v.components.length);
  for (const c of v.components) {
    const { pattern } = FLOWBITE.find((f) => f.id === c.id);
    assert.ok(c.uses.length && c.pages.length, c.id);
    for (const use of c.uses) {
      assert.match(line(ROOT, use), pattern, `${c.id} at ${use.file}:${use.line}`);
      assert.ok(!isComment(line(ROOT, use)), `${c.id} cites code, not a comment`);
      assert.notEqual(use.file, 'templates/vitrina.html', 'the showcase is no evidence');
      assert.ok(use.url.endsWith(`/${use.file}#L${use.line}`), use.url);
    }
  }
  const templates = readdirSync(join(ROOT, 'templates')).filter((f) => f !== 'vitrina.html');
  for (const f of FLOWBITE.filter((x) => !v.components.some((c) => c.id === x.id))) {
    for (const t of templates) {
      assert.doesNotMatch(readFileSync(join(ROOT, 'templates', t), 'utf8'), f.pattern, f.id);
    }
  }
});

test('the tokens mirror the bordel and klid sides, valued and linked', () => {
  const css = readFileSync(join(ROOT, 'styles/app.css'), 'utf8');
  const t = v.tokens;
  assert.deepEqual(
    t.sides.map((s) => s.side),
    [...css.matchAll(/\.side-dot-(\w+) \{/g)].map((m) => m[1]),
  );
  for (const row of t.ladder) {
    assert.equal(row.pair.length, t.sides.length);
    for (const token of row.pair) assert.ok(token.value, token.name);
  }
  for (const token of [...t.sides.flatMap((s) => [s.light, s.dark]), t.font]) {
    if (css.includes(`--${token.name}:`)) {
      const n = Number(token.url.split('#L')[1]);
      assert.ok(css.split('\n')[n - 1].includes(`--${token.name}:`), token.name);
    } else assert.match(token.url, /^https:\/\/tailwindcss\.com\/docs\//);
  }
  const templates = readdirSync(join(ROOT, 'templates'))
    .filter((f) => f !== 'vitrina.html')
    .map((f) => readFileSync(join(ROOT, 'templates', f), 'utf8'))
    .join('\n');
  for (const s of [...t.type, ...t.radius]) {
    assert.match(templates, new RegExp(`\\b${s.class}\\b`), s.class);
    assert.ok(s.value && s.count > 0, s.class);
  }
  assert.equal(v.counts.tokens, t.ladder.length * t.sides.length + t.type.length + t.radius.length);
});

test('every dependency, Zola and node:test, with the features the code uses', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.deepEqual(
    v.libraries.map((l) => l.name),
    [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies),
      'zola',
      'node:test',
    ],
  );
  assert.equal(
    v.libraries.find((l) => l.name === 'zola').version,
    readFileSync(join(ROOT, '.zola-version'), 'utf8').trim(),
  );
  const all = sources(ROOT);
  for (const lib of v.libraries) {
    assert.ok(lib.role && lib.homepage && lib.versionUrl, lib.name);
    for (const f of lib.features) {
      const [, pattern] = LIBS[lib.name].features.find(([name]) => name === f.name);
      for (const use of f.uses) {
        assert.ok(all.includes(use.file), use.file);
        assert.match(line(ROOT, use), pattern, `${f.name} at ${use.file}:${use.line}`);
        assert.ok(!isComment(line(ROOT, use)), `${f.name} cites code, not a comment`);
      }
    }
  }
  assert.equal(
    v.counts.features,
    v.libraries.reduce((n, l) => n + l.features.length, 0),
  );
  // A dependency that is not installed still shows, from its declared range.
  const root = tempRepo();
  pkg.devDependencies['neni-nainstalovano'] = '^1.0.0';
  writeFileSync(join(root, 'package.json'), JSON.stringify(pkg));
  const lib = computeVitrina(root).libraries.find((l) => l.name === 'neni-nainstalovano');
  assert.equal(lib.version, '^1.0.0');
  assert.equal(lib.homepage, 'https://www.npmjs.com/package/neni-nainstalovano');
  assert.deepEqual(lib.features, []);
});

test('a source file shows on the pages that load it', () => {
  const pages = contentPages(ROOT);
  const pagesOf = pageResolver(ROOT, pages, pageMap(ROOT, pages));
  const paths = (files) => pagesOf(files).map((p) => p.path);
  const all = pages.map((p) => p.path).sort();
  assert.deepEqual(paths(['styles/app.css']), all);
  assert.deepEqual(paths(['templates/base.html']), all);
  assert.deepEqual(paths(['scripts/prebuild.mjs']), []);
  assert.deepEqual(paths(['content/projekt.md']), ['/projekt/']);
  assert.ok(paths(['static/js/quote.mjs']).includes('/'), 'quote.mjs runs on the home page');
  assert.ok(paths(['static/js/viz.mjs']).includes('/vitrina/'), 'viz.mjs draws the showcase');
});

test('evidence is a code line: comments name a feature, they never use one', () => {
  for (const c of ['// x', '  # x', '/* x', ' * x', '{# x #}']) assert.ok(isComment(c), c);
  for (const c of ['#!/bin/sh', 'a // b', '**bold**', 'x = 1', '<a href="#top">'])
    assert.ok(!isComment(c), c);
  const root = tempRepo();
  writeFileSync(join(root, 'x.mjs'), '// uses echarts.init here\nconst c = echarts.init(el);\n');
  const link = { at: (file, n) => `${file}#L${n}` };
  assert.deepEqual(uses(root, link, ['x.mjs'], /echarts\.init/), [
    { file: 'x.mjs', line: 2, url: 'x.mjs#L2' },
  ]);
  // Pinned: the vendored Flowbite bundle is cited at the VENDOR map, not the header comment.
  const flowbite = v.libraries.find((l) => l.name === 'flowbite');
  const prebuild = flowbite.features
    .flatMap((f) => f.uses)
    .find((u) => u.file === 'scripts/prebuild.mjs');
  assert.match(line(ROOT, prebuild), /^\s+'flowbite\.min\.js':/);
  const c8 = v.libraries.flatMap((l) => l.features).find((f) => f.name === 'NODE_V8_COVERAGE');
  assert.deepEqual(
    c8.uses.map((u) => u.file),
    ['scripts/verify.sh'],
  );
});

test('the matrix flow omits the column when no column has a written reason', () => {
  const ctx = {
    cenik: loadCenik(ROOT),
    matrix: { columns: ['tests'], features: [{ name: 'A', cells: { tests: { ok: true } } }] },
    has: () => false,
    site: 'https://x',
  };
  const step = flows(ctx).find((f) => f.id === 'matice').steps[2];
  assert.equal(step.path, '/projekt/?stav=na');
  assert.doesNotMatch(step.url, /undefined/);
});

test('drafts are skipped, a redirect section redirects, a page bundle is its directory', () => {
  const root = tempRepo();
  writeFileSync(join(root, 'content/koncept.md'), '+++\ntitle = "K"\ndraft = true\n+++\n');
  mkdirSync(join(root, 'content/stare'));
  writeFileSync(
    join(root, 'content/stare/_index.md'),
    '+++\ntitle = "Staré"\nredirect_to = "projekt/"\n+++\n',
  );
  mkdirSync(join(root, 'content/balik'));
  writeFileSync(join(root, 'content/balik/index.md'), '+++\ntitle = "Balík"\n+++\n');
  const pages = contentPages(root);
  assert.ok(!pages.some((p) => p.path === '/koncept/'), 'a draft is not rendered');
  const bundle = pages.find((p) => p.file === 'content/balik/index.md');
  assert.deepEqual([bundle.path, bundle.parent, bundle.index], ['/balik/', '/', false]);
  const map = flatten(pageMap(root, pages));
  assert.ok(!map.some((n) => n.path === '/stare/'), 'a redirect is no page');
  assert.ok(map.find((n) => n.path === '/projekt/').redirects.some((r) => r.path === '/stare/'));
  assert.equal(map.find((n) => n.path === '/balik/').kind, 'page');
});

test('the sitemap outline keeps every level, however deep', () => {
  const leaf = (path, children = []) => ({ path, name: path, url: path, children });
  const map = leaf('/', [leaf('/a/', [leaf('/a/b/', [leaf('/a/b/c/', [leaf('/a/b/c/d/')])])])]);
  assert.deepEqual(
    outline(map)[0].descendants.map((d) => [d.path, d.depth]),
    [
      ['/a/b/', 1],
      ['/a/b/c/', 2],
      ['/a/b/c/d/', 3],
    ],
  );
  const deepest = Math.max(...v.outline.flatMap((n) => n.descendants.map((d) => d.depth)));
  assert.ok(deepest >= 2, 'the technologie subpages reach a fourth level of the site');
  const all = v.outline.flatMap((n) => [n.path, ...n.descendants.map((d) => d.path)]);
  assert.deepEqual(
    all,
    nodes.slice(1).map((n) => n.path),
  );
});

test('the integrated tree has the technology section and the service flow', () => {
  assert.equal(v.technologie.path, '/technologie/');
  assert.ok(v.flows.some((f) => f.id === 'sluzba'));
  const root = tempRepo();
  rmSync(join(root, 'content/technologie'), { recursive: true, force: true });
  assert.equal(computeVitrina(root).technologie, null, 'no technology page without it');
});
