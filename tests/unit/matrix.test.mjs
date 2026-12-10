// @feature matice
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeMatrix, handWritten, pageSources } from '../../scripts/matrix.mjs';
import { ROOT, run, tempRepo } from './helpers.mjs';

test('the repository has no gap', () => {
  const m = computeMatrix(ROOT);
  assert.equal(m.gaps, 0, m.problems.join('\n'));
  const out = run('scripts/matrix.mjs', ['--check']).out;
  assert.match(out, /7 features, 0 gaps/);
});

test('every kind of gap is found and refused', () => {
  const root = tempRepo();
  const edit = (file, from, to) => {
    const text = readFileSync(join(root, file), 'utf8');
    assert.ok(text.includes(from), `${file} has ${from}`);
    writeFileSync(join(root, file), text.replace(from, to));
  };
  edit('tests/e2e/leaflet.spec.mjs', '@feature zapal-stanek', '@feature nic');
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
    'zapal-stanek.tests',
    'zapal-stanek.deployed',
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
  assert.equal(handWritten('a<!-- generated:begin x -->\nb\n<!-- generated:end x -->c'), 'ac');
  assert.equal(pageSources(ROOT, '/#cenik').template, 'templates/index.html');
  assert.equal(pageSources(ROOT, '/api/').template, 'templates/api.html');
  assert.equal(pageSources(ROOT, '/nic/').content, '');
});
