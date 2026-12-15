#!/usr/bin/env node
// The showcase (/vitrina/): how the site is built, derived from the repository at build time.
//   pages       the information architecture: every page of content/ (sections nest), the anchors
//               the feature registry points at, the endpoints of the OpenAPI document; aliases
//               are redirects of their page, never pages
//   components  the Flowbite components the templates use, with their lines and pages
//   flows       the key UX flows, each step a real URL with its state prefilled
//   tokens      the design tokens: the bordel | klid pair from styles/app.css, mirrored, and the
//               type scale and radii the templates use, valued from Tailwind's theme
//   libraries   every dependency of package.json plus Zola and node:test, with the features the
//               code uses (found by scanning it), their lines and the pages that show them
// prebuild writes the result to static/api/v1/vitrina.json; the MCP tool `vitrina` returns it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'smol-toml';
import { loadCenik, openapi, readToml } from './lib.mjs';
import { computeMatrix, linker } from './matrix.mjs';
import { balanceOrder, formatOrder } from '../static/js/quote.mjs';

const read = (root, file) =>
  existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : '';
const files = (root, dir, ext) =>
  existsSync(join(root, dir))
    ? readdirSync(join(root, dir))
        .filter((f) => f.endsWith(ext))
        .sort()
        .map((f) => `${dir}/${f}`)
    : [];
// The showcase's own sources hold every pattern below as text: they never count as evidence.
const SELF = [
  'templates/vitrina.html',
  'scripts/vitrina.mjs',
  'tests/unit/vitrina.test.mjs',
  'tests/e2e/vitrina.spec.mjs',
];

// ---------------------------------------------------------------- information architecture

export function frontMatter(text) {
  const m = /^\+\+\+\n([\s\S]*?)\n?\+\+\+/.exec(text);
  return m ? parse(m[1]) : {};
}

