---
id: project.derived-from-data
version: 1
kind: rule
title: data/ is the one source of truth; every derived file is regenerated, never hand-edited
description: The price list and the feature registry live in data/; the JSON API, the revision stamp, the README regions and the README figure are derived from them by scripts.
statement: Change prices and features only in `data/services.toml` and `data/features.toml`, never hand-edit a derived file or the text between `<!-- generated:begin x -->` and `<!-- generated:end x -->` markers, and regenerate with `just readme` (README regions, `docs/pretahovana.svg`) and `yarn build` (`static/api/`, `static/revision.txt`).
status: active
class: blocking
depends_on: []
tags: [data, derivation, readme, api]
---

# Derived from data

A number typed into the README or the API drifts from the price list the page renders; one
source and generated copies cannot.

## Required behaviour

- **Sources**: `data/services.toml` (price list) and `data/features.toml` (feature registry).
  Nothing else holds a price, a service name or a feature.
- **Derived, gitignored**: `scripts/prebuild.mjs` writes `static/api/v1/cenik.json`,
  `static/api/v1/matrix.json`, `static/api/openapi.json`, `static/revision.txt` and the vendored
  `static/js/vendor/` bundles. Never commit or edit them; run `yarn build`.
- **Derived, committed**: `scripts/readme.mjs` writes the README's generated regions (prices,
  matrix) and `docs/pretahovana.svg` (ECharts SSR). Edit only outside the markers; after any
  change to `data/` or to what the regions render, run `just readme` and commit the result.
- A new derived artefact is written by a script with a `--check` mode wired into
  `scripts/verify.sh`, never maintained by hand.

## Verification

`yarn readme:check` (run by `just verify`, so by CI) exits 1 naming each stale file;
`git status --short static/api static/revision.txt` is empty because they are ignored.
