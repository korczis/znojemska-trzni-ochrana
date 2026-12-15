// The route layer: every page Zola renders from content/ (scripts/vitrina.mjs contentPages, so the
// generated service pages count too), each with what search engines and readers are told about
// it: the <title> (10-65 characters), its social title, the meta description (50-170), its
// short name and its
// breadcrumb trail from the landing. base.html reads it for the head, the JSON-LD BreadcrumbList
// and the visible breadcrumb; prebuild writes it to static/api/v1/routes.json and derives
// static/llms.txt from it. One source, so the title a page shows, the trail it links and the
// index a language model reads cannot disagree.
import { contentPages } from './vitrina.mjs';
import { readToml } from './lib.mjs';

export const TITLE = { min: 10, max: 65 };
export const DESCRIPTION = { min: 50, max: 170 };
/** The landing's name in every breadcrumb trail (the price list is what the landing is). */
export const HOME = 'Ceník';
const SEP = ' · ';

const length = (s) => [...s].length;
const flat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();

/** Text cut at a word to at most `max` characters, ending in an ellipsis when cut. */
export function clip(text, max) {
  const t = flat(text);
  if (length(t) <= max) return t;
  const chars = [...t];
  const cut = chars.slice(0, max - 1).join('');
  // A cut that ends a word keeps it; else back to the last whole word.
  const word = chars[max - 1] === ' ' ? cut.length : cut.lastIndexOf(' ');
  return `${(word > max / 2 ? cut.slice(0, word) : cut).replace(/[\s,.;:·–—-]+$/, '')}…`;
}

/** The <title>: the page's title with the site's name when both fit, else the title alone. */
export function fitTitle(title, site) {
  const t = flat(title);
  if (t === site) return site;
  const full = `${t}${SEP}${site}`;
  if (length(full) <= TITLE.max) return full;
  return length(t) >= TITLE.min ? clip(t, TITLE.max) : clip(full, TITLE.max);
}

/** The meta description: whole sentences up to 170 characters; a short one gets the site's. */
export function fitDescription(text, fallback) {
  let d = flat(text);
  if (length(d) < DESCRIPTION.min) d = flat(`${d} ${fallback}`);
  if (length(d) <= DESCRIPTION.max) return d;
  const sentences = d.split(/(?<=[.!?])\s+/);
  let out = '';
  for (const s of sentences) {
    const next = flat(`${out} ${s}`);
    if (length(next) > DESCRIPTION.max) break;
    out = next;
  }
  return length(out) >= DESCRIPTION.min ? out : clip(d, DESCRIPTION.max);
}

/** A page's name in a trail: its title up to the first ' · ' or ': '. */
export const shortName = (title) => flat(title).split(/ · |: /)[0];

/** Every rendered page by its path ('/', '/sluzby/', ...), redirects left out. */
export function routes(root) {
  const config = readToml(root, 'zola.toml');
  const site = config.title;
  const base = config.base_url;
  const pages = contentPages(root).filter((p) => !p.redirect);
  const byPath = new Map(pages.map((p) => [p.path, p]));
  const url = (path) => `${base}${path.slice(1)}`;
  const name = (p) => (p.path === '/' ? HOME : flat(p.fm.extra?.crumb ?? shortName(p.title)));
  const out = {};
  for (const p of [...pages].sort((a, b) => a.path.localeCompare(b.path))) {
    const parts = p.path.split('/').filter(Boolean);
    const trail = ['/', ...parts.map((_, i) => `/${parts.slice(0, i + 1).join('/')}/`)];
    const crumbs = trail
      .filter((path) => byPath.has(path))
      .map((path) => ({ name: name(byPath.get(path)), path, url: url(path) }));
    out[p.path] = {
      path: p.path,
      url: url(p.path),
      name: name(p),
      title: fitTitle(p.fm.extra?.title ?? p.title, site),
      // OpenGraph and Twitter name the site in og:site_name: their title is the page's own.
      ogTitle: clip(p.fm.extra?.title ?? p.title, TITLE.max),
      description: fitDescription(p.fm.description ?? config.description, config.description),
      crumbs: p.path === '/' ? [] : crumbs,
    };
  }
  return out;
}

/** llms.txt (llmstxt.org): the site, then every page grouped by its first path segment. */
export function llms(all, root) {
  const config = readToml(root, 'zola.toml');
  const list = Object.values(all);
  const groups = new Map();
  for (const r of list.filter((x) => x.path !== '/')) {
    const top = `/${r.path.split('/')[1]}/`;
    groups.set(top, [...(groups.get(top) ?? []), r]);
  }
  const lines = [`# ${config.title}`, '', `> ${config.description}`, ''];
  lines.push(`- [${all['/'].title}](${all['/'].url}): ${all['/'].description}`, '');
  for (const [top, group] of groups) {
    lines.push(`## ${all[top]?.name ?? top}`, '');
    for (const r of group) lines.push(`- [${r.title}](${r.url}): ${r.description}`);
    lines.push('');
  }
  lines.push(
    '## Optional',
    '',
    `- [API (OpenAPI)](${config.base_url}api/openapi.json): ceník, služby, matice a stránky jako JSON`,
    `- [Mapa webu](${config.base_url}sitemap.xml)`,
    '',
  );
  return lines.join('\n');
}
