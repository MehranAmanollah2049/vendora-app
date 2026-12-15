#!/usr/bin/env bash
# Run every check for one or both apps and print only what failed, so a green
# run costs a few lines instead of pages of tool output.
#
#   pnpm check            server and client
#   pnpm check server     one app
#   pnpm check client --no-build   skip the (slow) build
#
# On failure it prints the last 60 lines of that check's output and exits 1.
set -uo pipefail
cd "$(dirname "$0")/.."

apps=()
build=1
for arg in "$@"; do
  case "$arg" in
    server | client) apps+=("$arg") ;;
    --no-build) build=0 ;;
    *) echo "Unknown argument: $arg" >&2; exit 2 ;;
  esac
done
[ ${#apps[@]} -gt 0 ] || apps=(server client)

checks=(typecheck lint format:check test)
[ "$build" = 1 ] && checks+=(build)

log=$(mktemp)
trap 'rm -f "$log"' EXIT
failed=0

for app in "${apps[@]}"; do
  for check in "${checks[@]}"; do
    start=$SECONDS
    if pnpm --dir "$app" run "$check" >"$log" 2>&1; then
      echo "ok   $app $check ($((SECONDS - start))s)"
    else
      failed=1
      echo "FAIL $app $check ($((SECONDS - start))s)"
      echo "---- last 60 lines ----"
      tail -n 60 "$log"
      echo "-----------------------"
    fi
  done
done

exit "$failed"
