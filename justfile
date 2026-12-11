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

# Check every outside link of /technologie/ (needs the network; the Verify production job runs it).
links:
    yarn links

# Format the code.
format:
    yarn format

# Run the stdio MCP server.
mcp:
    node mcp/server.mjs

# Done? HEAD on origin/main, served by production, CI, Deploy and Verify production passed there.
# Exit 0 done, 10 not yet, 12 cannot tell (the at-finish gate of .ai/repo/ci/gates.yaml).
deployed:
    node scripts/deployed.mjs
