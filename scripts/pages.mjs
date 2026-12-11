// The service pages: one page per service and per bundle at /sluzby/<id>/, a page per side
// (/sluzby/bordel/, /sluzby/klid/, /sluzby/balicky/) and per kind (/sluzby/druh/<kind>/), and
// the index /sluzby/. Everything a page shows, links to and tells search engines is derived
// here from the price list (scripts/lib.mjs loadCenik); scripts/prebuild.mjs writes the content
// files, the JSON the templates render (/api/v1/sluzby/<id>.json, /api/v1/sluzby.json) and the
// images. Prices go through static/js/quote.mjs, the one pricing logic.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatKc, formatOrder } from '../static/js/quote.mjs';
import { motifLabels } from './illustrate.mjs';

export const PLACE = 'Znojmo';
export const MARKETS = 'znojemské vánoční trhy';
export const BUNDLE_LABEL = 'Balíček';
export const CARD = { width: 1200, height: 630, type: 'image/png' };

const sidePath = (side) => `sluzby/${side ?? 'balicky'}/`;
const kindPath = (kind) => (kind === 'balicek' ? 'sluzby/balicky/' : `sluzby/druh/${kind}/`);

const ref = (p) => ({
  id: p.id,
  name: p.name,
  path: p.path,
  illustration: p.illustration,
  alt: p.alt,
  priceLine: p.priceLine,
  side: p.side,
  sideLabel: p.sideLabel,
  sidePath: p.sidePath,
  kindLabel: p.kindLabel,
  kindPath: p.kindPath,
  description: p.description,
  rank: p.rank,
});

// JSON for a <script type="application/ld+json">: never closes the element early.
export const ldText = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

export function organization(cenik, baseUrl) {
  return {
    '@type': 'PerformingGroup',
    '@id': `${baseUrl}#organizace`,
    name: cenik.meta.name,
    url: baseUrl,
    slogan: cenik.meta.motto,
    description:
      `Pouliční divadlo pro ${MARKETS}: humorná vystoupení, která si stánkař objedná pro svůj ` +
      `vlastní stánek. ${cenik.meta.disclaimer}`,
    areaServed: { '@type': 'City', name: PLACE },
  };
}

// The page of one service or bundle, without its neighbours (see servicePages).
function basePage(cenik, baseUrl, item, type) {
  const side = type === 'service' ? item.side : null;
  const kind = type === 'service' ? item.kind : 'balicek';
  const sideLabel = side ? cenik.labels.sides[side].label : BUNDLE_LABEL;
  const kindLabel = type === 'service' ? cenik.labels.kinds[kind] : BUNDLE_LABEL;
  const priceText = formatKc(item.price);
  const priceLine = type === 'service' ? `${priceText} / ${item.unit}` : priceText;
  const path = `sluzby/${item.id}/`;
  const sideRank = side ? cenik.sides[side].findIndex((s) => s.id === item.id) : -1;
  const ids = type === 'service' ? [item.id] : item.includes;
  const order = Object.fromEntries(ids.map((id) => [id, 1]));
  return {
    id: item.id,
    type,
    name: item.name,
    side,
    sideLabel,
    sidePath: sidePath(side),
    kind,
    kindLabel,
    kindPath: kindPath(kind),
    price: item.price,
    priceText,
    priceLine,
    unit: item.unit ?? null,
    description: item.description,
    motifs: item.motifs,
    alt: `Linoryt ke službě ${item.name}: ${motifLabels(item.motifs).join(', ')}`,
    rank: sideRank >= 0 ? sideRank + 1 : null,
    path,
    url: `${baseUrl}${path}`,
    illustration: `ilustrace/${item.id}.svg`,
    og: `og/${item.id}.png`,
    ogUrl: `${baseUrl}og/${item.id}.png`,
    title: `${item.name} · ${sideLabel} pro ${MARKETS}`,
    metaDescription:
      `${item.name} za ${priceLine}: ${item.description} ${sideLabel} pro adventní trhy ve ` +
      `Znojmě · ${cenik.meta.name}. ${cenik.meta.disclaimer}`,
    order,
    orderQuery: formatOrder(order),
    includes: type === 'bundle' ? item.includes : [],
    full: item.full ?? null,
    leaflet: item.page ? `${item.page}/` : null,
    breadcrumbs: [
      { name: 'Ceník', path: '' },
      { name: 'Služby', path: 'sluzby/' },
      { name: sideLabel, path: sidePath(side) },
      { name: item.name, path },
    ],
  };
}

