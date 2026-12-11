// A scratch copy of the repository for entry-point tests: scripts run with --root <copy>, so a
// test never writes into the real tree. node_modules is linked, not copied.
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
  'README.md',
  'AGENTS.md',
  '.ai/repo',
  '.githooks',
  'package.json',
  'zola.toml',
];

export function tempRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'zto-'));
  for (const item of KEEP) {
    cpSync(join(ROOT, item), join(dir, item), {
      recursive: true,
      filter: (src) => !src.includes('/static/js/vendor'),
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
