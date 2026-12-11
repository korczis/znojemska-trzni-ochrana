// @feature cenik
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { argRoot, invariants, loadCenik, readToml, ROOT } from '../../scripts/lib.mjs';
import { tempRepo } from './helpers.mjs';

const DISCLAIMER = 'Orientační ceny. Nezávazná poptávka, žádná platba na webu.';

test('the price list is 50:50 and derived in order', () => {
  const c = loadCenik();
  assert.equal(c.counts.bordel, c.counts.klid);
  assert.equal(c.counts.total, c.services.length);
  for (const side of ['bordel', 'klid']) {
    const list = c.sides[side];
    assert.equal(list[0].kind, 'klasika', `${side} starts with its classic`);
    const advent = list.filter((s) => s.kind === 'advent').map((s) => s.price);
    assert.deepEqual(
      advent,
      [...advent].sort((a, b) => a - b),
      `${side} advent by price`,
    );
  }
  assert.equal(c.premium.id, 'rozsviceni-s-pompou');
  assert.equal(c.premium.price, 999);
  assert.equal(c.byPage['rozsviceni-s-pompou'].id, 'rozsviceni-s-pompou');
  assert.equal(c.sides.bordel.at(-1).kind, 'noc', 'the night premium closes its side');
  const [dvojka] = c.bundles;
  assert.equal(dvojka.full, 500);
  assert.ok(dvojka.price < dvojka.full);
});

test('invariants name every broken rule', () => {
  const raw = readToml(ROOT, 'data/services.toml');
  assert.deepEqual(invariants(raw), []);
  const broken = structuredClone(raw);
  broken.service.push({ ...broken.service[0] });
  broken.service.push({ id: 'Bad_Id', side: 'nikde', kind: 'zadny', price: 0 });
  broken.service.push({ id: 'druha-klasika', side: 'klid', kind: 'klasika', price: 10 });
  broken.service.push({ id: 'navic', side: 'bordel', kind: 'advent', price: 5 });
  broken.bundle[0].includes.push('neexistuje');
  const problems = invariants(broken).join('\n');
  for (const text of [
    'duplicate id vanocni-bordel',
    'not kebab-case',
    'unknown side nikde',
    'unknown kind zadny',
    'price 0',
    'not 50:50',
    'bordel has 2 classics',
    'klid has 2 classics',
    'includes unknown neexistuje',
  ]) {
    assert.match(problems, new RegExp(text));
  }
});

test('a price list that is not 50:50 does not build', () => {
  const root = tempRepo();
  const file = join(root, 'data/services.toml');
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace(
      'side = "klid"\nkind = "advent"\nprice = 250',
      'side = "bordel"\nkind = "advent"\nprice = 250',
    ),
  );
  assert.throws(() => loadCenik(root), /not 50:50: 8 bordel, 6 klid/);
});

test('bundles are validated like services, and no id takes a group page', () => {
  const raw = readToml(ROOT, 'data/services.toml');
  const clone = () => structuredClone(raw);
  assert.deepEqual(invariants(raw), []);
  const bad = clone();
  bad.bundle[0].id = 'Balik';
  assert.ok(invariants(bad).includes('id Balik is not kebab-case'));
  const twice = clone();
  twice.bundle[0].id = twice.service[0].id;
  assert.ok(invariants(twice).includes(`duplicate id ${twice.service[0].id}`));
  for (const slug of ['bordel', 'klid', 'balicky', 'druh']) {
    const group = clone();
    group.bundle[0].id = slug;
    assert.ok(invariants(group).includes(`id ${slug} is a group page's slug`), slug);
  }
  const service = clone();
  service.service[0].id = 'balicky';
  assert.ok(invariants(service).includes("id balicky is a group page's slug"));
  const oneSide = clone();
  oneSide.bundle[0].includes = raw.service.filter((s) => s.side === 'klid').map((s) => s.id);
  assert.ok(invariants(oneSide).includes(`${raw.bundle[0].id} is not of both sides`));
  // On a copy of the repository the refusal stops the build.
  const root = tempRepo();
  const file = join(root, 'data/services.toml');
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace(`id = "${raw.bundle[0].id}"`, 'id = "druh"'),
  );
  assert.throws(() => loadCenik(root), /id druh is a group page's slug/);
});

test('--root picks the root, else the repository', () => {
  assert.equal(argRoot(['node', 'x']), ROOT);
  assert.equal(argRoot(['node', 'x', '--root', '/tmp']), '/tmp');
});

// The street-theatre positioning (ADR 0001): no page source calls the offer fictional, an
// imaginary card, or aims an act at the neighbouring stall.
test('no data or template says fictional, imaginary or the neighbouring stall', () => {
  const walk = (dir) =>
    readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
    );
  const files = [...walk('data'), ...walk('templates'), 'zola.toml', 'package.json'];
  assert.ok(files.some((f) => f.startsWith('data/texty/')));
  for (const file of files) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    for (const word of [/fiktiv/i, /imaginárn/i, /U vedlejšího stánku/i]) {
      assert.doesNotMatch(text, word, file);
    }
  }
  assert.equal(readToml(ROOT, 'data/services.toml').meta.disclaimer, DISCLAIMER);
});