// Every content file as Zola renders it: _index.md is its section, a page nests in its section,
// a page bundle (x/index.md) is the page /x/, a draft is not rendered, and a section with
// redirect_to is a redirect to its target, never a page.
export function contentPages(root, dir = 'content', section = '/') {
  const out = [];
  const entries = readdirSync(join(root, dir), { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const up = section.replace(/[^/]+\/$/, '');
  for (const e of entries.filter((x) => x.isFile() && x.name.endsWith('.md'))) {
    const file = `${dir}/${e.name}`;
    const fm = frontMatter(read(root, file));
    if (fm.draft) continue;
    const index = e.name === '_index.md';
    const bundle = e.name === 'index.md';
    const path = index || bundle ? section : `${section}${fm.slug ?? e.name.replace(/\.md$/, '')}/`;
    const parent = index || bundle ? up : section;
    const template =
      fm.template ?? (index ? (section === '/' ? 'index.html' : 'section.html') : 'page.html');
    const aliases = (fm.aliases ?? []).map((a) => `/${a.replace(/^\//, '')}`);
    const page = { path, parent, file, index, title: fm.title ?? path, template, aliases, fm };
    if (index && fm.redirect_to) page.redirect = `/${fm.redirect_to.replace(/^\/|\/$/g, '')}/`;
    out.push(page);
  }
  for (const e of entries.filter((x) => x.isDirectory())) {
    out.push(...contentPages(root, `${dir}/${e.name}`, `${section}${e.name}/`));
  }
  return out;
}

export function flatten(node) {
  return [node, ...node.children.flatMap(flatten)];
}

// The sitemap as Tera can render it without recursion: each top-level node with all of its
// descendants in document order, each carrying its depth below that node (1, 2, 3, ...).
export function outline(map) {
  const walk = (node, depth) => [
    { path: node.path, name: node.name, url: node.url, depth },
    ...node.children.flatMap((c) => walk(c, depth + 1)),
  ];
  return map.children.map((n) => ({
    path: n.path,
    name: n.name,
    url: n.url,
    redirects: n.redirects ?? [],
    descendants: n.children.flatMap((c) => walk(c, 1)),
  }));
}

export function pageMap(root, pages = contentPages(root)) {
  const config = readToml(root, 'zola.toml');
  const site = config.extra.site_root;
  const node = (path, name, kind, description, extra = {}) => ({
    path,
    name,
    kind,
    description,
    url: `${site}${path}`,
    ...extra,
    children: [],
  });
  const byPath = new Map();
  const redirecting = pages.filter((p) => p.redirect);
  pages = pages.filter((p) => !p.redirect);
  for (const p of pages) {
    const kind = p.path === '/' ? 'home' : p.index ? 'section' : 'page';
    const description = p.fm.description ?? (p.path === '/' ? config.description : '');
    const redirects = p.aliases.map((a) => ({ path: a, url: `${site}${a}` }));
    byPath.set(p.path, node(p.path, p.title, kind, description, { redirects }));
  }
  const home = byPath.get('/');
  for (const r of redirecting) {
    byPath.get(r.redirect)?.redirects.push({ path: r.path, url: `${site}${r.path}` });
  }
  // The anchors of a page that the feature registry points at, named by its features.
  const anchors = new Map();
  for (const f of readToml(root, 'data/features.toml').feature.filter((x) =>
    x.page.includes('#'),
  )) {
    anchors.set(f.page, [...(anchors.get(f.page) ?? []), f.name]);
  }
  for (const [path, names] of anchors) {
    const owner = byPath.get(path.split('#')[0]);
    if (owner) owner.children.push(node(path, names.join(' · '), 'anchor', ''));
  }
  for (const p of pages.filter((x) => x.path !== '/')) {
    (byPath.get(p.parent) ?? home).children.push(byPath.get(p.path));
  }
  const api = byPath.get('/api/');
  if (api) {
    const paths = openapi(loadCenik(root), config.base_url).paths;
    for (const [path, item] of Object.entries(paths)) {
      // A templated path links to its first example, never to the literal {id}.
      const example = item.get.parameters?.[0]?.schema?.enum?.[0];
      const url = example ? `${site}${path.replace(/\{[^}]+\}/, example)}` : undefined;
      api.children.push(node(path, path, 'api', item.get.summary, url ? { url } : {}));
    }
  }
  return home;
}

// Which pages each template renders: its own pages, base.html all of them, components.html the
// pages whose template calls one of its components.
export function templatePages(root, pages) {
  const by = new Map();
  const add = (template, path) => by.set(template, new Set([...(by.get(template) ?? []), path]));
  for (const p of pages) add(p.template, p.path);
  const own = [...by];
  for (const p of pages) add('base.html', p.path);
  const shared = read(root, 'templates/components.html');
  const defined = [...shared.matchAll(/\{% component (\w+)\(/g)].map((m) => m[1]);
  for (const [template, paths] of own) {
    const source = read(root, `templates/${template}`);
    if (defined.some((c) => source.includes(`<${c} `)))
      for (const p of paths) add('components.html', p);
  }
  return by;
}

// ---------------------------------------------------------------- UI: Flowbite components

const FB = 'https://flowbite.com/docs';
export const FLOWBITE = [
  ['navbar', 'Navbar', `${FB}/components/navbar/`, /data-collapse-toggle=/],
  ['footer', 'Footer', `${FB}/components/footer/`, /<footer/],
  ['breadcrumb', 'Breadcrumb', `${FB}/components/breadcrumb/`, /aria-label="Breadcrumb"/],
  ['buttons', 'Buttons', `${FB}/components/buttons/`, /rounded-lg[^"]*focus:ring-4/],
  ['button-group', 'Button group', `${FB}/components/button-group/`, /role="group"/],
  ['badge', 'Badge', `${FB}/components/badge/`, /font-medium px-2(\.5)? py-0\.5/],
  ['card', 'Card', `${FB}/components/card/`, /rounded-lg shadow-sm/],
  ['table', 'Table', `${FB}/components/tables/`, /<table/],
  [
    'progress',
    'Progress',
    `${FB}/components/progress/`,
    /overflow-hidden bg-gray-200 rounded-full/,
  ],
  ['search', 'Search input', `${FB}/forms/search-input/`, /type="search"/],
  ['input', 'Input field', `${FB}/forms/input-field/`, /<input(?![^>]*type="search")/],
  ['select', 'Select', `${FB}/forms/select/`, /<select/],
  ['dark-mode', 'Dark mode', `${FB}/customize/dark-mode/`, /id="theme-toggle"/],
  ['carousel', 'Carousel', `${FB}/components/carousel/`, /data-carousel=/],
  ['accordion', 'Accordion', `${FB}/components/accordion/`, /data-accordion=/],
  ['tabs', 'Tabs', `${FB}/components/tabs/`, /data-tabs-toggle=/],
  ['tooltip', 'Tooltip', `${FB}/components/tooltips/`, /data-tooltip-target=/],
  ['dropdown', 'Dropdown', `${FB}/components/dropdowns/`, /data-dropdown-toggle=/],
  ['drawer', 'Drawer', `${FB}/components/drawer/`, /data-drawer-target=/],
  ['modal', 'Modal', `${FB}/components/modal/`, /data-modal-target=/],
].map(([id, name, docs, pattern]) => ({ id, name, docs, pattern }));

// A comment line (JS, CSS, shell, TOML, YAML): it names a feature, it never uses one.
export const isComment = (line) => /^\s*(\/\/|#(?!!)|\/\*|\*(?!\*)|\{#)/.test(line);

// The first code line of each file that matches, as a GitHub link; comments are never evidence.
export function uses(root, link, list, pattern) {
  const out = [];
  for (const file of list) {
    const i = read(root, file)
      .split('\n')
      .findIndex((line) => !isComment(line) && pattern.test(line));
    if (i >= 0) out.push({ file, line: i + 1, url: link.at(file, i + 1) });
  }
  return out;
}

export function componentScan(root, ctx) {
  const templates = files(root, 'templates', '.html').filter((f) => f !== 'templates/vitrina.html');
  return FLOWBITE.map(({ id, name, docs, pattern }) => {
    const found = uses(root, ctx.link, templates, pattern);
    const pages = ctx.pagesOf(found.map((u) => u.file));
    return { id, name, docs, uses: found, pages };
  }).filter((c) => c.uses.length);
}

// ---------------------------------------------------------------- UX flows

export function flows(ctx) {
  const { cenik, matrix, has } = ctx;
  const first = cenik.sides.bordel[0];
  const order = { [first.id]: 1 };
  const balanced = formatOrder(balanceOrder(cenik, order));
  const feature = matrix.features[0];
  const column = matrix.columns.find((c) => matrix.features.some((f) => f.cells[c].na));
  const q = (params) => `?${new URLSearchParams(params)}`;
  const out = [
    {
      id: 'objednavka',
      name: 'Poptávka',
      steps: [
        ['Vyber stranu', 'Bordel, nebo klid: dva sloupce jednoho ceníku.', '/#cenik'],
        [
          'Přidej službu',
          `${first.name} míří do poptávky.`,
          `/${q({ o: formatOrder(order) })}#objednavka`,
        ],
        [
          'Dorovnej 50:50',
          'Slabší strana dostane, co jí chybí.',
          `/${q({ o: balanced })}#objednavka`,
        ],
        [
          'Pošli odkaz',
          'Poptávka žije v adrese, odkaz ji otevře celou.',
          `/${q({ o: balanced })}#order-link`,
        ],
      ],
    },
    {
      id: 'matice',
      name: 'Filtr matice',
      steps: [
        [
          'Najdi funkci',
          `Hledání „${feature.name}“ bez ohledu na diakritiku.`,
          `/projekt/${q({ q: feature.name })}`,
        ],
        ['Jen nevztahuje se', 'Buňky s písemným důvodem.', `/projekt/${q({ stav: 'na' })}`],
        column
          ? [
              'Jeden sloupec',
              `Jen sloupec ${column}.`,
              `/projekt/${q({ stav: 'na', sloupec: column })}`,
            ]
          : ['Jeden sloupec', 'Zatím žádný sloupec s důvodem.', `/projekt/${q({ stav: 'na' })}`],
      ],
    },
  ];
  if (has('/sluzby/')) {
    const s = cenik.services[0];
    out.push({
      id: 'sluzba',
      name: 'Stránka služby',
      steps: [
        ['Projdi služby', 'Rozcestník všech služeb obou stran.', '/sluzby/'],
        ['Přečti a spočítej', `${s.name}: celý příběh a kalkulačka.`, `/sluzby/${s.id}/`],
        [
          'Poptej',
          'Vystoupení v nezávazné poptávce na úvodní stránce.',
          `/${q({ o: `${s.id}:2` })}#objednavka`,
        ],
      ],
    });
  }
  return out.map((f) => ({
    ...f,
    steps: f.steps.map(([name, text, path]) => ({ name, text, path, url: `${ctx.site}${path}` })),
  }));
}

// ---------------------------------------------------------------- design tokens

const vars = (text) =>
  Object.fromEntries(
    [...text.matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()]),
  );
const TW = 'https://tailwindcss.com/docs';
const SIZES = [
  'xs',
  'sm',
  'base',
  'lg',
  'xl',
  '2xl',
  '3xl',
  '4xl',
  '5xl',
  '6xl',
  '7xl',
  '8xl',
  '9xl',
];

export function themeTokens(root, ctx) {
  const css = read(root, 'styles/app.css');
  const theme = /@theme \{([\s\S]*?)\n\}/.exec(css)[1];
  const own = vars(theme);
  // Tailwind's theme, then Flowbite 4's (styles/app.css imports it), then the site's own.
  const flowbite = /@theme \{([\s\S]*?)\n\}/.exec(
    read(root, 'node_modules/flowbite/src/themes/default.css'),
  );
  const base = {
    ...vars(read(root, 'node_modules/tailwindcss/theme.css')),
    ...vars(flowbite?.[1] ?? ''),
  };
  const lines = css.split('\n');
  const where = (name, docs) => {
    const i = own[name] ? lines.findIndex((l) => l.includes(`--${name}:`)) : -1;
    return i >= 0 ? ctx.link.at('styles/app.css', i + 1) : docs;
  };
  const token = (name, docs) => ({ name, value: own[name] ?? base[name], url: where(name, docs) });
  const sides = [
    ...css.matchAll(/\.side-dot-(\w+) \{ @apply bg-([a-z]+)-(\d+) dark:bg-([a-z]+)-(\d+); \}/g),
  ].map((m) => ({
    side: m[1],
    family: m[2],
    light: token(`color-${m[2]}-${m[3]}`, `${TW}/colors`),
    dark: token(`color-${m[4]}-${m[5]}`, `${TW}/colors`),
  }));
  const shades = (family) =>
    Object.keys({ ...base, ...own })
      .map((k) => new RegExp(`^color-${family}-(\\d+)$`).exec(k)?.[1])
      .filter(Boolean);
  // The shades both sides have: a mirror has no half rows.
  const ladder = shades(sides[0].family)
    .filter((shade) => sides.every((s) => shades(s.family).includes(shade)))
    .sort((a, b) => a - b)
    .map((shade) => ({
      shade,
      pair: sides.map((s) => token(`color-${s.family}-${shade}`, `${TW}/colors`)),
    }));
  const templates = files(root, 'templates', '.html').filter((f) => f !== 'templates/vitrina.html');
  const used = (re) => {
    const seen = new Map();
    for (const file of templates) {
      read(root, file)
        .split('\n')
        .forEach((line, i) => {
          for (const m of line.matchAll(re)) {
            const hit = seen.get(m[1]) ?? { count: 0, file, line: i + 1 };
            seen.set(m[1], { ...hit, count: hit.count + 1 });
          }
        });
    }
    return seen;
  };
  const typeUsed = used(/\btext-(xs|sm|base|lg|[2-9]?xl)\b/g);
  const type = SIZES.filter((s) => typeUsed.has(s)).map((s) => {
    const u = typeUsed.get(s);
    return {
      ...token(`text-${s}`, `${TW}/font-size`),
      class: `text-${s}`,
      lineHeight: base[`text-${s}--line-height`],
      count: u.count,
      source: ctx.link.at(u.file, u.line),
    };
  });
  const radiusUsed = used(/\brounded-(xs|sm|md|base|lg|xl|2xl|3xl)\b/g);
  // Tailwind gives radii in rem, Flowbite in px: compare them in px.
  const px = (v) => parseFloat(v) * (v.endsWith('rem') ? 16 : 1);
  const radius = [...radiusUsed.keys()]
    .sort((a, b) => px(base[`radius-${a}`]) - px(base[`radius-${b}`]))
    .map((r) => ({
      ...token(`radius-${r}`, `${TW}/border-radius`),
      class: `rounded-${r}`,
      count: radiusUsed.get(r).count,
    }));
  return {
    sides,
    ladder,
    type,
    radius,
    font: token('font-sans', `${TW}/font-family`),
    spacing: token('spacing', `${TW}/padding`),
  };
}

// ---------------------------------------------------------------- libraries and their features

// What each library does here, and the features worth naming: a pattern finds each one in the
// code, so a feature the code no longer uses drops out of the showcase by itself.
export const LIBS = {
  zola: {
    role: 'Generátor statického webu: šablony Tera, data z JSON, sitemap, aliasy.',
    homepage: 'https://www.getzola.org/documentation/',
    features: [
      ['load_data: stránky z JSON API', /load_data\(/],
      ['Komponenty Tera 2', /\{% component /],
      ['Dědičnost šablon (extends, block)', /\{% extends /],
      ['json_encode do stránky', /json_encode\(\)/],
      ['Sitemap', /generate_sitemap = true/],
      ['robots.txt', /generate_robots_txt = true/],
      ['Aliasy (přesměrování)', /^aliases = /],
      ['Obsah stránky (toc)', /page\.toc/],
      ['Markdown filtr', /\| markdown/],
      ['Kanonická URL', /current_url/],
    ],
  },
  tailwindcss: {
    role: 'Utility CSS: celý vzhled, tmavý režim a téma z jednoho souboru styles/app.css.',
    features: [
      ['@theme: vlastní paleta primary', /^@theme \{/],
      ['@custom-variant dark (třída .dark)', /@custom-variant dark/],
      ['@source: skenované šablony', /^@source /],
      ['@plugin', /^@plugin /],
      ['@layer components + @apply', /@layer components/],
      ['Varianta aria-pressed:', /aria-pressed:/],
      ['Tmavé varianty dark:', /dark:bg-/],
      ['Responzivní breakpointy sm/md/lg', /\bmd:flex/],
      ['tabular-nums pro čísla', /tabular-nums/],
      ['Tisk (@media print)', /@media print/],
    ],
  },
  '@tailwindcss/cli': {
    role: 'Sestaví a minifikuje CSS při buildu.',
    features: [['CLI build s --minify', /tailwindcss --input .* --minify/]],
  },
  flowbite: {
    role: 'Komponenty a jejich JavaScript nad Tailwindem (z šablon Flowbite Pro).',
    features: [
      ['Tailwind plugin flowbite/plugin', /@plugin 'flowbite\/plugin'/],
      ['Flowbite JS (data atributy)', /flowbite\.min\.js/],
      ['Collapse (mobilní menu)', /data-collapse-toggle=/],
      ['Carousel', /data-carousel=/],
      ['Accordion', /data-accordion=/],
    ],
  },
  echarts: {
    role: 'Grafy: přetahovaná na úvodní stránce, mapa webu ve výkladní skříni, SVG do README.',
    features: [
      ['Sloupcový graf (series bar)', /type: 'bar'/],
      ['Strom (series tree)', /type: 'tree'/],
      ['Canvas renderer', /renderer: 'canvas'/],
      ['SSR do SVG (README)', /renderToSVGString/],
      ['ARIA popis grafu', /aria: \{ enabled: true/],
      ['Animace s cubicOut', /animationEasing: 'cubicOut'/],
      ['Události click', /\.on\('click'/],
      ['convertToPixel', /convertToPixel\(/],
      ['getInstanceByDom', /getInstanceByDom\(/],
      ['Tooltip', /tooltip: \{/],
    ],
  },
  'smol-toml': {
    role: 'Čte data/services.toml a data/features.toml: jediný zdroj pravdy.',
    features: [['parse TOML', /from 'smol-toml'/]],
  },
  '@playwright/test': {
    role: 'End-to-end testy v Chromiu proti přesně tomu buildu, který se nasadí, i proti produkci.',
    features: [
      ['webServer nad public/', /webServer:/],
      ['V8 coverage z prohlížeče', /startJSCoverage\(/],
      ['emulateMedia (reduced motion, schéma)', /emulateMedia\(/],
      ['Trace při selhání', /trace: 'retain-on-failure'/],
      ['Zařízení Desktop Chrome', /devices\['Desktop Chrome'\]/],
      ['Viewport mobilu', /setViewportSize\(/],
      ['request: kontrola odkazů a API', /request\.get\(/],
    ],
  },
  prettier: {
    role: 'Formát kódu; gate odmítne neformátovaný soubor.',
    features: [
      ['prettier --check v gate', /prettier --check/],
      ['Šířka řádku 100', /"printWidth": 100/],
    ],
  },
  'node:test': {
    role: 'Unit testy bez závislostí; jejich V8 coverage hlídá každý řádek.',
    homepage: 'https://nodejs.org/api/test.html',
    features: [
      ['Vestavěný test runner', /from 'node:test'/],
      ['node:assert/strict', /from 'node:assert\/strict'/],
      ['node --test v package.json', /node --test/],
      ['NODE_V8_COVERAGE', /NODE_V8_COVERAGE=/],
    ],
  },
};

// The project's own sources, where a feature is evidence.
export function sources(root) {
  return [
    ...files(root, 'static/js', '.mjs'),
    ...files(root, 'scripts', '.mjs'),
    ...files(root, 'mcp', '.mjs'),
    ...files(root, 'templates', '.html'),
    ...files(root, 'content', '.md'),
    ...files(root, 'tests/unit', '.mjs'),
    ...files(root, 'tests/e2e', '.mjs'),
    'styles/app.css',
    'playwright.config.mjs',
    'zola.toml',
    'package.json',
    'scripts/verify.sh',
    '.prettierrc.json',
  ].filter((f) => !SELF.includes(f) && existsSync(join(root, f)));
}

export function libraries(root, ctx) {
  const pkg = JSON.parse(read(root, 'package.json'));
  const installed = (name) => JSON.parse(read(root, `node_modules/${name}/package.json`) || '{}');
  const deps = [
    ...Object.entries(pkg.dependencies ?? {}).map(([name, range]) => ({ name, range, dev: false })),
    ...Object.entries(pkg.devDependencies ?? {}).map(([name, range]) => ({
      name,
      range,
      dev: true,
    })),
  ];
  const zola = read(root, '.zola-version').trim();
  const list = [
    ...deps.map((d) => {
      const meta = installed(d.name);
      const version = meta.version ?? d.range;
      return {
        ...d,
        version,
        description: meta.description ?? '',
        homepage:
          LIBS[d.name]?.homepage ?? meta.homepage ?? `https://www.npmjs.com/package/${d.name}`,
        versionUrl: `https://www.npmjs.com/package/${d.name}/v/${version}`,
      };
    }),
    {
      name: 'zola',
      range: zola,
      version: zola,
      dev: true,
      description: 'A fast static site generator in a single binary.',
      homepage: LIBS.zola.homepage,
      versionUrl: `https://github.com/getzola/zola/releases/tag/v${zola}`,
    },
    {
      name: 'node:test',
      range: pkg.engines.node,
      version: pkg.engines.node,
      dev: true,
      description: 'The Node.js built-in test runner.',
      homepage: LIBS['node:test'].homepage,
      versionUrl: 'https://nodejs.org/en/about/previous-releases',
    },
  ];
  const all = sources(root);
  return list.map((lib) => ({
    ...lib,
    role: LIBS[lib.name]?.role ?? lib.description,
    features: (LIBS[lib.name]?.features ?? [])
      .map(([name, pattern]) => {
        const found = uses(root, ctx.link, all, pattern);
        return { name, uses: found, pages: ctx.pagesOf(found.map((u) => u.file)) };
      })
      .filter((f) => f.uses.length),
  }));
}

// ---------------------------------------------------------------- pages of a source file

// A template shows on its pages; a script on the pages whose template loads an entry module that
// imports it (transitively); the stylesheet on every page; anything else on none.
export function pageResolver(root, pages, map) {
  const byTemplate = templatePages(root, pages);
  const nodes = new Map(flatten(map).map((n) => [n.path, n]));
  const templates = files(root, 'templates', '.html');
  const imports = new Map(
    files(root, 'static/js', '.mjs').map((f) => [
      f,
      [...read(root, f).matchAll(/from '\.\/([\w-]+\.mjs)'/g)].map((m) => `static/js/${m[1]}`),
    ]),
  );
  const reach = (entry, seen = new Set()) => {
    if (seen.has(entry)) return seen;
    seen.add(entry);
    for (const next of imports.get(entry) ?? []) reach(next, seen);
    return seen;
  };
  const paths = (file) => {
    if (file === 'styles/app.css') return byTemplate.get('base.html');
    if (file.startsWith('content/')) return pages.filter((p) => p.file === file).map((p) => p.path);
    if (file.startsWith('templates/')) return byTemplate.get(file.slice('templates/'.length));
    if (!file.startsWith('static/js/')) return [];
    const loaders = templates.filter((t) =>
      [...read(root, t).matchAll(/js\/([\w-]+\.mjs)/g)].some((m) =>
        reach(`static/js/${m[1]}`).has(file),
      ),
    );
    return loaders.flatMap((t) => [...(byTemplate.get(t.slice('templates/'.length)) ?? [])]);
  };
  return (list) =>
    [...new Set(list.flatMap((f) => [...(paths(f) ?? [])]))]
      .sort()
      .map((path) => nodes.get(path))
      .filter(Boolean)
      .map(({ path, name, url }) => ({ path, name, url }));
}

// ---------------------------------------------------------------- the whole showcase

export function computeVitrina(root, matrix = computeMatrix(root)) {
  const pages = contentPages(root);
  const map = pageMap(root, pages);
  const nodes = flatten(map);
  const has = (path) => nodes.some((n) => n.path === path);
  const ctx = {
    root,
    site: readToml(root, 'zola.toml').extra.site_root,
    link: linker(root),
    cenik: loadCenik(root),
    matrix,
    has,
    pagesOf: pageResolver(root, pages, map),
  };
  const components = componentScan(root, ctx);
  const tokens = themeTokens(root, ctx);
  const libs = libraries(root, ctx);
  const journeys = flows(ctx);
  const technologie = nodes.find((n) => n.path === '/technologie/') ?? null;
  const tests = [...files(root, 'tests/unit', '.mjs'), ...files(root, 'tests/e2e', '.mjs')]
    .map((f) => [...read(root, f).matchAll(/^test\(/gm)].length)
    .reduce((a, b) => a + b, 0);
  return {
    pages: map,
    outline: outline(map),
    components,
    flows: journeys,
    tokens,
    libraries: libs,
    technologie: technologie && {
      path: technologie.path,
      name: technologie.name,
      url: technologie.url,
    },
    counts: {
      pages: nodes.filter((n) => ['home', 'section', 'page'].includes(n.kind)).length,
      nodes: nodes.length,
      components: components.length,
      flows: journeys.length,
      tokens:
        tokens.ladder.length * tokens.sides.length + tokens.type.length + tokens.radius.length,
      libraries: libs.length,
      features: libs.reduce((sum, l) => sum + l.features.length, 0),
      tests,
      registry: matrix.features.length,
    },
  };
}
