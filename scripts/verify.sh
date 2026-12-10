#!/bin/sh
# The whole gate, locally and in CI: build, derived files current, matrix without gaps, unit and
# e2e tests, and every judged line covered. Node's V8 coverage is collected only from our own
# processes (prebuild, readme, matrix, unit tests and what they spawn), never from Tailwind or
# the Playwright runner; Chromium's comes from the e2e fixture.
set -eu
cd "$(dirname "$0")/.."
pin="$(tr -d '[:space:]' < .zola-version)"
have="$(zola --version | awk '{print $2}')"
[ "$pin" = "$have" ] || { echo "zola $have, but .zola-version pins $pin" >&2; exit 1; }

yarn -s lint
rm -rf coverage && mkdir -p coverage/node coverage/browser
export COVERAGE_DIR="$PWD/coverage"
NODE_V8_COVERAGE="$COVERAGE_DIR/node" yarn -s prebuild
yarn -s css
zola build
NODE_V8_COVERAGE="$COVERAGE_DIR/node" yarn -s readme:check
NODE_V8_COVERAGE="$COVERAGE_DIR/node" yarn -s matrix
NODE_V8_COVERAGE="$COVERAGE_DIR/node" yarn -s test:unit
yarn -s test:e2e
yarn -s coverage
