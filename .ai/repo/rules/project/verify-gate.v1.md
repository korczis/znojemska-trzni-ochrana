---
id: project.verify-gate
version: 1
kind: rule
title: just verify is the one gate, and every changed line ships the test that runs it
description: scripts/verify.sh is the gate locally, in the pre-commit path and in CI; it refuses unformatted code, stale derived files, a matrix gap, a failing test or any judged line no test ran, and UI is tested by Playwright in a real Chromium.
statement: Pass `just verify` (`scripts/verify.sh`, the same command CI runs) before claiming progress; ship with every change the tests that run each line it adds or modifies in `static/js`, `scripts` and `mcp`, test UI with Playwright specs that import `test`/`expect` from `tests/e2e/fixtures.mjs`, tag each test with `@feature <id>`, and put any coverage exemption in `data/coverage-exemptions.toml` with a written reason.
status: active
class: blocking
depends_on: [fleet.done-means-deployed-and-verified@1]
tags: [testing, coverage, playwright, ci]
---

# Verify gate

One command decides whether a change is acceptable, and it is the same command on every
machine and in CI (`.github/workflows/pages.yml` job CI runs `yarn verify`, and Deploy needs
it), so a local pass predicts the deploy.

## Required behaviour

- `scripts/verify.sh` runs, in order: the Zola version pin, `yarn lint` (Prettier),
  `yarn prebuild`, `yarn css`, `zola build`, `yarn readme:check`, `yarn matrix`,
  `yarn test:unit`, `yarn test:e2e`, `yarn coverage`. Do not skip, reorder or weaken a step;
  a new check is a step of this script.
- **Coverage**: `scripts/coverage.mjs` judges every line of `static/js/*.mjs`, `scripts/*.mjs`
  and `mcp/*.mjs` from V8 coverage (Node via `NODE_V8_COVERAGE`, Chromium via the e2e fixture)
  and refuses a line no test ran. Every new or changed line ships its test in the same change.
- **UI**: browser behaviour is proven by Playwright specs in `tests/e2e/` in a real Chromium,
  against real built pages, not by unit tests of helpers. Specs import from
  `tests/e2e/fixtures.mjs`, which records browser coverage and gives prices from the API.
- **Tags**: a test that proves a feature carries `@feature <id>` with the id from
  `data/features.toml`; the matrix reads those tags.
- **Exemptions**: only in `data/coverage-exemptions.toml` (`[[exempt]]` file + reason); every
  run lists them.
- "Done" is `fleet.done-means-deployed-and-verified`: the Verify production job runs the same
  e2e suite against the deployed site.

## Verification

`just verify` exits 0. `yarn coverage` alone only judges what `verify.sh` collected; run the
whole gate to check coverage.
