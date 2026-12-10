// The coverage gate, proven on a scratch repository against real V8 readings: a line no test
// ran is refused by file and line, a covered file passes, a stale browser reading and an
// exemption without a reason are refused, an exemption is listed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { judgedLine } from '../../scripts/coverage.mjs';
import { run } from './helpers.mjs';

function scratch(body) {
  const root = mkdtempSync(join(tmpdir(), 'zto-cov-'));
  for (const dir of ['static/js', 'scripts', 'mcp', 'data'])
    mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, 'scripts/a.mjs'), body);
  writeFileSync(join(root, 'zola.toml'), '');
  const cov = join(root, 'cov');
  spawnSync(process.execPath, [join(root, 'scripts/a.mjs')], {
    env: { ...process.env, NODE_V8_COVERAGE: join(cov, 'node') },
  });
  return { root, cov };
}

const BODY = (call) =>
  [
    'export function used() {',
    '  return 1;',
    '}',
    'function unused() {',
    '  return 2;',
    '}',
    'used();',
    call ? 'unused();' : '',
  ].join('\n');

test('a line no test ran is refused by file and line', () => {
  const { root, cov } = scratch(BODY(false));
  const r = run('scripts/coverage.mjs', ['--root', root, '--dir', cov]);
  assert.equal(r.code, 1);
  assert.match(r.err, /scripts\/a\.mjs: no test ran line 4, 5/);
});

test('a covered file passes, a file nothing loaded is refused whole', () => {
  const { root, cov } = scratch(BODY(true));
  assert.equal(run('scripts/coverage.mjs', ['--root', root, '--dir', cov]).code, 0);
  writeFileSync(join(root, 'mcp/b.mjs'), 'export const b = 1;\n');
  const r = run('scripts/coverage.mjs', ['--root', root, '--dir', cov]);
  assert.match(r.err, /mcp\/b\.mjs: no test ran line 1/);
});

test('exemptions need a reason and are listed; a stale browser reading is refused', () => {
  const { root, cov } = scratch(BODY(true));
  writeFileSync(join(root, 'static/js/c.mjs'), 'export const c = 1;\n');
  mkdirSync(join(cov, 'browser'));
  writeFileSync(
    join(cov, 'browser/x.json'),
    JSON.stringify([
      { url: 'http://127.0.0.1:1/site/js/c.mjs', source: 'export const c = 2;\n', functions: [] },
      { url: 'http://127.0.0.1:1/site/js/vendor/v.js', source: '', functions: [] },
    ]),
  );
  writeFileSync(
    join(root, 'data/coverage-exemptions.toml'),
    '[[exempt]]\nfile = "mcp/none.mjs"\nreason = "fixture"\n[[exempt]]\nfile = "static/js/c.mjs"\n',
  );
  const r = run('scripts/coverage.mjs', ['--root', root, '--dir', cov]);
  assert.equal(r.code, 1);
  assert.match(r.out, /exempt mcp\/none\.mjs: fixture/);
  assert.match(r.err, /exemption for static\/js\/c\.mjs has no reason/);
  assert.match(r.err, /static\/js\/c\.mjs: the browser ran another version/);
});

test('a browser reading of the file on disk counts', () => {
  const { root, cov } = scratch(BODY(true));
  const source = 'export const c = 1;\n';
  writeFileSync(join(root, 'static/js/c.mjs'), source);
  mkdirSync(join(cov, 'browser'));
  writeFileSync(
    join(cov, 'browser/x.json'),
    JSON.stringify([
      {
        url: 'http://127.0.0.1:1/site/js/c.mjs',
        source,
        functions: [{ ranges: [{ startOffset: 0, endOffset: source.length, count: 1 }] }],
      },
    ]),
  );
  const r = run('scripts/coverage.mjs', ['--root', root, '--dir', cov]);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /every judged line ran/);
});

test('blank lines, comments and punctuation are not judged', () => {
  for (const line of ['', '  // x', ' * y', '/* z', '});', '  ],'])
    assert.equal(judgedLine(line), false);
  assert.equal(judgedLine('x();'), true);
});
