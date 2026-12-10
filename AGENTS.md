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
