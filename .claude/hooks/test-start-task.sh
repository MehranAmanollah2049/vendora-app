#!/usr/bin/env bash
# Tests for start-task.mjs (PRD §17). Run with `pnpm test:hooks`.
set -uo pipefail
cd "$(dirname "$0")/../.."
hook=.claude/hooks/start-task.sh
fail=0

expect() { # prompt, grep pattern ("" means no output expected)
  out=$(printf '{"prompt":"%s"}' "$1" | CLAUDE_PROJECT_DIR=$PWD bash "$hook")
  if [ -z "$2" ]; then
    [ -z "$out" ] && echo "ok   '$1' → nothing" || { echo "FAIL '$1' → expected nothing"; fail=1; }
  elif grep -q -- "$2" <<<"$out"; then
    echo "ok   '$1' → $2"
  else
    echo "FAIL '$1' → expected $2"; fail=1
  fi
}

expect "start phase 6 task A" "## Task 6A:"
expect "Start phase 06, task 2" "## Task 6B:"
expect "start phase 6 task 6B" "## Task 6B:"
expect "start phase 0 task B" "## Task 0B:"
expect "start phase 6 task Z" "Task 6Z not found"
expect "please start phase 6 task a now" "## Task 6A:"
expect "what is phase 6 about?" ""
expect "hello" ""
exit "$fail"
