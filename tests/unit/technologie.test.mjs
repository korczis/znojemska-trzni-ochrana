// @feature technologie
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BLOB,
  balanceStart,
  buildTechnologie,
  checkLinks,
  externalLinks,
  finishRequires,
  hooks,
  listItems,
  mesh,
  ruleMeta,
  rulesInForce,
  technologiePages,
} from '../../scripts/technologie.mjs';
import { balanceSteps, insertionSteps } from '../../static/js/algoritmy.mjs';
import { balanceOrder, compareServices, sortServices } from '../../static/js/quote.mjs';
import { loadCenik, readToml } from '../../scripts/lib.mjs';
import { ROOT, run, tempRepo } from './helpers.mjs';

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const RULE_DIRS = [
  '.ai/repo/rules/vendor/majordomus/rules',
  '.ai/repo/rules/vendor/fleet/rules',
  '.ai/repo/rules/project',
];

test('every active rule file under .ai/repo/rules is listed once, with its front matter', () => {
  const files = RULE_DIRS.flatMap((dir) =>
    readdirSync(join(ROOT, dir))
      .filter((f) => /\.v\d+\.md$/.test(f))
      .map((f) => `${dir}/${f}`),
  );
  const active = files.filter((f) => /^status: active\b/m.test(read(f)));
  const rules = rulesInForce(ROOT);
  assert.equal(rules.length, active.length);
  assert.equal(new Set(rules.map((r) => r.id)).size, rules.length, 'ids are unique');
  for (const r of rules) {
    assert.ok(r.title && r.statement && r.version >= 1, r.id);
    assert.ok(['blocking', 'advisory'].includes(r.class), `${r.id} ${r.class}`);
    assert.ok(r.href.startsWith(BLOB), r.href);
    assert.ok(read(r.href.slice(BLOB.length)).includes(`id: ${r.id}`), r.id);
  }
  // Who enforces each rule: its header's commands, else yarn verify for a project rule, else
  // nothing (normative text, a dash on the page).
  for (const r of rules) {
    const meta = ruleMeta(read(r.href.slice(BLOB.length)));
    if (meta.enforced_by.length) assert.deepEqual(r.enforcedBy, meta.enforced_by, r.id);
    else if (r.origin === 'project') assert.deepEqual(r.enforcedBy, ['yarn verify'], r.id);
    else assert.deepEqual(r.enforcedBy, [], r.id);
  }
  assert.ok(rules.some((r) => r.origin !== 'project' && !r.enforcedBy.length));
  const origins = new Set(rules.map((r) => r.origin));
  assert.deepEqual([...origins], ['majordomus', 'fleet', 'project']);
});

test('ruleMeta reads the top level, strips comments and reads x-majordomus', () => {
  const meta = ruleMeta(
    [
      '---',
      'id: a.b',
      'class: blocking                  # blocking | advisory',
      'title: "Quoted"',
      'x-majordomus:',
      '  enforced_by: [check, finish]',
      '  policy_key: scope_respected',
      '---',
      'body: not front matter',
    ].join('\n'),
  );
  assert.deepEqual(meta, {
    id: 'a.b',
    class: 'blocking',
    title: 'Quoted',
    enforced_by: ['check', 'finish'],
    policy_key: 'scope_respected',
  });
  assert.deepEqual(ruleMeta('no front matter'), { enforced_by: [], policy_key: null });
});

test('the YAML readers: list items, the finish contract, the mesh', () => {
  const yaml =
    'a: 1\ngates:\n  - id: x\n    runs: "yarn verify"  # c\n  - id: y\nother:\n  - id: z\n';
  assert.deepEqual(listItems(yaml, 'gates'), [{ id: 'x', runs: 'yarn verify' }, { id: 'y' }]);
  const policy = 'verification:\n  finish_requires:\n    - a\n    - b    # why\n  other: 1\n';
  assert.deepEqual(finishRequires(policy), ['a', 'b']);
  const key = 'f'.repeat(64);
  const text = `enabled: true\nmulticast:\n  enabled: true\nx:\n  policy: deny_unknown\n    - "${key}"\n`;
  assert.deepEqual(mesh(text), {
    enabled: true,
    multicast: true,
    policy: 'deny_unknown',
    trusted: 1,
  });
  assert.deepEqual(mesh('enabled: false\n  policy: allow\n'), {
    enabled: false,
    multicast: false,
    policy: 'allow',
    trusted: 0,
  });
});

