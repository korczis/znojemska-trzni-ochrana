// A scratch copy of the repository for entry-point tests: scripts run with --root <copy>, so a
// test never writes into the real tree. node_modules is linked, not copied, and derived trees
// (the vendored scripts, the generated service pages) are left out, so a copy is the same
// whether or not prebuild has run in the real tree.
import { cpSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export const ROOT = resolve(import.meta.dirname, '../..');
const KEEP = [
  'data',
  'content',
  'templates',
  'static/js',
  'scripts',
  'mcp',
  'tests',
  'docs',
  'styles',
  'README.md',
  'AGENTS.md',
  '.ai/repo',
  '.githooks',
  'package.json',
  'zola.toml',
  '.zola-version',
  '.prettierrc.json',
  'playwright.config.mjs',
];

const DERIVED = ['static/js/vendor', 'content/sluzby'];

export function tempRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'zto-'));
  for (const item of KEEP) {
    cpSync(join(ROOT, item), join(dir, item), {
      recursive: true,
      filter: (src) => !DERIVED.some((d) => `${src}/`.startsWith(`${join(ROOT, d)}/`)),
    });
  }
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
  return dir;
}

// Runs a repository script (from the real tree) against a root; inherits NODE_V8_COVERAGE.
export function run(script, args = [], options = {}) {
  const result = spawnSync(process.execPath, [join(ROOT, script), ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...options.env },
    input: options.input,
    cwd: options.cwd,
  });
  return { code: result.status, out: result.stdout, err: result.stderr };
}
