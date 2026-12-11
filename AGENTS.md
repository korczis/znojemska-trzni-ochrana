# AGENTS.md

Znojemská tržní ochrana: a fictional Advent price list (bordel / klid, 50:50) as a Zola site on
GitHub Pages, with a static JSON API, a stdio MCP server and an existence matrix. Public repo.

The project's rules live in `.ai/repo/rules/project/`, not here (with the vendored baseline
and fleet pack under `.ai/repo/rules/vendor/`; `majordomus rules list` shows the effective set):

- `project.derived-from-data`: `data/` is the one source; derived files are regenerated.
- `project.one-pricing-logic`: all pricing goes through `static/js/quote.mjs`.
- `project.ui-stack`: Tailwind 4 + Flowbite without Pro sources, Tera 2, ECharts via `viz.mjs`.
- `project.verify-gate`: `just verify` is the gate; every changed line ships its test.
- `project.feature-registry`: a feature enters `data/features.toml` with every column proven.

## Commands

- `just setup` (yarn install, which also points `core.hooksPath` at `.githooks`, plus Chromium);
  `just dev` serves on http://127.0.0.1:1111/; `just verify` is the gate; `yarn format` fixes lint.
- `just links` checks every outside link of /technologie/ (network; the Verify production job
  runs it after each deploy, so `just verify` stays offline).
- Zola must match `.zola-version`; `verify.sh` and the pre-commit hook refuse any other version.
- `static/api/`, `static/revision.txt`, `static/css/app.css` and `public/` are build output
  (gitignored): run `yarn build` after changing `data/`, styles or templates.
- One unit test: `node --test tests/unit/quote.test.mjs` (add `--test-name-pattern '<name>'`).
- One e2e spec: `yarn build && yarn playwright test tests/e2e/order.spec.mjs -g '<title>'`.
  Playwright serves the built `public/` under `/znojemska-trzni-ochrana/` on a port derived
  from the checkout's path (`playwright.config.mjs`, `E2E_PORT` overrides), so worktrees run
  side by side; a stale build tests stale code. Against production: `BASE_URL=<pages url> yarn test:e2e`.
- E2e specs import `test`/`expect` from `tests/e2e/fixtures.mjs` (not `@playwright/test`):
  the fixture records browser coverage, and `cenik(request)` gives prices from the API, so
  tests never hard-code numbers.
- `yarn coverage` only judges what `verify.sh` collected (`NODE_V8_COVERAGE`, `COVERAGE_DIR`);
  run the whole gate to check coverage. An exemption goes in `data/coverage-exemptions.toml`
  (none exist yet) with a written reason.

<!-- majordomus:begin 4fe564d9100b 294efe4fb028e737 -->
# AGENTS.md

This file is a bootstrap, not the rulebook. Read `README.md` for what this
repository is. The provider-neutral AI context and governance layer lives under
[`.ai/`](.ai/), and everything normative is there.

Before substantive planning, implementation, review or repository mutation:

1. read [`.ai/README.md`](.ai/README.md) and follow its discovery protocol,
2. load the effective rules under `.ai/repo/rules/` and resolve their dependencies,
3. load only the skills, workflows and knowledge the task is about,
4. never load `.ai/local/` implicitly; it is this checkout's own state and not context.

This repository is supervised by Majordomus. Run `majordomus context` before working,
take the task lifecycle from `.ai/repo/workflows/task-lifecycle.md`, and expect `check`
and `finish` to refuse work outside the task's scope. The default profile is
`implementation`; the checkpoint interval it sets is `15m`.

Before working under a path, run `majordomus context resolve <path>` (or read the
`README.md` chain from `.ai/` down to that directory): each document adds to its
ancestors and the nearest one does not replace them. A provider's own nested-file
loading is an optimisation; the Majordomus resolution is what applies.

A capability you add or change has use cases: run `majordomus usecase impact` and the
scenarios it names, and close a coverage gap (`majordomus usecase coverage`) with a use
case that executes, per `.ai/repo/workflows/use-cases.md`; `finish` refuses a required
gap.

Linked git worktrees of this repository live at `<repository>-wt/<branch>` — the primary
checkout's sibling named with `-wt`, then the branch name with its hierarchy kept — derived
from git and never chosen or registered; the primary checkout hosts the trunk. Before
implementing, run `majordomus worktree` to see which branch and worktree you are in and
whether that is where the branch belongs; start new work with `majordomus worktree create
<branch>` and continue in the path it prints; bring a misplaced worktree home with
`majordomus worktree migrate` rather than continuing where you are. `majordomus worktree
guard` refuses a feature branch committed elsewhere wherever the pre-commit hook asks it;
the policy's `enforcement` says whether it does, and `majordomus doctor` proves the wiring.

A `.majordomus/` directory, if one exists, is an optional installation of the tool and not
repository context. Do not duplicate shared rules into this file: it is generated, and a
rule that exists here and nowhere else is a bug.
<!-- majordomus:end -->
