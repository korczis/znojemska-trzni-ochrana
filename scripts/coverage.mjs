#!/usr/bin/env node
// Every line of the project's own code ran under the tests (owner rule: tests cover all new
// code). Judged: static/js/*.mjs, scripts/*.mjs, mcp/*.mjs, whole files, not only a diff.
// Readings: V8 block coverage, from Node (NODE_V8_COVERAGE=<dir>/node: the build, the unit tests
// and every process they spawn) and from Chromium (<dir>/browser/*.json, written by the
// Playwright fixture in tests/e2e/fixtures.mjs for every page every e2e test opened).
// A line is covered when any of its characters ran in any reading. Blank lines, comments and
// punctuation-only lines are not judged. A file no reading loaded is refused whole. A browser
// reading of another version of a file than the one on disk is refused.
// Exemptions: data/coverage-exemptions.toml, [[exempt]] file + reason, listed in every run.
// usage: node scripts/coverage.mjs [--dir coverage] [--root <dir>]
// exit 0 every judged line ran, 1 a line no test ran or a stale reading
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argRoot, readToml } from './lib.mjs';

const JUDGED = ['static/js', 'scripts', 'mcp'];

export function judgedFiles(root) {
  return JUDGED.flatMap((dir) =>
    readdirSync(join(root, dir))
      .filter((f) => f.endsWith('.mjs'))
      .map((f) => `${dir}/${f}`),
  );
}

// Count per character: ranges sorted outer first, so an inner block overwrites its function.
export function charCounts(source, functions) {
  const counts = new Int32Array(source.length).fill(-1);
  const ranges = functions
    .flatMap((f) => f.ranges)
    .sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
  for (const r of ranges) counts.fill(r.count, r.startOffset, Math.min(r.endOffset, source.length));
  return counts;
}

export function judgedLine(text) {
  const t = text.trim();
  return t !== '' && !/^(\/\/|\/\*|\*)/.test(t) && !/^[\s{}()[\];,]*$/.test(t);
}

export function coveredLines(source, functions) {
  const counts = charCounts(source, functions);
  const covered = new Set();
  let offset = 0;
  source.split('\n').forEach((text, i) => {
    for (let c = 0; c < text.length; c += 1) {
      if (text[c].trim() && counts[offset + c] > 0) {
        covered.add(i + 1);
        break;
      }
    }
    offset += text.length + 1;
  });
  return covered;
}

function readJson(dir) {
  return existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
    : [];
}

export function readings(root, dir) {
  const byFile = new Map();
  const problems = [];
  const add = (file, source, functions) => {
    if (!byFile.has(file)) byFile.set(file, []);
    byFile.get(file).push({ source, functions });
  };
  const files = new Set(judgedFiles(root));
  const real = realpathSync(root); // V8 reports real paths (/private/var for /var on macOS)
  for (const run of readJson(join(dir, 'node'))) {
    for (const script of run.result ?? []) {
      if (!script.url.startsWith('file:')) continue;
      const file = relative(real, fileURLToPath(script.url));
      if (files.has(file)) add(file, readFileSync(join(root, file), 'utf8'), script.functions);
    }
  }
  for (const entries of readJson(join(dir, 'browser'))) {
    for (const entry of entries) {
      const path = new URL(entry.url).pathname.replace(/^\/[^/]+\//, 'static/');
      if (!files.has(path)) continue;
      if (entry.source !== readFileSync(join(root, path), 'utf8')) {
        problems.push(`${path}: the browser ran another version than the file on disk (rebuild)`);
      } else add(path, entry.source, entry.functions);
    }
  }
  return { byFile, problems };
}

export function judge(root, dir) {
  const exempt = existsSync(join(root, 'data/coverage-exemptions.toml'))
    ? (readToml(root, 'data/coverage-exemptions.toml').exempt ?? [])
    : [];
  const { byFile, problems } = readings(root, dir);
  const report = [];
  for (const e of exempt) {
    if (!e.reason) problems.push(`exemption for ${e.file} has no reason`);
    report.push(`exempt ${e.file}: ${e.reason}`);
  }
  const exempted = new Set(exempt.filter((e) => e.reason).map((e) => e.file));
  for (const file of judgedFiles(root).filter((f) => !exempted.has(f))) {
    const lines = readFileSync(join(root, file), 'utf8').split('\n');
    const covered = new Set(
      (byFile.get(file) ?? []).flatMap((r) => [...coveredLines(r.source, r.functions)]),
    );
    const missed = lines
      .map((t, i) => i + 1)
      .filter((n) => judgedLine(lines[n - 1]) && !covered.has(n));
    const judged = lines.filter(judgedLine).length;
    report.push(`${file}: ${judged - missed.length}/${judged} lines`);
    if (missed.length) problems.push(`${file}: no test ran line ${missed.join(', ')}`);
  }
  return { report, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = argRoot(process.argv);
  const i = process.argv.indexOf('--dir');
  const dir = i >= 0 ? resolve(process.argv[i + 1]) : join(root, 'coverage');
  const { report, problems } = judge(root, dir);
  for (const line of report) console.log(line);
  for (const p of problems) console.error(`refused ${p}`);
  console.log(
    problems.length ? `coverage: ${problems.length} problems` : 'coverage: every judged line ran',
  );
  process.exitCode = problems.length ? 1 : 0;
}
