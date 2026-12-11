// @feature sluzby
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCenik, readToml } from '../../scripts/lib.mjs';
import {
  MOTIFS,
  card,
  escapeXml,
  illustration,
  motifLabels,
  palette,
  png,
  raster,
  FONT_FILES,
  seed,
  wrap,
} from '../../scripts/illustrate.mjs';
import {
  body,
  cards,
  contentFile,
  contentFiles,
  ldText,
  serviceIndex,
  servicePages,
  textBody,
} from '../../scripts/pages.mjs';
import { ROOT, tempRepo } from './helpers.mjs';

const cenik = loadCenik(ROOT);
const baseUrl = readToml(ROOT, 'zola.toml').base_url;
const pages = servicePages(cenik, baseUrl);
const byId = Object.fromEntries(pages.map((p) => [p.id, p]));
const graph = (page) => JSON.parse(page.jsonld)['@graph'];

test('every service and bundle has a page, in reading order', () => {
  assert.equal(pages.length, cenik.services.length + cenik.bundles.length);
  assert.deepEqual(
    pages.map((p) => p.id),
    [...cenik.sides.bordel, ...cenik.sides.klid, ...cenik.bundles].map((s) => s.id),
  );
  assert.equal(pages[0].prev, null);
  assert.equal(pages.at(-1).next, null);
  for (const [i, page] of pages.entries()) {
    if (i) assert.equal(page.prev.id, pages[i - 1].id);
    assert.equal(page.path, `sluzby/${page.id}/`);
    assert.equal(page.url, `${baseUrl}sluzby/${page.id}/`);
    assert.match(page.title, /znojemské vánoční trhy/);
    assert.match(page.metaDescription, /Znojm/);
    assert.ok(page.related.length > 0, page.id);
    assert.ok(page.faq.length >= 4, page.id);
  }
  assert.equal(new Set(pages.map((p) => p.title)).size, pages.length, 'unique titles');
});

test('a service is compared with its counterpart, bordel left and klid right', () => {
  const page = byId['svaty-klid'];
  assert.equal(page.counterpart.id, 'vanocni-bordel');
  assert.deepEqual([page.pair.bordel.id, page.pair.klid.id], ['vanocni-bordel', 'svaty-klid']);
  assert.equal(page.related[0].id, 'vanocni-bordel');
  assert.deepEqual(
    page.bundles.map((b) => b.id),
    ['vanocni-dvojka'],
  );
  assert.equal(page.orderQuery, 'svaty-klid:1');
  assert.match(page.faq.at(-2).a, /^Ano: Vánoční dvojka/);
  const lonely = pages.find((p) => p.type === 'service' && !p.bundles.length);
  assert.match(lonely.faq.at(-2).a, /samostatně/);
});

test('a bundle pairs what it includes and orders one of each', () => {
  const page = byId['vanocni-dvojka'];
  assert.equal(page.counterpart, null);
  assert.equal(page.sideLabel, 'Balíček');
  assert.equal(page.kindPath, 'sluzby/balicky/');
  assert.deepEqual([page.pair.bordel.id, page.pair.klid.id], ['vanocni-bordel', 'svaty-klid']);
  assert.equal(page.orderQuery, 'vanocni-bordel:1,svaty-klid:1');
  assert.match(
    page.faq.find((f) => f.q.startsWith('Co obsahuje')).a,
    /Orientačně 450.Kč místo 500.Kč/,
  );
});

test('the premium service leads to its leaflet', () => {
  assert.equal(byId['rozsviceni-s-pompou'].leaflet, 'rozsviceni-s-pompou/');
  assert.equal(byId['vanocni-bordel'].leaflet, null);
});

test('JSON-LD carries the service, its offer in CZK, the organisation and the breadcrumb', () => {
  for (const page of pages) {
    const nodes = Object.fromEntries(graph(page).map((n) => [n['@type'], n]));
    assert.equal(nodes.Service.offers.price, page.price, page.id);
    assert.equal(nodes.Service.offers.priceCurrency, 'CZK');
    assert.equal(nodes.PerformingGroup.areaServed.name, 'Znojmo');
    assert.equal(nodes.PerformingGroup.address, undefined, 'no invented address');
    assert.match(nodes.PerformingGroup.description, /vlastní stánek/);
    assert.equal(nodes.Service.offers.availability, undefined, 'no availability claim');
    assert.match(nodes.Service.offers.description, /^Orientační cena\./);
    assert.equal(nodes.BreadcrumbList.itemListElement.at(-1).item, page.url);
    assert.equal(nodes.FAQPage.mainEntity.length, page.faq.length);
  }
  assert.equal(ldText({ a: '</script>' }), '{"a":"\\u003c/script>"}');
});

test('the index groups every page by side and by kind', () => {
  const index = serviceIndex(cenik, baseUrl, pages);
  assert.deepEqual(
    index.groups.map((g) => [g.key, g.pages.length]),
    [
      ['bordel', 7],
      ['klid', 7],
      ['balicky', cenik.bundles.length],
    ],
  );
  assert.equal(
    index.kinds.reduce((n, g) => n + g.pages.length, 0),
    cenik.services.length,
  );
  assert.equal(index.count, pages.length);
  assert.equal(JSON.parse(index.jsonld)['@graph'][1].itemListElement.length, pages.length);
  assert.deepEqual(index.social, {
    image: 'og/default.png',
    alt: index.social.alt,
    width: 1200,
    height: 630,
    type: 'image/png',
  });
});

