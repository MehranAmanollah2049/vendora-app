#!/usr/bin/env bash
# Root `postinstall`: install each app inside its own folder (PRD §17.1).
# Running pnpm from the app folder makes the app's own pnpm-workspace.yaml the
# install root, so its settings apply, exactly like CI and Vercel.
set -euo pipefail
cd "$(dirname "$0")/.."
for app in server client; do
  if [ -f "$app/package.json" ]; then
    echo "→ pnpm install ($app)"
    pnpm --dir "$app" install
  fi
done
