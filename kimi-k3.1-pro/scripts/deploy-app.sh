#!/usr/bin/env bash
# Optional adapter for a user-installed and authenticated application-publishing CLI.
# This script does not create an app ID, claim a release or invent an online URL.
set -euo pipefail
cd "$(dirname "$0")/.."
CLI="${LARK_CLI_PATH:-lark-cli}"
if ! command -v "$CLI" >/dev/null 2>&1; then
  echo 'Application publisher unavailable. Install and authenticate lark-cli, or set LARK_CLI_PATH.' >&2
  exit 2
fi
bash scripts/build-single-file.sh
if [ -n "${COSMOS_APP_ID:-}" ]; then
  "$CLI" apps +deploy COSMOS.html --app-id "$COSMOS_APP_ID"
else
  "$CLI" apps +deploy COSMOS.html
fi