test('content files: a written text wins, else a derived body with headings', () => {
  const root = tempRepo();
  const index = serviceIndex(cenik, baseUrl, pages);
  rmSync(join(root, 'data/texty'), { recursive: true, force: true });
  assert.match(body(root, cenik, byId['ticha-noc']), /^## Co je v ceně/);
  mkdirSync(join(root, 'data/texty'), { recursive: true });
  writeFileSync(
    join(root, 'data/texty/ticha-noc.md'),
    '+++\ntitle = "x"\n+++\n# Tichá noc\n\n## Úvod\n\nText.\n',
  );
  assert.equal(body(root, cenik, byId['ticha-noc']), '## Úvod\n\nText.');
  assert.equal(textBody('---\na: 1\n---\n## A\n'), '## A');
  const files = contentFiles(root, cenik, pages, index);
  const ticha = files.find((f) => f.file === 'content/sluzby/ticha-noc.md');
  assert.match(ticha.text, /template = "sluzba.html"/);
  assert.match(ticha.text, /## Úvod/);
  assert.ok(files.some((f) => f.file === 'content/sluzby/druh/advent.md'));
  assert.equal(
    contentFile({ title: 'A "b"', description: 'd', template: 't.html', extra: { id: 'x' } }),
    '+++\ntitle = "A \\"b\\""\ndescription = "d"\ntemplate = "t.html"\n\n[extra]\nid = "x"\n+++\n',
  );
});

test('every motif draws, in every palette, and an unknown motif is refused', () => {
  const sides = ['bordel', 'klid', undefined];
  for (const [i, key] of Object.keys(MOTIFS).entries()) {
    const item = { id: `t-${key}`, side: sides[i % 3], kind: i % 2 ? 'noc' : 'klasika' };
    const svg = illustration({ ...item, motifs: [key] }, `alt ${key}`);
    assert.match(svg, /^<svg[^>]+viewBox="0 0 400 300"/, key);
    assert.match(svg, new RegExp(`<title>alt ${key}</title>`));
    assert.ok(MOTIFS[key].label.length > 2, key);
  }
  for (const n of [2, 3]) {
    const motifs = Object.keys(MOTIFS).slice(0, n);
    assert.match(illustration({ id: 'x', side: 'klid', kind: 'advent', motifs }, 'a'), /<svg/);
  }
  assert.throws(
    () => illustration({ id: 'x', side: 'klid', motifs: ['drak'] }, 'a'),
    /unknown motif drak/,
  );
  assert.equal(palette({ side: 'klid', kind: 'noc' }).ground, '#111111');
  assert.deepEqual(motifLabels(['zare']), ['řetěz světel v plné záři']);
  assert.equal(seed('a'), seed('a'));
  assert.equal(escapeXml('<a & "b">'), '&lt;a &amp; &quot;b&quot;&gt;');
});

test('the rozsvícení motifs are a fanfare and a chain of lights, never fire', () => {
  const item = cenik.services.find((s) => s.id === 'rozsviceni-s-pompou');
  assert.deepEqual(item.motifs, ['fanfara', 'zare']);
  assert.doesNotMatch(byId['rozsviceni-s-pompou'].alt, /oheň|plamen|hoř/);
});

test('wrap keeps a one-letter word with the next', () => {
  assert.deepEqual(wrap('Rozsvícení s pompou', 14), ['Rozsvícení', 's\u00a0pompou']);
  assert.deepEqual(wrap('a b c', 99), ['a\u00a0b c']);
});

test('social cards are 1200x630 PNGs, with a default and an index card', async () => {
  const list = cards(cenik, pages);
  assert.deepEqual(
    list.slice(-2).map((c) => c.file),
    ['og/sluzby.png', 'og/default.png'],
  );
  assert.equal(list.length, pages.length + 2);
  const svg = card(
    { id: 'x', name: 'Rozsvícení s pompou', side: 'bordel', kind: 'klasika', motifs: ['kelimek'] },
    { alt: 'a', eyebrow: 'E', price: '1 Kč', brand: 'B', disclaimer: 'D' },
  );
  const bytes = await png(svg);
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 630);
});

test('the card text is drawn with the vendored font, never lost to a missing system font', async () => {
  for (const f of FONT_FILES) assert.ok(existsSync(f), f);
  const item = { id: 'x', side: 'klid', kind: 'klasika', motifs: ['kelimek'] };
  const text = { alt: 'a', eyebrow: 'E', price: '1 Kč', brand: 'B', disclaimer: 'D' };
  // Ink in the title area (x 680-1180, y 175-240): the pixels that are not the paper.
  const ink = async (name) => {
    const img = await raster(card({ ...item, name }, text));
    const { width } = img;
    const pixels = img.pixels; // a getter that copies: read it once
    const paper = [0xf4, 0xef, 0xe4];
    let n = 0;
    for (let y = 175; y < 240; y += 1) {
      for (let x = 680; x < 1180; x += 1) {
        const i = (y * width + x) * 4;
        if (paper.some((v, k) => Math.abs(pixels[i + k] - v) > 24)) n += 1;
      }
    }
    return n;
  };
  assert.equal(await ink(''), 0, 'no title, no ink: the measure sees only text');
  assert.ok((await ink('Svatý klid')) > 1500, 'the title is drawn');
});
