// @feature standard-webu
// The anchor check of tests/e2e/standard.spec.mjs, on the origin production has: GitHub Pages
// serves every project of the account from one host.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deadAnchors, sitePath } from '../e2e/anchors.mjs';

const BASE = new URL('https://korczis.github.io/znojemska-trzni-ochrana/');
const IDS = new Map([
  ['', new Set(['cenik'])],
  ['technologie/algoglyph/', new Set(['postup', 'řazení'])],
]);
const judge = (...hrefs) => deadAnchors(new Map([['technologie/algoglyph/', hrefs]]), IDS, BASE);

test('a link is resolved from its page to a path below the site', () => {
  assert.equal(sitePath('../', 'technologie/algoglyph/', BASE), 'technologie/');
  assert.equal(sitePath(BASE.href, '', BASE), '');
  assert.equal(sitePath('#postup', 'technologie/algoglyph/', BASE), 'technologie/algoglyph/');
});

test('a page of another project or host is not a page of this site', () => {
  assert.equal(sitePath('https://korczis.github.io/algoglyph/#/p/timsort', '', BASE), null);
  assert.equal(sitePath('/algoglyph/', '', BASE), null);
  assert.equal(sitePath('https://example.org/znojemska-trzni-ochrana/', '', BASE), null);
});

test('a hash route of another project on the same origin is no anchor of this site', () => {
  assert.deepEqual(judge('https://korczis.github.io/algoglyph/#/p/timsort'), []);
});

test('an anchor that names an id its page has resolves', () => {
  const own = ['#postup', '#%C5%99azen%C3%AD', '../../#cenik', `${BASE}#cenik`];
  assert.deepEqual(judge(...own, '#', '#top', 'https://example.org/#x'), []);
});

test('an anchor of this site without its id is still refused, in every form of link', () => {
  const dead = ['#chybi', '../../#chybi', `${BASE}#chybi`, '/znojemska-trzni-ochrana/#/p/x'];
  assert.deepEqual(
    judge(...dead),
    dead.map((href) => `/technologie/algoglyph/: ${href} has no target`),
  );
});
