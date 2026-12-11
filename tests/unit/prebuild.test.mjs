// @feature api-mcp
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, run, tempRepo } from './helpers.mjs';
import { readToml } from '../../scripts/lib.mjs';
import { TOOLS } from '../../mcp/tools.mjs';

const json = (root, file) => JSON.parse(readFileSync(join(root, file), 'utf8'));

test('prebuild derives the API, the vendored scripts and the revision', () => {
  const root = tempRepo();
  const sha = 'a'.repeat(40);
  const { code, out } = run('scripts/prebuild.mjs', ['--root', root], { env: { GITHUB_SHA: sha } });
  assert.equal(code, 0, out);
  const features = readToml(ROOT, 'data/features.toml').feature.length;
  assert.match(out, new RegExp(`14 services, ${features} features, 0 gaps`));
  assert.equal(readFileSync(join(root, 'static/revision.txt'), 'utf8'), `${sha}\n`);
  const cenik = json(root, 'static/api/v1/cenik.json');
  const api = json(root, 'static/api/openapi.json');
  assert.equal(api.servers[0].url, 'https://korczis.github.io/znojemska-trzni-ochrana');
  for (const path of Object.keys(api.paths).filter((p) => p.endsWith('.json'))) {
    assert.ok(readFileSync(join(root, 'static', path)), `${path} exists`);
  }
  assert.equal(cenik.counts.total, 14);
  const vitrina = json(root, 'static/api/v1/vitrina.json');
  assert.match(out, new RegExp(`${vitrina.counts.nodes} pages in the showcase map`));
  assert.deepEqual(
    json(root, 'static/api/v1/mcp-tools.json').tools.map((t) => t.name),
    TOOLS.map((t) => t.name),
  );
  assert.ok(readFileSync(join(root, 'static/js/vendor/echarts.min.js')).length > 100000);
});

test('without GITHUB_SHA the revision is git HEAD', () => {
  const root = tempRepo();
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
  git('init', '-q');
  git(
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@example.invalid',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'x',
  );
  const { code } = run('scripts/prebuild.mjs', ['--root', root], { env: { GITHUB_SHA: '' } });
  assert.equal(code, 0);
  assert.equal(
    readFileSync(join(root, 'static/revision.txt'), 'utf8').trim(),
    git('rev-parse', 'HEAD'),
  );
});
