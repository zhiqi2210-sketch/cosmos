# COSMOS self-contained deployment artifact.
# Run in bash on Windows/macOS/Linux: bash scripts/build-single-file.sh
# No Python, PowerShell or external resource is required by the generated HTML.
set -euo pipefail
cd "$(dirname "$0")/.."
COSMOS_SINGLE_FILE=1 npm run build:single
cp dist-single/index.html COSMOS.html

# Fail if the production HTML retained asset URLs, external scripts or stylesheets.
if grep -Eiq '(src|href)=[[:space:]]*["'"'"'][^"'"'"']*/assets/|<script[^>]+src=|<link[^>]+rel=["'"'"']stylesheet' COSMOS.html; then
  echo 'Self-contained validation failed: external asset reference found.' >&2
  exit 1
fi
printf 'COSMOS.html: %s bytes; self-contained asset validation passed.\n' "$(wc -c < COSMOS.html | tr -d ' ')"