// Questions a reader of the page asks, answered from the price list alone.
export function faq(cenik, page) {
  const out = [
    {
      q: `Pro koho se ${page.name} hraje?`,
      a: `Pro váš vlastní stánek, s vaším souhlasem. ${page.name} je humorné pouliční vystoupení ${cenik.meta.name} pro ${MARKETS}; nikdy nemíří na sousední stánky, zákazníky ani kolemjdoucí.`,
    },
    {
      q: `Kolik stojí ${page.name}?`,
      a: `Orientačně ${page.priceLine}. Kalkulačka na této stránce spočítá víc kusů; poptávka na úvodní stránce sečte všechna vystoupení i se slevami balíčků. ${cenik.meta.disclaimer}`,
    },
  ];
  if (page.counterpart) {
    out.push({
      q: `Co je protějšek služby ${page.name}?`,
      a: `${page.counterpart.name} (${page.counterpart.sideLabel}, ${page.counterpart.priceLine}): vystoupení stejného pořadí na druhé straně ceníku. Trh je v rovnováze, když bordel tvoří 50 % ± 5 % poptávky.`,
    });
  }
  if (page.type === 'bundle') {
    out.push({
      q: `Co obsahuje ${page.name}?`,
      a: `${page.included.map((p) => p.name).join(' a ')}. Orientačně ${page.priceText} místo ${formatKc(page.full)}.`,
    });
  } else {
    out.push({
      q: `Patří ${page.name} do balíčku?`,
      a: page.bundles.length
        ? `Ano: ${page.bundles.map((b) => `${b.name} (${b.priceLine})`).join(', ')}.`
        : `Ne, ${page.name} se poptává samostatně.`,
    });
  }
  out.push({
    q: `Jak ${page.name} poptat?`,
    a: `Tlačítkem Poptat vystoupení: otevře nezávaznou poptávku na úvodní stránce s tímto vystoupením. Poptávka žije v adrese, takže odkaz můžete uložit nebo poslat dál. Termín a místo domluvíme v odpovědi; web nic nerezervuje a nic neúčtuje.`,
  });
  return out;
}

function jsonld(cenik, baseUrl, page, byId) {
  const city = { '@type': 'City', name: PLACE };
  const offer = {
    '@type': 'Offer',
    description: `Orientační cena. ${cenik.meta.disclaimer}`,
    price: page.price,
    priceCurrency: 'CZK',
    url: page.url,
    areaServed: city,
    ...(page.unit && {
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: page.price,
        priceCurrency: 'CZK',
        unitText: page.unit,
      },
    }),
  };
  const service = {
    '@type': 'Service',
    '@id': `${page.url}#sluzba`,
    name: page.name,
    description: page.description,
    disambiguatingDescription: cenik.meta.disclaimer,
    serviceType: page.kindLabel,
    category: page.sideLabel,
    url: page.url,
    image: page.ogUrl,
    provider: { '@id': `${baseUrl}#organizace` },
    areaServed: city,
    offers: offer,
    ...(page.includes.length && {
      isRelatedTo: page.includes.map((id) => ({
        '@type': 'Service',
        '@id': `${byId[id].url}#sluzba`,
      })),
    }),
  };
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: page.breadcrumbs.map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: b.name,
      item: `${baseUrl}${b.path}`,
    })),
  };
  const questions = {
    '@type': 'FAQPage',
    mainEntity: page.faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [organization(cenik, baseUrl), service, breadcrumb, questions],
  };
}

