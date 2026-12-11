---
schema: context/v1
id: ai.repo.ci
kind: context
title: CI model
description: The gates .github/workflows/pages.yml runs, as the model Majordomus plans and judges a task from.
status: active
scope: subtree
providers: ["*"]
audience: [human, agent]
composition: extend
order: 100
---

# CI model

`gates.yaml` names the gates of `.github/workflows/pages.yml` and the command that reproduces
each locally. `verify` is the CI job (`yarn verify`, the same gate locally and in CI), on every
change. `deployed` is asked by `majordomus finish --outcome completed`, never by CI: it runs
`node scripts/deployed.mjs` live and answers 0 when HEAD is on `origin/main`, production's
`/revision.txt` serves a build containing it and CI, Deploy and Verify production passed on that
build; 10 when one of those is not yet true; 12 when it cannot tell. A gate added to the
workflow without a line here, or the reverse, is a defect of both.
