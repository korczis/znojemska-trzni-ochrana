// The at-finish gate: every verdict (0 done, 10 not yet, 12 cannot tell) from injected facts, the
// gathering over fakes, and the real git, fetch and gh wrappers against a scratch repository, a
// local HTTP server and a fake gh on PATH. No test reaches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DONE,
  JOBS,
  NOT_YET,
  UNKNOWN,
  gather,
  newestRun,
  options,
  passedJobs,
  realDeps,
  verdict,
} from '../../scripts/deployed.mjs';
import { ROOT, run } from './helpers.mjs';

const HEAD = 'a'.repeat(40);
const SERVED = 'b'.repeat(40);
const ALL = [...JOBS];

test('passedJobs: the required jobs that passed in one run, in the required order', () => {
  assert.equal(passedJobs(null), null);
  const jobs = [
    { name: 'Deploy', conclusion: 'success' },
    { name: 'CI', conclusion: 'success' },
    { name: 'Verify production', conclusion: 'cancelled' },
    { name: 'Other', conclusion: 'success' },
  ];
  assert.deepEqual(passedJobs(jobs), ['CI', 'Deploy']);
});

test('newestRun: the run created last, whatever order gh lists them in', () => {
  assert.equal(newestRun([]), null);
  const list = [
    { databaseId: 1, createdAt: '2026-12-01T10:00:00Z' },
    { databaseId: 3, createdAt: '2026-12-03T10:00:00Z' },
    { databaseId: 2, createdAt: '2026-12-02T10:00:00Z' },
  ];
  assert.equal(newestRun(list).databaseId, 3);
});

test('verdict: every reason has its code', () => {
  const v = (facts) => verdict({ head: HEAD, ...facts });
  assert.deepEqual(verdict({ rev: 'nope', head: null }), {
    code: UNKNOWN,
    line: 'cannot resolve nope to a commit',
  });
  assert.equal(verdict({ head: null }).line, 'cannot resolve HEAD to a commit');
  assert.equal(v({ onTrunk: null }).code, UNKNOWN);
  assert.equal(v({ onTrunk: false }).code, NOT_YET);
  assert.equal(v({ onTrunk: true, served: null }).code, UNKNOWN);
  assert.equal(v({ onTrunk: true, served: SERVED, contained: null }).code, UNKNOWN);
  assert.equal(v({ onTrunk: true, served: SERVED, contained: false }).code, NOT_YET);
  const served = { onTrunk: true, served: SERVED, contained: true };
  assert.equal(v({ ...served, passed: null }).code, UNKNOWN);
  const partial = v({ ...served, passed: ['CI', 'Deploy'] });
  assert.deepEqual(partial, { code: NOT_YET, line: 'on bbbbbbb not passed: Verify production' });
  const done = v({ ...served, passed: ALL });
  assert.equal(done.code, DONE);
  assert.match(done.line, /^HEAD aaaaaaa is on main, served in bbbbbbb/);
});

// A fake world: answers keyed by the command line. Run i (1-based) is created on day i, so the
// last entry of `runs` is the newest; gh lists them oldest first to prove the order is ours.
function fakes({ gitOk = {}, text = SERVED, runs = [[]], ghThrows = false, gitThrows } = {}) {
  const calls = [];
  return {
    calls,
    git: (args) => {
      calls.push(args.join(' '));
      if (gitThrows) throw new Error('fatal: not a commit');
      return HEAD;
    },
    gitOk: (args) => {
      calls.push(args.join(' '));
      const key = Object.keys(gitOk).find((k) => args.join(' ').startsWith(k));
      return key === undefined ? true : gitOk[key];
    },
    fetchText: async (url) => {
      calls.push(url);
      return text;
    },
    gh: (args) => {
      calls.push(`gh ${args.join(' ')}`);
      if (ghThrows) throw new Error('gh failed');
      if (args[1] === 'list') {
        return runs.map((_, i) => ({ databaseId: i + 1, createdAt: `2026-12-0${i + 1}T00:00Z` }));
      }
      return { jobs: runs[Number(args[2]) - 1] };
    },
  };
}

test('gather: resolves the revision strictly, and cannot tell when it does not resolve', async () => {
  const world = fakes({ gitThrows: true });
  const facts = await gather(world, { head: '--all' });
  assert.deepEqual(facts, {
    rev: '--all',
    head: null,
    onTrunk: null,
    served: null,
    contained: null,
    passed: null,
  });
  assert.deepEqual(world.calls, ['rev-parse --verify --end-of-options --all^{commit}']);
  assert.equal(verdict(facts).code, UNKNOWN);
});

test('gather: stops at the first fact it cannot establish', async () => {
  const noFetch = await gather(fakes({ gitOk: { 'fetch --quiet origin main': null } }));
  assert.deepEqual(noFetch, {
    rev: 'HEAD',
    head: HEAD,
    onTrunk: null,
    served: null,
    contained: null,
    passed: null,
  });
  const off = await gather(fakes({ gitOk: { 'merge-base --is-ancestor': false } }));
  assert.equal(off.onTrunk, false);
  assert.equal((await gather(fakes({ text: null }))).served, null);
  assert.equal((await gather(fakes({ text: 'not a sha' }))).served, null);
});

