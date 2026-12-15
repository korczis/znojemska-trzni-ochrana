// Reads data/services.toml and derives the price list every surface uses: services in their
// derived order, each side's list, counts and the bundles. Throws on a broken invariant, so a
// price list that is not 50:50 never builds.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'smol-toml';
import { SIDES, sortServices } from '../static/js/quote.mjs';
import { MOTIFS } from './illustrate.mjs';

export const ROOT = resolve(import.meta.dirname, '..');

export function argRoot(argv) {
  const i = argv.indexOf('--root');
  return i >= 0 ? resolve(argv[i + 1]) : ROOT;
}

export function readToml(root, file) {
  return parse(readFileSync(join(root, file), 'utf8'));
}

// The group pages under /sluzby/ (scripts/pages.mjs): no service or bundle may take their slug.
export const GROUP_SLUGS = [...SIDES, 'balicky', 'druh'];

export function invariants(raw) {
  const problems = [];
  const services = raw.service ?? [];
  const ids = new Set();
  const all = new Set();
  for (const item of [...services, ...(raw.bundle ?? [])]) {
    if (all.has(item.id)) problems.push(`duplicate id ${item.id}`);
    all.add(item.id);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.id)) problems.push(`id ${item.id} is not kebab-case`);
    if (GROUP_SLUGS.includes(item.id)) problems.push(`id ${item.id} is a group page's slug`);
  }
  for (const s of services) {
    ids.add(s.id);
    if (!SIDES.includes(s.side)) problems.push(`${s.id}: unknown side ${s.side}`);
    if (!Object.hasOwn(raw.kinds, s.kind)) problems.push(`${s.id}: unknown kind ${s.kind}`);
    if (!(Number.isInteger(s.price) && s.price > 0)) problems.push(`${s.id}: price ${s.price}`);
  }
  for (const item of [...services, ...(raw.bundle ?? [])]) {
    const motifs = item.motifs ?? [];
    if (!motifs.length) problems.push(`${item.id}: no motifs`);
    for (const m of motifs) if (!MOTIFS[m]) problems.push(`${item.id}: unknown motif ${m}`);
  }
  const count = (side) => services.filter((s) => s.side === side).length;
  if (count('bordel') !== count('klid')) {
    problems.push(`not 50:50: ${count('bordel')} bordel, ${count('klid')} klid`);
  }
  for (const side of SIDES) {
    const classics = services.filter((s) => s.side === side && s.kind === 'klasika').length;
    if (classics !== 1) problems.push(`${side} has ${classics} classics, expected 1`);
  }
  for (const b of raw.bundle ?? []) {
    for (const id of b.includes) if (!ids.has(id)) problems.push(`${b.id} includes unknown ${id}`);
    // A bundle's page mirrors a bordel and a klid service: it needs one of each side.
    const sides = new Set(b.includes.map((id) => services.find((s) => s.id === id)?.side));
    if (!SIDES.every((side) => sides.has(side))) problems.push(`${b.id} is not of both sides`);
  }
  return problems;
}

export function loadCenik(root = ROOT) {
  const raw = readToml(root, 'data/services.toml');
  const problems = invariants(raw);
  if (problems.length) throw new Error(`data/services.toml: ${problems.join('; ')}`);
  const services = sortServices(raw.service);
  const sides = Object.fromEntries(
    SIDES.map((side) => [side, services.filter((s) => s.side === side)]),
  );
  const kinds = Object.fromEntries(
    Object.keys(raw.kinds).map((k) => [k, services.filter((s) => s.kind === k).length]),
  );
  const bundles = raw.bundle.map((b) => ({
    ...b,
    full: b.includes.reduce((sum, id) => sum + services.find((s) => s.id === id).price, 0),
  }));
  return {
    meta: raw.meta,
    labels: { sides: raw.sides, kinds: raw.kinds },
    counts: { total: services.length, bordel: sides.bordel.length, klid: sides.klid.length, kinds },
    services,
    sides,
    bundles,
    premium: services.find((s) => s.kind === 'noc'),
    byPage: Object.fromEntries(services.filter((s) => s.page).map((s) => [s.page, s])),
  };
}

