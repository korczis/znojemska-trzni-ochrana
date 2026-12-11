#!/usr/bin/env node
// The at-finish gate of .ai/repo/ci/gates.yaml (rule fleet.done-means-deployed-and-verified):
// `majordomus finish --outcome completed` runs it live and refuses unless it exits 0. Three facts,
// read, never assumed:
//   1. on the trunk: HEAD (or --head) is an ancestor of origin/main after a fetch;
//   2. served: production's /revision.txt names a commit that contains it (containment, not
//      equality: a later landing serves the earlier one too);
//   3. verified: the newest Pages run of that served commit passed CI, Deploy and Verify
//      production (a later run that failed, e.g. a workflow_dispatch, is the verdict).
// usage: node scripts/deployed.mjs [--head <rev>] [--site <url>] [--repo <owner/name>]
// exit 0 done, 10 not yet (the line says why), 12 cannot tell
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SITE = 'https://korczis.github.io/znojemska-trzni-ochrana/';
export const REPO = 'korczis/znojemska-trzni-ochrana';
export const WORKFLOW = 'pages.yml';
export const JOBS = ['CI', 'Deploy', 'Verify production'];
export const DONE = 0;
export const NOT_YET = 10;
export const UNKNOWN = 12;

const short = (sha) => sha.slice(0, 7);

// The newest run of a list from `gh run list --json databaseId,createdAt`; null when empty.
export function newestRun(list) {
  const sorted = [...list].sort((a, b) => String(b.createdAt).localeCompare(a.createdAt));
  return sorted[0] ?? null;
}

// Which of the required jobs passed in one run; null when unread.
export function passedJobs(jobs) {
  if (!jobs) return null;
  const passed = new Set(jobs.filter((j) => j.conclusion === 'success').map((j) => j.name));
  return JOBS.filter((name) => passed.has(name));
}

export function verdict({ rev = 'HEAD', head, onTrunk, served, contained, passed }) {
  if (!head) return { code: UNKNOWN, line: `cannot resolve ${rev} to a commit` };
  const h = short(head);
  if (onTrunk === null) return { code: UNKNOWN, line: 'cannot fetch origin/main' };
  if (!onTrunk) return { code: NOT_YET, line: `HEAD ${h} is not on origin/main` };
  if (!served) return { code: UNKNOWN, line: 'production /revision.txt names no commit' };
  const s = short(served);
  if (contained === null) return { code: UNKNOWN, line: `served commit ${s} is unknown here` };
  if (!contained) return { code: NOT_YET, line: `production serves ${s}, without HEAD ${h}` };
  if (!passed) return { code: UNKNOWN, line: `cannot read the Pages runs of ${s}` };
  const missing = JOBS.filter((name) => !passed.includes(name));
  if (missing.length) return { code: NOT_YET, line: `on ${s} not passed: ${missing.join(', ')}` };
  return { code: DONE, line: `HEAD ${h} is on main, served in ${s}, ${JOBS.join(', ')} passed` };
}

// deps: git(args) -> stdout (throws), gitOk(args) -> true | false | null (1 is false, else null),
// fetchText(url) -> text | null, gh(args) -> parsed JSON (throws).
export async function gather(deps, { head: rev = 'HEAD', site = SITE, repo = REPO } = {}) {
  let head = null;
  try {
    head = deps.git(['rev-parse', '--verify', '--end-of-options', `${rev}^{commit}`]);
  } catch {
    // unresolvable: a bad --head, no repository, no git
  }
  const facts = { rev, head, onTrunk: null, served: null, contained: null, passed: null };
  if (!head) return facts;
  if (deps.gitOk(['fetch', '--quiet', 'origin', 'main']) !== true) return facts;
  facts.onTrunk = deps.gitOk(['merge-base', '--is-ancestor', head, 'origin/main']);
  if (!facts.onTrunk) return facts;
  // A fresh query on every call: the CDN caches each URL for minutes, and a repeated `finish`
  // must not keep reading the answer it got before the deploy.
  const nocache = `${head}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const text = ((await deps.fetchText(`${site}revision.txt?nocache=${nocache}`)) ?? '').trim();
  if (!/^[0-9a-f]{40}$/.test(text)) return facts;
  facts.served = text;
  const known = () => deps.gitOk(['cat-file', '-e', `${text}^{commit}`]) === true;
  if (!known()) deps.gitOk(['fetch', '--quiet', 'origin', text]);
  if (!known()) return facts;
  facts.contained = deps.gitOk(['merge-base', '--is-ancestor', head, text]);
  if (!facts.contained) return facts;
  try {
    const list = deps.gh(
      ['run', 'list', '--repo', repo, '--workflow', WORKFLOW, '--commit', text].concat([
        '--limit',
        '20',
        '--json',
        'databaseId,createdAt',
      ]),
    );
    const newest = newestRun(list);
    facts.passed = newest
      ? passedJobs(
          deps.gh(['run', 'view', String(newest.databaseId), '--repo', repo, '--json', 'jobs'])
            .jobs,
        )
      : [];
  } catch {
    facts.passed = null;
  }
  return facts;
}

export function realDeps(cwd = process.cwd()) {
  const run = (cmd, args, timeout) =>
    execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout });
  return {
    git: (args) => run('git', args, 90_000).trim(),
    gitOk: (args) => {
      try {
        run('git', args, 90_000);
        return true;
      } catch (e) {
        return e.status === 1 ? false : null;
      }
    },
    fetchText: async (url) => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
        return res.ok ? await res.text() : null;
      } catch {
        return null;
      }
    },
    gh: (args) => JSON.parse(run('gh', args, 60_000)),
  };
}

export function options(argv) {
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return { head: opt('--head'), site: opt('--site'), repo: opt('--repo') };
}

// Real paths on both sides: started through a symlink, a plain comparison is false and the gate
// would exit 0 without judging anything.
if (import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const given = Object.entries(options(process.argv.slice(2))).filter(([, v]) => v);
  const { code, line } = verdict(await gather(realDeps(), Object.fromEntries(given)));
  console.log(line);
  process.exit(code);
}