// Every service page in reading order (bordel, then klid, then the bundles), each with its
// neighbours: previous and next in that order, the counterpart of the same rank on the other
// side, the others of the same kind, the bundles that include it, the pair it is compared in
// (bordel left, klid right) and a carousel of related pages.
export function servicePages(cenik, baseUrl) {
  const plain = [
    ...cenik.sides.bordel.map((s) => basePage(cenik, baseUrl, s, 'service')),
    ...cenik.sides.klid.map((s) => basePage(cenik, baseUrl, s, 'service')),
    ...cenik.bundles.map((b) => basePage(cenik, baseUrl, b, 'bundle')),
  ];
  const byId = Object.fromEntries(plain.map((p) => [p.id, p]));
  return plain.map((page, i) => {
    const other = page.side === 'bordel' ? 'klid' : 'bordel';
    const counterpart = page.side ? byId[cenik.sides[other][page.rank - 1].id] : null;
    const sameKind = plain.filter(
      (p) => p.type === 'service' && p.kind === page.kind && p.id !== page.id,
    );
    const bundles = plain.filter((p) => p.includes.includes(page.id));
    const included = page.includes.map((id) => byId[id]);
    const pairOf = counterpart ? [page, counterpart] : included;
    const related = [counterpart, ...included, ...bundles, ...sameKind]
      .filter(Boolean)
      .filter((p, j, all) => all.findIndex((q) => q.id === p.id) === j);
    const full = {
      ...page,
      prev: i > 0 ? ref(plain[i - 1]) : null,
      next: i < plain.length - 1 ? ref(plain[i + 1]) : null,
      counterpart: counterpart && ref(counterpart),
      sameKind: sameKind.map(ref),
      bundles: bundles.map(ref),
      included: included.map(ref),
      related: related.map(ref),
      pair: {
        bordel: ref(pairOf.find((p) => p.side === 'bordel')),
        klid: ref(pairOf.find((p) => p.side === 'klid')),
      },
    };
    full.faq = faq(cenik, full);
    full.jsonld = ldText(jsonld(cenik, baseUrl, full, byId));
    return full;
  });
}

