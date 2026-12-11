// @feature pretahovana
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, tempRepo } from './helpers.mjs';

test('the README and its figure are derived, and a stale one is refused', () => {
  const root = tempRepo();
  assert.equal(
    run('scripts/readme.mjs', ['--check', '--root', root]).code,
    0,
    'the committed README is current',
  );
  const svg = readFileSync(join(root, 'docs/pretahovana.svg'), 'utf8');
  assert.match(svg, /<svg/);
  assert.ok(
    svg.includes('Rozsvícení s pompou') && svg.includes('Pauza na svařák'),
    'labels rendered',
  );
  assert.doesNotMatch(svg, /\d\.\d{2,}/, 'one decimal at most');

  const readme = join(root, 'README.md');
  writeFileSync(
    readme,
    readFileSync(readme, 'utf8')
      .replace('| **Vánoční bordel**', '| **Vánoční binec**')
      .replace(
        '<!-- generated:end matrix -->',
        ['<!-- generated:end matrix -->', '<!-- generated:begin nic -->', 'x'].join('\n') +
          '\n<!-- generated:end nic -->',
      ),
  );
  writeFileSync(join(root, 'docs/pretahovana.svg'), 'old');
  const check = run('scripts/readme.mjs', ['--check', '--root', root]);
  assert.equal(check.code, 1);
  assert.match(check.err, /stale: README.md/);
  assert.match(check.err, /stale: docs\/pretahovana.svg/);

  const write = run('scripts/readme.mjs', ['--root', root]);
  assert.match(write.out, /wrote README.md, docs\/pretahovana.svg/);
  assert.match(
    readFileSync(readme, 'utf8'),
    /<!-- generated:begin nic -->\nx\n/,
    'an unknown region is kept',
  );
  assert.match(run('scripts/readme.mjs', ['--root', root]).out, /up to date/);
});
