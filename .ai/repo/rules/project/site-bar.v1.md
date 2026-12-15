---
id: project.site-bar
version: 1
kind: rule
title: Every page meets the owner's site bar, measured in a browser
description: Flowbite 4 semantic tokens, self-hosted Alpine.js, the SEO head and breadcrumbs from the route layer, llms.txt, mobile first (16 px base, 44 px targets at 390 px) and WCAG 2.2 AA in light and dark, proven by tests/e2e/standard.spec.mjs and the site-audit skill.
statement: Style surfaces and text with Flowbite 4's semantic tokens (`bg-neutral-*`, `text-heading`, `text-body`, `border-default*`, `bg-brand`, `text-fg-brand`) instead of raw `gray-*` pairs, keep Alpine.js self-hosted from node_modules for page state, take every page's title, description, canonical and breadcrumb trail from `scripts/routes.mjs` (never from a template), and keep `tests/e2e/standard.spec.mjs` green on every page the site links to, locally and in Verify production.
status: active
class: blocking
depends_on: [fleet.ui-uses-flowbite-pro@1, project.ui-stack@1, project.verify-gate@1]
tags: [ui, seo, mobile, accessibility, flowbite, alpine]
---

# Site bar

The owner judges a public site by measurement (global instructions, "A public site meets the
owner's bar, measured"); this rule names where each part of that bar lives here.

## Required behaviour

- **Tokens**: `styles/app.css` imports `flowbite/src/themes/default` and maps the grays to the
  Tailwind v3 values whose contrast is measured. Templates and `static/js` write the semantic
  tokens; a raw `gray-*` class needs a reason (a surface that is dark in both modes, a printed
  leaflet).
- **Alpine**: `scripts/prebuild.mjs` copies `alpinejs` into `static/js/vendor/`;
  `static/js/site.mjs` registers `$store.theme` and starts Alpine after every module ran, so a
  page module registers its `Alpine.data` on `alpine:init`. Never a CDN.
- **Route layer**: `scripts/routes.mjs` derives every page's title (10-65 characters), social
  title, description (50-170), short name and breadcrumb trail from `content/`; prebuild writes
  `static/api/v1/routes.json` and `static/llms.txt`; `templates/base.html` renders the head, the
  JSON-LD `BreadcrumbList` and the visible breadcrumb from it. A template with its own trail
  sets `own_breadcrumbs = true`.
- **Mobile first**: below 768 px the base layer makes `text-sm` 16 px and every control that is
  not a link in running text a 44 x 44 px target; a page adds explicit sizes where a table or a
  paragraph holds a control. No page scrolls sideways at 320 px.
- **Accessibility**: axe-core finds no WCAG 2.2 AA violation in light and dark at 390 and
  1280 px; a list too long for a phone goes behind a `<details>` rather than below 24 px.

## Verification

`just verify` runs `tests/e2e/standard.spec.mjs` (crawled from the landing, never a typed list)
and `tests/unit/routes.test.mjs`; Verify production runs the same spec on the deployed site.
Before a PR that touches the UI, serve the build under `/znojemska-trzni-ochrana/` and run
`node ~/.claude/skills/site-audit/site-audit.cjs <local url> --site-url
https://korczis.github.io/znojemska-trzni-ochrana/ --axe --denylist
~/.config/korczis-hub/nda-denylist.txt`; it must exit 0.
