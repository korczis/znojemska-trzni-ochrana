---
id: project.feature-registry
version: 1
kind: rule
title: A feature is added through data/features.toml with every matrix column proven or reasoned
description: This repository's form of the existence matrix - the registry, the nine columns scripts/matrix.mjs derives, and the written reason a column that does not apply carries.
statement: Add or change a feature by editing its `[[feature]]` entry in `data/features.toml`, then make every column of the matrix true - tests (tagged `@feature <id>`), docs (README names it), enforced (a gate script `verify.sh` runs), visible (its page), deployed (an e2e spec), explained (`data-explains`), interactive (`data-interactive`), api (an OpenAPI path), mcp (a tool in `mcp/tools.mjs`) - or give the column a written `*_reason`.
status: active
class: blocking
depends_on: [fleet.capability-exists-on-every-surface@1, project.derived-from-data@1]
tags: [features, existence, matrix, api, mcp]
---

# Feature registry

`fleet.capability-exists-on-every-surface` requires a derived existence matrix; this rule
names where it lives here and what each cell needs, so a new feature is added the same way
every time.

## Required behaviour

- The registry is `data/features.toml`; its header documents the fields. A feature has `id`,
  `name`, `tests`, `gate`, `page`, and either `interactive`, `api`, `mcp` or the matching
  `interactive_reason`, `api_reason`, `mcp_reason`.
- `scripts/matrix.mjs` derives each cell from the tree: listed tests exist and carry
  `@feature <id>`; README names the feature outside generated regions; `gate` is a
  `package.json` script that `scripts/verify.sh` runs; the page (content file, optional
  `#anchor`) exists; one test is an e2e spec (run on production by Verify production); the page
  carries `data-explains="<id>"` and `data-interactive="<id>"`; `api` is a path of the derived
  OpenAPI; `mcp` is a tool of `mcp/tools.mjs`.
- A reason is a sentence a reader can check, not a placeholder. Never hand-type matrix
  output; it is derived into the README, `static/api/v1/matrix.json` and the matrix page.

## Verification

`yarn matrix` (run by `just verify`) exits 1 on any gap and prints the matrix;
`node scripts/matrix.mjs` shows each cell with its evidence or reason.
