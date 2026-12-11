#!/usr/bin/env node
// The /technologie/ section's data: what Majordomus, Algoglyph and Prismatic do for this site,
// read from the repository at build time and written by prebuild to static/api/v1/technologie.json.
//   rules        every rule in force under .ai/repo/rules/ (baseline, fleet pack, project)
//   finish       the finish contract (verification.finish_requires of .ai/repo/policy.yaml)
//   gates        the CI model .ai/repo/ci/gates.yaml
//   hooks        .githooks/*: what each says it guards and the commands it runs
//   projections  the instruction files the policy generates (AGENTS.md, CLAUDE.md, GEMINI.md)
//   mesh         .ai/repo/mesh/mesh.yaml; the worktree convention from AGENTS.md
//   pages        content/technologie/**: titles, order, breadcrumbs, previous and next
//   algorithms   the raw and the derived order of the price list, start orders for the balance
// Outside facts (sites, Algoglyph plates, public repositories) come from data/technologie.toml.
// usage: node scripts/technologie.mjs [--root <dir>] [--check-links]
// exit 0, or 1 when --check-links finds a URL that does not answer, a plate that is not live
// under its title, or a repository that is not public
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'smol-toml';
import { argRoot, loadCenik, readToml } from './lib.mjs';
import { DONE, JOBS, NOT_YET, UNKNOWN } from './deployed.mjs';
import { balanceSteps } from '../static/js/algoritmy.mjs';

export const BLOB = 'https://github.com/korczis/znojemska-trzni-ochrana/blob/main/';
const RULES = [
  ['majordomus', '.ai/repo/rules/vendor/majordomus/rules'],
  ['fleet', '.ai/repo/rules/vendor/fleet/rules'],
  ['project', '.ai/repo/rules/project'],
];

