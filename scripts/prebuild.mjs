#!/usr/bin/env node
// Everything Zola copies from static/ that is derived, never committed:
//   static/js/vendor/   flowbite.min.js and echarts.min.js from node_modules (locked versions)
//   static/api/v1/cenik.json, static/api/v1/matrix.json, static/api/openapi.json
//   static/api/v1/technologie.json  the /technologie/ section (scripts/technologie.mjs)
//   static/api/v1/vitrina.json  the showcase: pages, components, flows, tokens, libraries
//                       (written last, so it sees every page a generator above has written)
//   static/api/v1/routes.json   every page's title, description, name and breadcrumb trail
//                       (scripts/routes.mjs; base.html renders the head from it)
//   static/llms.txt     the same pages for language models (llmstxt.org)
//   static/revision.txt the commit this build is of (GITHUB_SHA in CI, else git HEAD)
//   the service pages (scripts/pages.mjs): content/sluzby/**, static/api/v1/sluzby{,/<id>}.json,
//   static/ilustrace/<id>.svg and the social cards static/og/*.png (1200x630)
// usage: node scripts/prebuild.mjs [--root <dir>]
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argRoot, loadCenik, openapi, readToml } from './lib.mjs';
import { computeMatrix } from './matrix.mjs';
import { card, illustration, png } from './illustrate.mjs';
import { cards, contentFiles, serviceIndex, servicePages } from './pages.mjs';
import { computeVitrina } from './vitrina.mjs';
import { buildTechnologie } from './technologie.mjs';
import { llms, routes } from './routes.mjs';
import { TOOLS } from '../mcp/tools.mjs';

const VENDOR = {
  'flowbite.min.js': 'node_modules/flowbite/dist/flowbite.min.js',
  'alpine.esm.js': 'node_modules/alpinejs/dist/module.esm.min.js',
  'echarts.min.js': 'node_modules/echarts/dist/echarts.min.js',
};

function write(root, file, data) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(
    join(root, file),
    typeof data === 'string' || data instanceof Uint8Array
      ? data
      : `${JSON.stringify(data, null, 2)}\n`,
  );
}

const root = argRoot(process.argv);
const baseUrl = readToml(root, 'zola.toml').base_url;
mkdirSync(join(root, 'static/js/vendor'), { recursive: true });
for (const [name, from] of Object.entries(VENDOR)) {
  copyFileSync(join(root, from), join(root, 'static/js/vendor', name));
}
const cenik = loadCenik(root);
write(root, 'static/api/v1/cenik.json', cenik);
write(root, 'static/api/openapi.json', openapi(cenik, baseUrl));
const tools = TOOLS.map(({ name, description, inputSchema }) => ({
  name,
  description,
  inputSchema,
}));
write(root, 'static/api/v1/mcp-tools.json', { server: 'node mcp/server.mjs', tools });

// The service pages: every generated tree is rebuilt whole, so a removed service leaves nothing.
for (const dir of ['content/sluzby', 'static/api/v1/sluzby', 'static/ilustrace', 'static/og']) {
  rmSync(join(root, dir), { recursive: true, force: true });
}
const pages = servicePages(cenik, baseUrl);
const index = serviceIndex(cenik, baseUrl, pages);
for (const { file, text } of contentFiles(root, cenik, pages, index)) write(root, file, text);
for (const page of pages) {
  write(root, `static/api/v1/sluzby/${page.id}.json`, page);
  write(root, `static/${page.illustration}`, illustration(page, page.alt));
}
write(root, 'static/api/v1/sluzby.json', index);
for (const { file, item, ...text } of cards(cenik, pages)) {
  write(root, `static/${file}`, await png(card(item, text)));
}
write(root, 'static/api/v1/technologie.json', buildTechnologie(root));
const matrix = computeMatrix(root);
write(root, 'static/api/v1/matrix.json', matrix);
const vitrina = computeVitrina(root, matrix);
write(root, 'static/api/v1/vitrina.json', vitrina);
const pageRoutes = routes(root);
write(root, 'static/api/v1/routes.json', pageRoutes);
write(root, 'static/llms.txt', llms(pageRoutes, root));
const sha =
  process.env.GITHUB_SHA ||
  execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
write(root, 'static/revision.txt', `${sha}\n`);
console.log(
  `prebuild: ${cenik.counts.total} services, ` +
    `${matrix.features.length} features, ${matrix.gaps} gaps, ${pages.length} service pages, ` +
    `${vitrina.counts.nodes} pages in the showcase map`,
);