test('hooks: each .githooks file with its purpose and the commands it runs', () => {
  const list = hooks(ROOT);
  assert.deepEqual(
    list.map((h) => h.name),
    readdirSync(join(ROOT, '.githooks')).sort(),
  );
  const by = Object.fromEntries(list.map((h) => [h.name, h]));
  assert.ok(by['pre-commit'].commands.some((c) => c.includes('majordomus doctor')));
  assert.ok(by['pre-push'].commands.includes('majordomus finish --check'));
  for (const h of list) assert.ok(h.purpose.length > 10, h.name);
});

test('pages: reading order, breadcrumbs, children, previous and next', () => {
  const pages = technologiePages(ROOT);
  const md = (dir) =>
    readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? md(`${dir}/${e.name}`) : e.name.endsWith('.md') ? [e] : [],
    );
  assert.equal(pages.length, md('content/technologie').length);
  assert.equal(pages[0].path, '/technologie/');
  assert.equal(pages[0].prev, null);
  assert.equal(pages.at(-1).next, null);
  for (const [i, p] of pages.entries()) {
    if (i) assert.equal(p.prev.path, pages[i - 1].path);
    if (i < pages.length - 1) assert.equal(p.next.path, pages[i + 1].path);
    assert.equal(p.crumbs[0]?.path ?? p.path, '/technologie/');
    assert.ok(p.title.startsWith(p.short), p.path);
    assert.ok(p.description.length > 80 && p.description.length < 200, p.path);
    assert.ok(
      p.crumbs.every((c) => c.url.startsWith('https://') && c.url.endsWith(c.path.slice(1))),
    );
  }
  assert.equal(new Set(pages.map((p) => p.title)).size, pages.length, 'titles are unique');
  const kids = (path) => pages.find((p) => p.path === path).children.map((c) => c.path);
  assert.deepEqual(kids('/technologie/'), [
    '/technologie/majordomus/',
    '/technologie/algoglyph/',
    '/technologie/prismatic/',
  ]);
  assert.equal(kids('/technologie/majordomus/').length, 4);
  assert.equal(kids('/technologie/algoglyph/').length, 2);
});

test('the balance steps are balanceOrder heard step by step, for every start', () => {
  const cenik = loadCenik(ROOT);
  for (const s of cenik.services) {
    for (const qty of [1, 2, 3, 4, 5]) {
      const order = { [s.id]: qty };
      const { steps, final } = balanceSteps(cenik, order);
      assert.deepEqual(final, balanceOrder(cenik, order), `${s.id} ×${qty}`);
      assert.equal(steps[0].pick, null);
      assert.deepEqual(steps.at(-1).order ?? order, final);
      assert.equal(steps.at(-1).quote.verdict.key, 'rovnovaha', `${s.id} ×${qty}`);
      for (const step of steps.slice(1)) {
        assert.equal(step.pick.side, step.light);
        assert.equal(step.fits, step.pick.price <= step.gap);
      }
    }
  }
  // The start, found independently: by brute force over quote.mjs, every service one to five
  // times, the one whose balanced order adds the most units (the first such on a tie).
  let best = null;
  for (const s of cenik.services) {
    for (const qty of [1, 2, 3, 4, 5]) {
      const final = balanceOrder(cenik, { [s.id]: qty });
      const added = Object.values(final).reduce((a, b) => a + b, 0) - qty;
      if (!best || added > best.steps) best = { id: s.id, qty, steps: added };
    }
  }
  assert.deepEqual(balanceStart(cenik), best);
});

