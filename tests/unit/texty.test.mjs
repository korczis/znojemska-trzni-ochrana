// @feature cenik
// Every service and bundle has its own long-form page; the texts live in data/texty/<id>.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'smol-toml';
import { ROOT } from './helpers.mjs';

const MIN_CHARS = 7000;
const DIR = join(ROOT, 'data/texty');
const data = parse(readFileSync(join(ROOT, 'data/services.toml'), 'utf8'));
const ids = [...data.service, ...(data.bundle ?? [])].map((item) => item.id);
const known = new Set(ids);
const read = (id) => readFileSync(join(DIR, `${id}.md`), 'utf8');

test('every service and bundle has its text', () => {
  const missing = ids.filter((id) => !existsSync(join(DIR, `${id}.md`)));
  assert.deepEqual(missing, [], `missing data/texty/<id>.md for ${missing.join(', ')}`);
});

for (const id of ids) {
  test(`${id}: long, no H1, at least two H2, links only to known ids`, (t) => {
    if (!existsSync(join(DIR, `${id}.md`))) {
      t.skip('no text yet; the first test names it');
      return;
    }
    const text = read(id);
    const chars = [...text].length;
    assert.ok(chars >= MIN_CHARS, `${id} has ${chars} characters, needs ${MIN_CHARS}`);
    const lines = text.split('\n');
    assert.deepEqual(
      lines.filter((line) => /^#\s/.test(line)),
      [],
      `${id} has an H1; the page renders the name as H1`,
    );
    const h2 = lines.filter((line) => /^##\s/.test(line));
    assert.ok(h2.length >= 2, `${id} has ${h2.length} H2 headings, needs 2`);
    const linked = [...text.matchAll(/\/znojemska-trzni-ochrana\/sluzby\/([^/)\s]+)\//g)];
    const unknown = linked.map((m) => m[1]).filter((target) => !known.has(target));
    assert.deepEqual(unknown, [], `${id} links to unknown ids`);
  });
}

test('no text in data/texty is orphaned', () => {
  const orphans = readdirSync(DIR)
    .filter((file) => file.endsWith('.md'))
    .map((file) => file.slice(0, -'.md'.length))
    .filter((id) => !known.has(id));
  const other = readdirSync(DIR).filter((file) => !file.endsWith('.md'));
  assert.deepEqual([...orphans, ...other], [], 'files in data/texty that belong to no id');
});
