#!/bin/bash
# Builds docs/ and runs every check: interface + logic (Chromium via Playwright, synthetic example deck only),
# then the Design Lab smoke test (three looks, phone and desktop).
# Needs Node; once: npm install && npx playwright install chromium (CI does this itself).
set -eo pipefail
cd "$(dirname "$0")"
[ -d node_modules/playwright ] || npm install --silent >/dev/null 2>&1
./build.sh
echo "--- interface and logic (three looks on the phone included)"
node tests/test_app.js docs/index.html tests/shots/app | tail -12
echo "--- Design Lab smoke test"
node tests/smoke.js docs/index.html tests/shots/smoke | tail -1