test('insertion sort over compareServices ends at the order sortServices gives', () => {
  const cenik = loadCenik(ROOT);
  const byId = new Map(cenik.services.map((s) => [s.id, s]));
  const raw = readToml(ROOT, 'data/services.toml').service.map((s) => byId.get(s.id));
  const steps = insertionSteps(raw);
  assert.equal(steps.length, raw.length);
  assert.deepEqual(
    steps.at(-1).ids,
    sortServices(raw).map((s) => s.id),
  );
  assert.deepEqual(
    steps.at(-1).ids,
    cenik.services.map((s) => s.id),
  );
  for (const step of steps.slice(1)) {
    assert.equal(step.ids[step.to], step.id);
    assert.ok(step.compared >= 1 && step.compared <= step.from);
  }
  // Already sorted: nothing moves, one comparison each; reversed: every key goes to the front.
  const sorted = insertionSteps(sortServices(raw));
  assert.ok(sorted.slice(1).every((s) => s.from === s.to && s.compared === 1));
  const reversed = insertionSteps(sortServices(raw).reverse());
  assert.ok(reversed.slice(1).every((s) => s.to === 0 && s.compared === s.from));
  assert.equal(compareServices(raw[0], raw[0]), 0);
});

test('the section data: rules, finish contract with its rules, gates, outside facts', () => {
  const t = buildTechnologie(ROOT);
  const m = t.majordomus;
  assert.equal(m.counts.total, m.rules.length);
  assert.equal(m.counts.class.blocking + m.counts.class.advisory, m.rules.length);
  assert.ok(m.finish.some((f) => f.key === 'publication_current'));
  for (const f of m.finish) assert.equal(f.rule.id, m.rules.find((r) => r.policyKey === f.key).id);
  const deployed = m.gates.find((g) => g.atFinish);
  assert.equal(deployed.runs, 'node scripts/deployed.mjs');
  assert.deepEqual([m.deployed.done, m.deployed.notYet, m.deployed.unknown], [0, 10, 12]);
  assert.deepEqual(
    m.projections.map((p) => p.target),
    ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'],
  );
  assert.equal(m.worktree, '<repository>-wt/<branch>');
  assert.equal(m.mesh.policy, 'deny_unknown');
  assert.ok(t.algoglyph.plates.every((p) => p.url === `${t.algoglyph.site}#/p/${p.id}`));
  const algorithms = new Set(t.algoglyph.plates.map((p) => p.algorithm));
  assert.deepEqual([...algorithms].sort(), ['dorovnani-50-50', 'razeni-ceniku']);
  for (const slug of algorithms) assert.ok(t.byPath[`/technologie/algoglyph/${slug}/`], slug);
  assert.equal(t.prismatic.repo, undefined);
  assert.ok(t.prismatic.repos.length >= 1);
  // NDA: no local path and no private repository leaks into the published data.
  const text = JSON.stringify(t);
  assert.doesNotMatch(text, /\/Users\/|gitlab\.com|prismatic-platform\b/);
  assert.equal(new Set(externalLinks(t)).size, externalLinks(t).length);
  assert.ok(
    externalLinks(t).every((u) => u.startsWith('https://')),
    'a missing homepage is skipped',
  );
});

test('checkLinks: every URL answers and every plate is live under its title', async () => {
  const t = buildTechnologie(ROOT);
  const entries = t.algoglyph.plates.map((p) => ({ id: p.id, status: 'live', title: p.title }));
  entries[0].status = 'planned';
  entries.pop();
  const dead = externalLinks(t)[1];
  const thrown = externalLinks(t)[2];
  const fetcher = async (url) => {
    if (url === thrown) throw new Error('offline');
    if (url.endsWith('catalogue.json')) return { status: 200, json: async () => ({ entries }) };
    return { status: url === dead ? 404 : 200 };
  };
  const results = await checkLinks(t, fetcher);
  const by = Object.fromEntries(results.map((r) => [r.url, r]));
  assert.equal(by[dead].ok, false);
  assert.equal(by[thrown].status, 0);
  assert.equal(by[t.algoglyph.plates[0].url].status, 'planned');
  assert.equal(by[t.algoglyph.plates.at(-1).url].status, 'missing');
  assert.equal(results.filter((r) => r.ok).length, results.length - 4);
  const broken = await checkLinks(t, async (url) => {
    if (url.endsWith('catalogue.json')) throw new Error('no catalogue');
    return { status: 200 };
  });
  assert.ok(broken.filter((r) => r.url.includes('#/p/')).every((r) => !r.ok));
});

// The CLI against a local server standing in for every outside site: spawned asynchronously, so
// the server in this process can answer it.
function spawnRun(args) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(ROOT, 'scripts/technologie.mjs'), ...args]);
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.on('close', (code) => done({ code, out }));
  });
}

