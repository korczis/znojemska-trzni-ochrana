# AGENTS.md

Znojemská tržní ochrana: a fictional Advent price list (bordel / klid, 50:50) as a Zola site on
GitHub Pages, with a static JSON API, a stdio MCP server and an existence matrix. Public repo.

- **One source of truth:** `data/services.toml` (price list) and `data/features.toml` (feature
  registry). Everything else is derived: `scripts/prebuild.mjs` writes `static/api/` and
  `static/revision.txt`, `scripts/readme.mjs` the README regions and `docs/pretahovana.svg`.
  Never hand-edit text between `<!-- generated:begin x -->` markers; run `just readme`.
- **One pricing logic:** `static/js/quote.mjs`, used by the page, the MCP server and the build.
- **UI:** Tailwind 4 + Flowbite (markup adapted from the owner's Flowbite Pro templates; no Pro
  source files in this public repo). Zola 0.23 renders Tera 2: components, not macros
  (`templates/components.html`), `x[0]` indexing, no `filter`/`trim_*_matches`.
- **Charts:** ECharts through `static/js/viz.mjs` only (`ecInit` is the one `echarts.init`).
- **Gate:** `just verify` (= `scripts/verify.sh`, the same in CI). It fails on unformatted code,
  a stale README, a matrix gap, a failing unit or e2e test, or any line of `static/js`,
  `scripts`, `mcp` that no test ran (`scripts/coverage.mjs`). Every new line ships its test; UI
  is tested by Playwright in a real Chromium. Tag a test with `@feature <id>`.
- **Done** means: on `main`, deployed, and the **Verify production** job green for that commit
  (`just deployed` compares production's `/revision.txt` with `origin/main`).
- **Adding a feature:** add it to `data/features.toml`, then make every column of the matrix
  true (tests, README, gate, page, `data-explains`, `data-interactive`, API path, MCP tool) or
  give the column a written `*_reason`.

## Commands

- `just setup` (yarn install, which also points `core.hooksPath` at `.githooks`, plus Chromium);
  `just dev` serves on http://127.0.0.1:1111/; `just verify` is the gate; `yarn format` fixes lint.
- Zola must match `.zola-version`; `verify.sh` and the pre-commit hook refuse any other version.
- `static/api/`, `static/revision.txt`, `static/css/app.css` and `public/` are build output
  (gitignored): run `yarn build` after changing `data/`, styles or templates.
- One unit test: `node --test tests/unit/quote.test.mjs` (add `--test-name-pattern '<name>'`).
- One e2e spec: `yarn build && yarn playwright test tests/e2e/order.spec.mjs -g '<title>'`.
  Playwright serves the built `public/` under `/znojemska-trzni-ochrana/` on port 4317, so a
  stale build tests stale code. Against production: `BASE_URL=<pages url> yarn test:e2e`.
- E2e specs import `test`/`expect` from `tests/e2e/fixtures.mjs` (not `@playwright/test`):
  the fixture records browser coverage, and `cenik(request)` gives prices from the API, so
  tests never hard-code numbers.
- `yarn coverage` only judges what `verify.sh` collected (`NODE_V8_COVERAGE`, `COVERAGE_DIR`);
  run the whole gate to check coverage. An exemption goes in `data/coverage-exemptions.toml`
  (none exist yet) with a written reason.
