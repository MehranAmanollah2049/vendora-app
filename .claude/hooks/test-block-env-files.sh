#!/usr/bin/env bash
# Tests for the env file guard (PRD §17). Run with `pnpm test:hooks`.
# Feeds the hook sample Bash tool calls, checking each is allowed or blocked.
set -euo pipefail

HOOK="$(cd "$(dirname "$0")" && pwd)/block-env-files.sh"
pass=0
fail=0

# check <allow|block> <command>
check() {
  local expect="$1" cmd="$2" got rc=0 json
  json=$(CMD="$cmd" node -e \
    'process.stdout.write(JSON.stringify({tool_name:"Bash",tool_input:{command:process.env.CMD}}))')
  printf '%s' "$json" | "$HOOK" >/dev/null 2>&1 || rc=$?
  case "$rc" in
    0) got=allow ;;
    2) got=block ;;
    *) got="error(exit $rc)" ;;
  esac
  if [ "$got" = "$expect" ]; then
    pass=$((pass + 1))
  else
    fail=$((fail + 1))
    echo "✖ expected $expect, got $got  $cmd"
  fi
}

# --- allowed ---
check allow 'cat server/.env.example'
check allow 'diff client/.env.example server/.env.example'
check allow 'grep -rn "process.env.API_URL" client'
check allow 'pnpm typecheck'
check allow 'git status --porcelain'
check allow 'git commit -m "docs(repo): explain why server/.env is never read"'
check allow 'git add -A && git commit -F - <<EOF
chore(repo): deny reads of .env and .env.local
EOF'
check allow 'gh pr create --title "chore(repo): x" --body "Claude cannot read .env files"'
check allow 'cat <<EOF > notes.md
Never commit .env.local
EOF'

# --- blocked ---
check block 'cat server/.env'
check block 'cat ./client/.env.local'
check block 'head -5 /home/me/repo/server/.env'
check block 'echo FOO=1 >> server/.env'
check block 'echo FOO=1 >>server/.env'
check block 'cp server/.env.example server/.env'
check block 'ls server/.env*'
check block 'source .env && node x.js'
check block 'FILE=server/.env; cat "$FILE"'
check block "sed -i 's/a/b/' 'client/.env.local'"
check block 'grep SECRET server/.env.production'
check block 'cat client/.env.development.local'
check block 'git status && cat server/.env'
check block 'cat > server/.env <<EOF
SECRET=1
EOF'
check block 'HUSKY=0 cat server/.env'

echo "env file guard: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
