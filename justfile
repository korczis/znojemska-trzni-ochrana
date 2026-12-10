# Znojemská tržní ochrana. `just` lists the recipes.

default:
    @just --list

# Install dependencies and the browser for the e2e tests.
setup:
    yarn install
    yarn playwright install chromium-headless-shell

# Build and serve locally with live reload (http://127.0.0.1:1111/).
dev:
    yarn dev

# Build the site into public/.
build:
    yarn build

# The whole gate: lint, build, derived files, matrix, unit + e2e tests, coverage.
verify:
    yarn verify

# Regenerate the README tables, the matrix and the figure from data/.
readme:
    yarn readme

# Format the code.
format:
    yarn format

# Run the stdio MCP server.
mcp:
    node mcp/server.mjs

# Does production serve origin/main? Exit 1 when it is behind.
deployed:
    #!/bin/sh
    set -eu
    git fetch -q origin main
    want="$(git rev-parse origin/main)"
    have="$(curl -fsS "https://korczis.github.io/znojemska-trzni-ochrana/revision.txt?nocache=$want" | tr -d '[:space:]')"
    echo "origin/main $want"
    echo "production  $have"
    test "$want" = "$have"