test('gather: fetches a served commit it does not know, then judges containment', async () => {
  const world = fakes({ gitOk: { 'cat-file': false } });
  const unknown = await gather(world, { site: 'http://x/' });
  assert.equal(unknown.contained, null);
  assert.ok(world.calls.includes(`fetch --quiet origin ${SERVED}`));
  const urls = world.calls.filter((c) => c.startsWith('http://x/revision.txt?nocache='));
  assert.equal(urls.length, 1);
  assert.match(urls[0], new RegExp(`nocache=${HEAD}-\\d+-[0-9a-z]+$`));
  await gather(world, { site: 'http://x/' });
  const again = world.calls.filter((c) => c.startsWith('http://x/revision.txt?nocache='));
  assert.notEqual(again[1], again[0], 'every call asks a URL no cache has seen');
  const ancestor = `merge-base --is-ancestor ${HEAD} ${SERVED}`;
  const without = await gather(fakes({ gitOk: { [ancestor]: false } }));
  assert.equal(without.served, SERVED);
  assert.equal(without.contained, false);
});

test('gather: judges the newest Pages run of the served commit, and only that one', async () => {
  const green = ALL.map((name) => ({ name, conclusion: 'success' }));
  const world = fakes({ runs: [green] });
  assert.deepEqual((await gather(world, { repo: 'o/r' })).passed, ALL);
  const ghCalls = world.calls.filter((c) => c.startsWith('gh '));
  assert.deepEqual(ghCalls, [
    `gh run list --repo o/r --workflow pages.yml --commit ${SERVED} --limit 20 --json databaseId,createdAt`,
    'gh run view 1 --repo o/r --json jobs',
  ]);

  // A later run of the same commit (a workflow_dispatch) failed Verify production: not yet.
  const red = green.map((j) =>
    j.name === 'Verify production' ? { ...j, conclusion: 'failure' } : j,
  );
  const later = await gather(fakes({ runs: [green, red] }));
  assert.deepEqual(later.passed, ['CI', 'Deploy']);
  assert.equal(verdict(later).code, NOT_YET);
  // An older red run does not outvote the newest green one.
  assert.deepEqual((await gather(fakes({ runs: [red, green] }))).passed, ALL);

  const none = await gather(fakes({ runs: [] }));
  assert.deepEqual(none.passed, []);
  assert.equal(verdict(none).code, NOT_YET);
  assert.equal((await gather(fakes({ ghThrows: true }))).passed, null);
});

test('options: --head, --site and --repo', () => {
  assert.deepEqual(options(['--site', 'http://s/', '--head', 'abc']), {
    head: 'abc',
    site: 'http://s/',
    repo: undefined,
  });
  assert.equal(options([]).repo, undefined);
});

function scratchGit() {
  const dir = mkdtempSync(join(tmpdir(), 'zto-dep-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x');
  return { dir, head: git('rev-parse', 'HEAD') };
}

test('realDeps: git, gitOk, fetchText and gh against real processes', async () => {
  const { dir, head } = scratchGit();
  const deps = realDeps(dir);
  assert.equal(deps.git(['rev-parse', 'HEAD']), head);
  assert.equal(deps.gitOk(['merge-base', '--is-ancestor', head, head]), true);
  assert.equal(
    deps.gitOk(['diff', '--quiet', '--no-index', '/dev/null', join(dir, '.git/HEAD')]),
    false,
  );
  assert.equal(deps.gitOk(['fetch', '--quiet', 'origin', 'main']), null);

  const server = createServer((req, res) => {
    if (req.url.startsWith('/revision.txt')) res.end(`${head}\n`);
    else res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal(await deps.fetchText(`${base}/revision.txt`), `${head}\n`);
  assert.equal(await deps.fetchText(`${base}/missing`), null);
  await new Promise((resolve) => server.close(resolve));
  assert.equal(await deps.fetchText(`${base}/revision.txt`), null);

  const bin = join(dir, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho \'{"jobs":[]}\'\n');
  chmodSync(join(bin, 'gh'), 0o755);
  const path = process.env.PATH;
  process.env.PATH = `${bin}:${path}`;
  try {
    assert.deepEqual(deps.gh(['run', 'view', '1']), { jobs: [] });
  } finally {
    process.env.PATH = path;
  }
});

test('the entry point prints one line and exits 12 when origin cannot be fetched', () => {
  const { dir } = scratchGit();
  const r = run('scripts/deployed.mjs', ['--site', 'http://127.0.0.1:9/'], { cwd: dir });
  assert.equal(r.code, UNKNOWN);
  assert.equal(r.out, 'cannot fetch origin/main\n');
});

test('the entry point exits 12 on a revision that does not resolve', () => {
  const { dir } = scratchGit();
  const r = run('scripts/deployed.mjs', ['--head', 'no-such-rev'], { cwd: dir });
  assert.equal(r.code, UNKNOWN);
  assert.equal(r.out, 'cannot resolve no-such-rev to a commit\n');
});

test('the entry point judges when started through a symlinked path, never a silent 0', () => {
  const { dir } = scratchGit();
  const link = join(dir, 'linked-scripts');
  symlinkSync(join(ROOT, 'scripts'), link);
  let code = 0;
  let out = '';
  try {
    out = execFileSync(process.execPath, [join(link, 'deployed.mjs'), '--head', 'nope'], {
      cwd: dir,
      encoding: 'utf8',
    });
  } catch (e) {
    code = e.status;
    out = e.stdout;
  }
  assert.equal(code, UNKNOWN);
  assert.equal(out, 'cannot resolve nope to a commit\n');
});
