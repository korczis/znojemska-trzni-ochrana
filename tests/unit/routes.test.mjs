// @feature standard-webu
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DESCRIPTION,
  HOME,
  TITLE,
  clip,
  fitDescription,
  fitTitle,
  llms,
  routes,
  shortName,
} from '../../scripts/routes.mjs';
import { contentPages } from '../../scripts/vitrina.mjs';
import { readToml } from '../../scripts/lib.mjs';
import { ROOT } from './helpers.mjs';

const len = (s) => [...s].length;
const config = readToml(ROOT, 'zola.toml');
const all = routes(ROOT);

test('clip cuts at a word and marks the cut', () => {
  assert.equal(clip('krátký text', 20), 'krátký text');
  assert.equal(clip('jedna dvě tři čtyři pět', 14), 'jedna dvě tři…');
  assert.ok(len(clip('jedna dvě tři čtyři pět', 14)) <= 14);
  // One long word: cut inside it rather than lose more than half.
  assert.equal(clip('Supercalifragilistic', 10), 'Supercali…');
  assert.equal(clip('a, b, c, d', 6), 'a, b…');
});

test('a title carries the site name when both fit, else the title alone or clipped', () => {
  const site = 'Znojemská tržní ochrana';
  assert.equal(fitTitle(site, site), site);
  assert.equal(fitTitle('API a MCP', site), `API a MCP · ${site}`);
  const long = 'Vánoční bordel · Bordel pro znojemské vánoční trhy';
  assert.equal(fitTitle(long, site), long);
  const huge = 'Slovo '.repeat(20).trim();
  assert.ok(len(fitTitle(huge, site)) <= TITLE.max);
  assert.ok(fitTitle(huge, site).endsWith('…'));
  // Too short alone and too long with the name: the name is clipped in.
  assert.ok(len(fitTitle('Ab', 'x'.repeat(80))) <= TITLE.max);
});

test('a description keeps whole sentences up to 170 characters, a short one gets the site one', () => {
  const fallback = 'Pouliční divadlo pro váš stánek na znojemských adventních trzích.';
  assert.equal(fitDescription('Krátký popis.', fallback), `Krátký popis. ${fallback}`);
  const sentences = `${'První věta je docela dlouhá a nese obsah stránky. '.repeat(4)}Poslední věta.`;
  const fitted = fitDescription(sentences, fallback);
  assert.ok(len(fitted) <= DESCRIPTION.max && len(fitted) >= DESCRIPTION.min, fitted);
  assert.ok(fitted.endsWith('.'));
  const oneSentence = `${'slovo '.repeat(40)}konec`;
  const clipped = fitDescription(oneSentence, fallback);
  assert.ok(clipped.endsWith('…') && len(clipped) <= DESCRIPTION.max);
});

test('a short name ends at the first separator', () => {
  assert.equal(shortName('Bordel: služby pro znojemské vánoční trhy'), 'Bordel');
  assert.equal(shortName('Vánoční bordel · Bordel pro trhy'), 'Vánoční bordel');
  assert.equal(
    shortName('Dorovnání 50:50 krok za krokem: hladový'),
    'Dorovnání 50:50 krok za krokem',
  );
});

test('every rendered page is a route with a fitting title, description and trail', () => {
  const pages = contentPages(ROOT).filter((p) => !p.redirect);
  assert.deepEqual(Object.keys(all).sort(), pages.map((p) => p.path).sort());
  for (const r of Object.values(all)) {
    assert.ok(len(r.title) >= TITLE.min && len(r.title) <= TITLE.max, `${r.path}: ${r.title}`);
    assert.ok(len(r.ogTitle) <= TITLE.max && r.title.startsWith(r.ogTitle.replace('…', '')));
    assert.ok(
      len(r.description) >= DESCRIPTION.min && len(r.description) <= DESCRIPTION.max,
      `${r.path}: ${r.description}`,
    );
    assert.equal(r.url, `${config.base_url}${r.path.slice(1)}`);
    if (r.path === '/') {
      assert.deepEqual(r.crumbs, []);
      continue;
    }
    assert.equal(r.crumbs[0].name, HOME);
    assert.equal(r.crumbs.at(-1).path, r.path);
    for (const c of r.crumbs) assert.ok(all[c.path], `${r.path}: crumb ${c.path} is a page`);
  }
  // A redirect (an alias) is never a route; a crumb name can be set in front matter.
  assert.equal(all['/zapal-stanek/'], undefined);
  assert.equal(all['/sluzby/'].name, 'Služby');
  assert.equal(all['/vitrina/'].title, `Výkladní skříň: jak je web postavený · ${config.title}`);
  assert.equal(all['/vitrina/'].ogTitle, 'Výkladní skříň: jak je web postavený');
});

test('llms.txt names the site and links every route with its description', () => {
  const text = llms(all, ROOT);
  assert.ok(text.startsWith(`# ${config.title}\n\n> ${config.description}\n`));
  for (const r of Object.values(all)) assert.ok(text.includes(`](${r.url}): ${r.description}`));
  assert.match(text, /## Optional/);
  assert.ok(text.includes(`${config.base_url}sitemap.xml`));
});

test('the lockfile resolves every package from the public registry', () => {
  const lock = readFileSync(join(ROOT, 'yarn.lock'), 'utf8');
  const hosts = [...lock.matchAll(/resolved "([^"]+)"/g)].map((m) => new URL(m[1]).host);
  assert.ok(hosts.length > 0);
  const foreign = [...new Set(hosts)].filter(
    (h) => !['registry.yarnpkg.com', 'registry.npmjs.org'].includes(h),
  );
  assert.deepEqual(foreign, [], 'yarn.lock names a registry other than the public one');
});