const read = (root, file) => readFileSync(join(root, file), 'utf8');
const clean = (value) =>
  value
    .replace(/\s+#\s.*$/, '')
    .trim()
    .replace(/^"(.*)"$/, '$1');

// A rule's YAML front matter: its top-level `key: value` lines, and from x-majordomus the
// commands that enforce it and the policy key it answers for.
export function ruleMeta(text) {
  const meta = { enforced_by: [], policy_key: null };
  for (const line of (text.split(/^---$/m)[1] ?? '').split('\n')) {
    const top = /^([a-z_]+): (.+)$/.exec(line);
    if (top) meta[top[1]] = clean(top[2]);
    const by = /^ {2}enforced_by: \[(.*)\]/.exec(line);
    if (by) meta.enforced_by = by[1].split(',').map((c) => c.trim());
    const key = /^ {2}policy_key: (\S+)/.exec(line);
    if (key) meta.policy_key = key[1];
  }
  return meta;
}

export function rulesInForce(root) {
  return RULES.flatMap(([origin, dir]) =>
    readdirSync(join(root, dir))
      .filter((file) => /\.v\d+\.md$/.test(file))
      .sort()
      .map((file) => ({ meta: ruleMeta(read(root, `${dir}/${file}`)), file: `${dir}/${file}` }))
      .filter(({ meta }) => meta.status === 'active')
      .map(({ meta, file }) => ({
        id: meta.id,
        version: Number(meta.version),
        title: meta.title,
        class: meta.class,
        statement: meta.statement,
        origin,
        // The header's commands; a project rule without them is enforced by scripts/verify.sh
        // (each one names its check there); any other rule without them is normative text.
        enforcedBy: meta.enforced_by.length
          ? meta.enforced_by
          : origin === 'project'
            ? ['yarn verify']
            : [],
        policyKey: meta.policy_key,
        href: `${BLOB}${file}`,
      })),
  );
}

// The items of a top-level YAML list `key:` (`- k: v` opens an item, `k: v` continues it).
export function listItems(text, key) {
  const items = [];
  let inside = false;
  for (const line of text.split('\n')) {
    if (/^\S/.test(line)) inside = line.startsWith(`${key}:`);
    const field = inside && /^\s+(- )?([a-z_-]+): (.+)$/.exec(line);
    if (!field) continue;
    if (field[1]) items.push({});
    items.at(-1)[field[2]] = clean(field[3]);
  }
  return items;
}

export function finishRequires(policy) {
  const block = /^ {2}finish_requires:\n((?: {4}- .*\n)+)/m.exec(policy)[1];
  return block
    .split('\n')
    .filter(Boolean)
    .map((line) => clean(line.replace(/^ {4}- /, '')));
}

export function mesh(text) {
  return {
    enabled: /^enabled: true$/m.test(text),
    multicast: /^multicast:\n {2}enabled: true$/m.test(text),
    policy: /^ {2}policy: (\S+)/m.exec(text)[1],
    trusted: (text.match(/^ {4}- "?[0-9a-f]{64}/gm) ?? []).length,
  };
}

export function hooks(root) {
  return readdirSync(join(root, '.githooks'))
    .sort()
    .map((name) => {
      const lines = read(root, `.githooks/${name}`).split('\n');
      const commands = lines
        .map((line) => line.trim())
        .filter((line) => /^(MAJORDOMUS_\w+=\S+ )?(majordomus|yarn) /.test(line))
        .map((line) => line.replace(/ <\/dev\/null/, '').replace(/ \|\| exit \$\?$/, ''));
      const purpose = lines
        .filter((line) => line.startsWith('# '))
        .map((line) => line.slice(2))
        .join(' ');
      return { name, purpose, commands, href: `${BLOB}.githooks/${name}` };
    });
}

export function frontMatter(text) {
  return parse(text.split(/^\+\+\+$/m)[1]);
}

// Every page of the section in reading order, each with its breadcrumb, previous and next.
export function technologiePages(root) {
  const base = readToml(root, 'zola.toml').base_url;
  const walk = (dir) =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`],
    );
  const pages = walk('content/technologie')
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      const fm = frontMatter(read(root, file));
      const path = `/${file.slice('content/'.length).replace(/(\/_index)?\.md$/, '')}/`;
      const { poradi: order, blok: block } = fm.extra;
      const short = fm.title.split(':')[0];
      const slug = path.split('/').at(-2);
      const { title, description } = fm;
      return { path, slug, title, short, description, order, block, file };
    })
    .sort((a, b) => a.order - b.order);
  const link = (page) =>
    page
      ? {
          path: page.path,
          title: page.title,
          short: page.short,
          url: `${base}${page.path.slice(1)}`,
        }
      : null;
  const parent = (page) => pages.findLast((p) => p !== page && page.path.startsWith(p.path));
  return pages.map((page, i) => ({
    ...page,
    href: `${BLOB}${page.file}`,
    crumbs: pages.filter((p) => p !== page && page.path.startsWith(p.path)).map(link),
    children: pages
      .filter((p) => parent(p) === page)
      .map((p) => ({ ...link(p), description: p.description })),
    prev: link(pages[i - 1]),
    next: link(pages[i + 1]),
  }));
}

// The start of the balance stepper: the one service, one to five times, that takes most steps.
export function balanceStart(cenik) {
  const starts = cenik.services.flatMap((s) =>
    [1, 2, 3, 4, 5].map((qty) => ({
      id: s.id,
      qty,
      steps: balanceSteps(cenik, { [s.id]: qty }).steps.length - 1,
    })),
  );
  return starts.reduce((best, s) => (s.steps > best.steps ? s : best));
}

export function buildTechnologie(root) {
  const data = readToml(root, 'data/technologie.toml');
  const cenik = loadCenik(root);
  const policy = read(root, '.ai/repo/policy.yaml');
  const rules = rulesInForce(root);
  const tally = (key) =>
    Object.fromEntries(
      [...new Set(rules.map((r) => r[key]))].map((v) => [
        v,
        rules.filter((r) => r[key] === v).length,
      ]),
    );
  const gates = listItems(read(root, '.ai/repo/ci/gates.yaml'), 'gates').map((g) => ({
    id: g.id,
    job: g.job,
    always: g.always === 'true',
    atFinish: g['at-finish'] === 'true',
    network: g.network === 'true',
    runs: g.runs,
    summary: g.summary,
  }));
  const projections = listItems(policy, 'projections').map((p) => ({
    provider: p.provider,
    target: p.target,
    mode: p.mode ?? 'file',
    href: `${BLOB}${p.target}`,
  }));
  const { site } = data.algoglyph;
  const { repo: repos, ...prismatic } = data.prismatic;
  const pages = technologiePages(root);
  return {
    pages,
    byPath: Object.fromEntries(pages.map((p) => [p.path, p])),
    majordomus: {
      ...data.majordomus,
      rules,
      counts: { total: rules.length, origin: tally('origin'), class: tally('class') },
      finish: finishRequires(policy).map((key) => {
        const rule = rules.find((r) => r.policyKey === key);
        return { key, rule: rule ? { id: rule.id, title: rule.title, href: rule.href } : null };
      }),
      deployed: { done: DONE, notYet: NOT_YET, unknown: UNKNOWN, jobs: JOBS },
      gates,
      hooks: hooks(root),
      projections,
      mesh: mesh(read(root, '.ai/repo/mesh/mesh.yaml')),
      worktree: /live at `([^`]+)`/.exec(read(root, 'AGENTS.md'))[1],
    },
    algoglyph: {
      name: data.algoglyph.name,
      site,
      repo: data.algoglyph.repo,
      tagline: data.algoglyph.tagline,
      plates: data.algoglyph.plate.map((p) => ({ ...p, url: `${site}#/p/${p.id}` })),
      order: {
        raw: readToml(root, 'data/services.toml').service.map((s) => s.id),
        sorted: cenik.services.map((s) => s.id),
      },
      start: balanceStart(cenik),
    },
    prismatic: { ...prismatic, repos },
  };
}

export function externalLinks(t) {
  const urls = [t.majordomus.site, t.majordomus.repo, t.algoglyph.site, t.algoglyph.repo];
  urls.push(
    t.prismatic.site,
    ...t.prismatic.repos.flatMap((r) => [r.url, r.homepage].filter(Boolean)),
  );
  return [...new Set(urls)];
}

// Every outside fact, checked: the URL answers (a private repository answers 404), and every
// plate is live in Algoglyph's catalogue under the title the page shows.
// Every request, the catalogue's body included, gives up after timeoutMs: a site that never
// answers fails the check instead of hanging the production stage.
export async function checkLinks(t, fetcher = fetch, timeoutMs = 15_000) {
  const results = [];
  for (const url of externalLinks(t)) {
    let status = 0;
    try {
      status = (await fetcher(url, { signal: AbortSignal.timeout(timeoutMs) })).status;
    } catch {
      status = 0;
    }
    results.push({ url, ok: status >= 200 && status < 400, status });
  }
  let entries = [];
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    entries = (await (await fetcher(`${t.algoglyph.site}catalogue.json`, { signal })).json())
      .entries;
  } catch {
    entries = [];
  }
  for (const plate of t.algoglyph.plates) {
    const entry = entries.find((e) => e.id === plate.id);
    const ok = entry?.status === 'live' && entry.title === plate.title;
    results.push({ url: plate.url, ok, status: entry ? entry.status : 'missing' });
  }
  return results;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const t = buildTechnologie(argRoot(process.argv));
  if (process.argv.includes('--check-links')) {
    const results = await checkLinks(t);
    for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.status} ${r.url}`);
    process.exit(results.every((r) => r.ok) ? 0 : 1);
  }
  console.log(JSON.stringify(t, null, 2));
}