// The OpenAPI document of the static JSON API on GitHub Pages.
export function openapi(cenik, baseUrl) {
  const json = (description, schema) => ({
    description,
    content: { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` } } },
  });
  return {
    openapi: '3.1.0',
    info: {
      title: `${cenik.meta.name}: ceník API`,
      version: '1.0.0',
      description: `${cenik.meta.disclaimer} Statické JSON generované z data/services.toml.`,
    },
    servers: [{ url: baseUrl.replace(/\/$/, '') }],
    paths: {
      '/api/v1/cenik.json': {
        get: {
          operationId: 'cenik',
          summary: 'Celý ceník: služby, strany, balíčky, počty',
          responses: { 200: json('Ceník', 'Cenik') },
        },
      },
      '/api/v1/matrix.json': {
        get: {
          operationId: 'matice',
          summary: 'Matice existence funkcí s důkazy',
          responses: { 200: json('Matice', 'Matrix') },
        },
      },
      '/api/v1/sluzby.json': {
        get: {
          operationId: 'sluzby',
          summary: 'Stránky služeb: strany, druhy, balíčky a odkazy na stránky',
          responses: { 200: { description: 'Index stránek služeb' } },
        },
      },
      '/api/v1/sluzby/{id}.json': {
        get: {
          operationId: 'sluzba',
          summary: 'Jedna stránka služby: cena, sousedé, protějšek, ilustrace, JSON-LD',
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: {
                enum: [...cenik.services.map((s) => s.id), ...cenik.bundles.map((b) => b.id)],
              },
            },
          ],
          responses: { 200: json('Stránka služby', 'ServicePage') },
        },
      },
      '/api/v1/vitrina.json': {
        get: {
          operationId: 'vitrina',
          summary: 'Výkladní skříň: mapa webu, komponenty, UX toky, tokeny, knihovny',
          responses: { 200: json('Výkladní skříň', 'Vitrina') },
        },
      },
      '/api/v1/technologie.json': {
        get: {
          operationId: 'technologie',
          summary:
            'Majordomus, Algoglyph a Prismatic: jejich role v tomto webu (pravidla, brány, algoritmy)',
          responses: {
            200: { description: 'Odvozeno z .ai/, .githooks/ a data/technologie.toml' },
          },
        },
      },
      '/api/v1/routes.json': {
        get: {
          operationId: 'routes',
          summary: 'Každá stránka webu: titulek, popis, krátký název a drobečková navigace',
          responses: { 200: { description: 'Odvozeno z content/ (scripts/routes.mjs)' } },
        },
      },
      '/llms.txt': {
        get: {
          operationId: 'llms',
          summary: 'Totéž pro jazykové modely (llmstxt.org)',
          responses: { 200: { description: 'Markdown odvozený z /api/v1/routes.json' } },
        },
      },
      '/api/v1/mcp-tools.json': {
        get: {
          operationId: 'mcpTools',
          summary: 'Nástroje stdio MCP serveru',
          responses: { 200: { description: 'Seznam nástrojů' } },
        },
      },
      '/api/openapi.json': {
        get: {
          operationId: 'openapi',
          summary: 'Tento dokument',
          responses: { 200: { description: 'OpenAPI 3.1' } },
        },
      },
      '/revision.txt': {
        get: {
          operationId: 'revision',
          summary: 'Commit, který produkce servíruje',
          responses: {
            200: {
              description: '40 hex znaků',
              content: { 'text/plain': { schema: { type: 'string' } } },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        Service: {
          type: 'object',
          required: ['id', 'name', 'side', 'kind', 'price', 'unit', 'description'],
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            side: { enum: ['bordel', 'klid'] },
            kind: { enum: Object.keys(cenik.labels.kinds) },
            price: { type: 'integer', description: 'Kč za jednotku' },
            unit: { type: 'string' },
            description: { type: 'string' },
            tagline: { type: 'string' },
            page: { type: 'string' },
          },
        },
        Bundle: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            price: { type: 'integer' },
            full: { type: 'integer' },
            includes: { type: 'array', items: { type: 'string' } },
          },
        },
        Cenik: {
          type: 'object',
          properties: {
            meta: { type: 'object' },
            labels: { type: 'object' },
            counts: { type: 'object' },
            services: { type: 'array', items: { $ref: '#/components/schemas/Service' } },
            sides: {
              type: 'object',
              additionalProperties: {
                type: 'array',
                items: { $ref: '#/components/schemas/Service' },
              },
            },
            bundles: { type: 'array', items: { $ref: '#/components/schemas/Bundle' } },
          },
        },
        ServicePage: {
          type: 'object',
          required: ['id', 'type', 'name', 'price', 'url', 'illustration', 'og', 'jsonld'],
          properties: {
            id: { type: 'string' },
            type: { enum: ['service', 'bundle'] },
            name: { type: 'string' },
            price: { type: 'integer' },
            priceLine: { type: 'string' },
            url: { type: 'string', description: 'Absolutní adresa stránky' },
            illustration: { type: 'string', description: 'SVG ilustrace (cesta od kořene webu)' },
            og: { type: 'string', description: 'PNG 1200x630 pro sociální sítě' },
            jsonld: { type: 'string', description: 'schema.org JSON-LD stránky' },
          },
        },
        Vitrina: {
          type: 'object',
          properties: {
            pages: {
              type: 'object',
              description: 'Strom stránek: path, name, kind, url, children',
            },
            components: { type: 'array' },
            flows: { type: 'array' },
            tokens: { type: 'object' },
            libraries: { type: 'array' },
            counts: { type: 'object' },
          },
        },
        Matrix: {
          type: 'object',
          properties: {
            columns: { type: 'array' },
            features: { type: 'array' },
            gaps: { type: 'integer' },
          },
        },
      },
    },
  };
}
