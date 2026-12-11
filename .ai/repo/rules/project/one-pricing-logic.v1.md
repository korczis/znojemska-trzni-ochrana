---
id: project.one-pricing-logic
version: 1
kind: rule
title: All pricing logic lives in static/js/quote.mjs
description: The page, the MCP server and the build compute quotes, the 50:50 balance and price formatting through one module, so the three surfaces cannot disagree.
statement: Compute every quote, share, verdict, balance and formatted price through `static/js/quote.mjs`, imported by `static/js/app.mjs`, `mcp/tools.mjs` and `scripts/`; never reimplement pricing arithmetic or formatting anywhere else.
status: active
class: blocking
depends_on: [project.derived-from-data@1]
tags: [pricing, mcp, ui]
---

# One pricing logic

The browser, the MCP tools `kalkulace` and `dorovnat` and the README all show prices. Two
implementations of the 50:50 rule would give two answers to one order.

## Required behaviour

- `static/js/quote.mjs` is a pure module (no DOM, no Node API) that both the browser and Node
  load; it owns `quote`, `balanceOrder`, `share`, `verdict`, `formatKc`, order parsing and
  service sorting.
- `static/js/app.mjs`, `mcp/tools.mjs`, `scripts/lib.mjs` and `scripts/readme.mjs` import from
  it; a new surface that needs a price does the same.
- Tests read prices from the API (`cenik(request)` in `tests/e2e/fixtures.mjs`) or from
  `data/`, never hard-code them.

## Verification

`grep -rln "quote.mjs" static/js mcp scripts` lists every consumer; a review refuses price
arithmetic outside `static/js/quote.mjs`. `node --test tests/unit/quote.test.mjs` covers the
module and `yarn coverage` refuses any line of it no test ran.