test('checkLinks gives up on a site that never answers, the catalogue included', async (t) => {
  const sockets = new Set();
  const server = createServer(() => {}); // accepts, never answers
  server.on('connection', (s) => sockets.add(s));
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  t.after(() => {
    for (const s of sockets) s.destroy();
    server.close();
  });
  const local = `http://127.0.0.1:${server.address().port}/`;
  const tech = buildTechnologie(ROOT);
  const silent = {
    ...tech,
    majordomus: { ...tech.majordomus, site: local, repo: `${local}m` },
    algoglyph: { ...tech.algoglyph, site: local, repo: `${local}a` },
    prismatic: { ...tech.prismatic, site: `${local}p`, repos: [] },
  };
  const began = Date.now();
  const results = await checkLinks(silent, fetch, 150);
  assert.ok(Date.now() - began < 5000, 'every request timed out quickly');
  assert.ok(results.length > 0 && results.every((r) => !r.ok));
  for (const r of results.filter((x) => x.url.startsWith(local))) assert.equal(r.status, 0);
  assert.ok(results.filter((r) => r.url.includes('#/p/')).every((r) => r.status === 'missing'));
});

test('the CLI prints the data and checks the links (0 all good, 1 a broken one)', async (t) => {
  const printed = run('scripts/technologie.mjs', ['--root', ROOT]);
  assert.equal(printed.code, 0);
  assert.equal(JSON.parse(printed.out).majordomus.counts.total, rulesInForce(ROOT).length);

  const plates = readToml(ROOT, 'data/technologie.toml').algoglyph.plate;
  const server = createServer((req, res) => {
    if (req.url.endsWith('/catalogue.json')) {
      const entries = plates.map((p) => ({ id: p.id, status: 'live', title: p.title }));
      res.end(JSON.stringify({ entries }));
      return;
    }
    res.statusCode = req.url.includes('gone') ? 404 : 200;
    res.end('ok');
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  t.after(() => server.close());
  const local = `http://127.0.0.1:${server.address().port}`;
  const root = tempRepo();
  const toml = join(root, 'data/technologie.toml');
  writeFileSync(
    toml,
    read('data/technologie.toml').replace(/https:\/\/[^"]+/g, (u) => `${local}/${u.slice(8)}`),
  );
  const good = await spawnRun(['--root', root, '--check-links']);
  assert.equal(good.code, 0, good.out);
  assert.match(good.out, /^ok +200 /m);
  writeFileSync(
    toml,
    readFileSync(toml, 'utf8').replace(`${local}/github.com/korczis/algoglyph`, `${local}/gone`),
  );
  const bad = await spawnRun(['--root', root, '--check-links']);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /^FAIL 404 .*\/gone$/m);
});

test('the MCP tool technologie: the whole section, one project, rules by query, steps', async () => {
  const { TOOLS } = await import('../../mcp/tools.mjs');
  const tool = TOOLS.find((x) => x.name === 'technologie');
  const all = await tool.run({}, ROOT);
  assert.equal(all.pages[0].path, '/technologie/');
  assert.deepEqual(Object.keys(all.pages[0]), ['path', 'title', 'description']);
  assert.equal(all.majordomus.rules.length, rulesInForce(ROOT).length);
  assert.deepEqual(all.algoglyph.balance, [], 'no order, no balance steps');
  assert.equal(all.algoglyph.sort.length, loadCenik(ROOT).services.length);
  const scope = await tool.run({ tema: 'majordomus', dotaz: 'SCOPE' }, ROOT);
  assert.ok(scope.rules.length > 0);
  assert.ok(
    scope.rules.every((r) => `${r.id} ${r.title} ${r.statement}`.toLowerCase().includes('scope')),
  );
  const order = { 'rozsviceni-s-pompou': 1 };
  const algo = await tool.run({ tema: 'algoglyph', order }, ROOT);
  assert.equal(algo.balance[0].pick, null);
  assert.equal(algo.balance.at(-1).verdict, 'rovnovaha');
  assert.equal(algo.balance.length - 1, balanceSteps(loadCenik(ROOT), order).steps.length - 1);
  assert.equal((await tool.run({ tema: 'prismatic' }, ROOT)).name, 'Prismatic');
  await assert.rejects(tool.run({ order: { nic: 1 } }, ROOT), /neznámá služba: nic/);
});