// The groups of the index: each side and the bundles, and each kind; every group is a page.
export function serviceIndex(cenik, baseUrl, pages) {
  const group = (family, key, label, lead, list, path) => ({
    family,
    key,
    label,
    lead,
    path,
    url: `${baseUrl}${path}`,
    title: `${label}: služby pro ${MARKETS}`,
    description: `${lead} ${list.length}× ${label.toLowerCase()} pro adventní trhy ve Znojmě · ${cenik.meta.name}. ${cenik.meta.disclaimer}`,
    pages: list.map(ref),
  });
  const sides = ['bordel', 'klid'].map((side) =>
    group(
      'side',
      side,
      cenik.labels.sides[side].label,
      cenik.labels.sides[side].lead,
      pages.filter((p) => p.side === side),
      sidePath(side),
    ),
  );
  const bundles = group(
    'side',
    'balicky',
    'Balíčky',
    cenik.meta.motto,
    pages.filter((p) => p.type === 'bundle'),
    sidePath(null),
  );
  const kinds = Object.entries(cenik.labels.kinds).map(([kind, label]) =>
    group(
      'kind',
      kind,
      label,
      `Druh služby: ${label.toLowerCase()}, z obou stran ceníku.`,
      pages.filter((p) => p.kind === kind),
      kindPath(kind),
    ),
  );
  const ld = (name, list) =>
    ldText({
      '@context': 'https://schema.org',
      '@graph': [
        organization(cenik, baseUrl),
        {
          '@type': 'ItemList',
          name,
          itemListElement: list.map((p, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${baseUrl}${p.path}`,
            name: p.name,
          })),
        },
      ],
    });
  const groups = [...sides, bundles].map((g) => ({ ...g, jsonld: ld(g.title, g.pages) }));
  return {
    groups,
    kinds: kinds.map((g) => ({ ...g, jsonld: ld(g.title, g.pages) })),
    count: pages.length,
    url: `${baseUrl}sluzby/`,
    og: 'og/sluzby.png',
    jsonld: ld(`Služby ${cenik.meta.name}`, pages),
    social: { image: 'og/default.png', alt: DEFAULT_ALT, ...CARD },
    indexAlt: INDEX_ALT,
  };
}

const DEFAULT_ALT = 'Linoryt: stánek na trhu a vesta, jedna strana červená, druhá modrá';
const INDEX_ALT = 'Linoryt: kelímek svařáku, vesta dvou stran a betlémská hvězda';

// The body of a written text: without its front matter (TOML or YAML) and without its own
// h1, since the page has one already; its h2 and h3 make the table of contents.
export const textBody = (text) =>
  text
    .replace(/^(\+\+\+|---)\n[\s\S]*?\n\1\n/, '')
    .replace(/^\s*# .*\n/, '')
    .trim();

// The long text of a page (data/texty/<id>.md) when one is written, else a short body derived
// from the price list, so that every page has headings (and a table of contents).
export function body(root, cenik, page) {
  const file = join(root, 'data/texty', `${page.id}.md`);
  if (existsSync(file)) return textBody(readFileSync(file, 'utf8'));
  return [
    `## Co je v ceně`,
    '',
    page.description,
    '',
    `## Kolik ${page.name} stojí`,
    '',
    `${page.priceLine}. ${page.sideLabel}, ${page.kindLabel.toLowerCase()}.`,
    '',
    `## ${page.name} na znojemských vánočních trzích`,
    '',
    `${cenik.meta.motto} ${cenik.meta.disclaimer}`,
  ].join('\n');
}

// The content file Zola renders: front matter, then the body (none for a group page).
export function contentFile({ title, description, template, extra }, text = '') {
  const s = JSON.stringify;
  const extras = Object.entries(extra)
    .map(([k, v]) => `${k} = ${s(v)}`)
    .join('\n');
  return (
    `+++\ntitle = ${s(title)}\ndescription = ${s(description)}\ntemplate = ${s(template)}\n\n` +
    `[extra]\n${extras}\n+++\n${text ? `\n${text}\n` : ''}`
  );
}

// Every generated content file: the service pages and the group pages.
export function contentFiles(root, cenik, pages, index) {
  return [
    ...pages.map((p) => ({
      file: `content/sluzby/${p.id}.md`,
      text: contentFile(
        {
          title: p.title,
          description: p.metaDescription,
          template: 'sluzba.html',
          extra: { id: p.id },
        },
        body(root, cenik, p),
      ),
    })),
    ...[...index.groups, ...index.kinds].map((g) => ({
      file: `content/${g.path.replace(/\/$/, '')}.md`,
      text: contentFile({
        title: g.title,
        description: g.description,
        template: 'sluzby.html',
        extra: { group: g.key, family: g.family, label: g.label },
      }),
    })),
  ];
}

// The site's social cards: one per page, the index and the default for pages without their own.
export function cards(cenik, pages) {
  const brand = cenik.meta.name;
  const disclaimer = cenik.meta.disclaimer;
  return [
    ...pages.map((p) => ({
      file: p.og,
      item: { id: p.id, name: p.name, side: p.side, kind: p.kind, motifs: p.motifs },
      alt: p.alt,
      eyebrow: `${p.sideLabel} · ${PLACE}`,
      price: p.priceLine,
      brand,
      disclaimer,
    })),
    {
      file: 'og/sluzby.png',
      item: {
        id: 'sluzby',
        name: 'Služby',
        kind: 'advent',
        motifs: ['kelimek', 'vesta', 'hvezda'],
      },
      alt: INDEX_ALT,
      eyebrow: `Bordel a klid · ${PLACE}`,
      price: `${pages.length} stránek služeb`,
      brand,
      disclaimer,
    },
    {
      file: 'og/default.png',
      item: { id: 'default', name: brand, kind: 'klasika', motifs: ['stanek', 'vesta'] },
      alt: DEFAULT_ALT,
      eyebrow: 'Bordel, nebo klid',
      price: `${cenik.counts.bordel}× bordel · ${cenik.counts.klid}× klid`,
      brand: cenik.meta.motto,
      disclaimer,
    },
  ];
}
