---
id: project.ui-stack
version: 1
kind: rule
title: UI on Tailwind 4 + Flowbite without Pro sources, Tera 2 templates, ECharts only via viz.mjs
description: How this public Zola site builds its UI - Flowbite markup adapted from the owner's Pro templates with no Pro file committed, templates within what Zola's Tera 2 renders, and one ECharts layer.
statement: Build the UI on Tailwind 4 + Flowbite with markup adapted from the owner's Flowbite Pro templates but no Pro source file in this public repository, write templates for Zola's Tera 2 (components in `templates/components.html`, not macros; `x[0]` indexing; no `filter` or `trim_*_matches`), and create every browser chart through `ecInit` in `static/js/viz.mjs`.
status: active
class: blocking
depends_on: [fleet.ui-uses-flowbite-pro@1]
tags: [ui, flowbite, zola, tera, echarts]
---

# UI stack

`fleet.ui-uses-flowbite-pro` says the UI is Flowbite Pro; this rule adds what a public Zola
site needs on top of it.

## Required behaviour

- **Flowbite, public**: start from the matching Pro template or block and adapt its markup into
  `templates/`; never commit a Pro source file (HTML, CSS, JS or asset) - the repository is
  public and the licence allows adaptation, not redistribution. Flowbite's open package comes
  from `node_modules` (`scripts/prebuild.mjs` copies it into the ignored `static/js/vendor/`).
- **Tera 2 (Zola, version pinned by `.zola-version`)**: reusable markup is a component in
  `templates/components.html`, not a `{% macro %}`; index arrays as `x[0]`; do not use the
  `filter` or `trim_start_matches`/`trim_end_matches` filters, which Tera 2 lacks.
- **Charts**: in the browser, `ecInit` in `static/js/viz.mjs` is the one call of
  `echarts.init`; a new chart goes through it. Server-side figures (`scripts/readme.mjs`) render
  with ECharts SSR from the same option builder (`static/js/chart-option.mjs`).

## Verification

`grep -rnE '\{%-? *(macro|import)|\| *filter|trim_(start|end)_matches' templates/` prints
nothing; `grep -rn 'echarts.init' static/js` names only `static/js/viz.mjs`; `zola build` (run by
`just verify`) fails a template Tera 2 cannot render. Pro fidelity and the absence of Pro source
files are judged in review.
