#!/usr/bin/env bash
# Tests for the git guardrails hook (PRD §17). Run with `pnpm test:hooks`.
# Builds two throwaway repos (one on main, one on a task branch) and feeds the
# hook sample Bash tool calls, checking each is allowed or blocked as expected.
set -euo pipefail

HOOK="$(cd "$(dirname "$0")" && pwd)/block-dangerous-git.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

setup_repo() {
  local dir="$1" branch="$2"
  git init -q -b main "$dir"
  git -C "$dir" -c user.name=t -c user.email=t@t commit -q --allow-empty -m init
  git -C "$dir" branch feat/existing
  if [ "$branch" != "main" ]; then git -C "$dir" switch -q -c "$branch"; fi
}
setup_repo "$TMP/on-main" main
setup_repo "$TMP/on-feat" feat/1a-thing
mkdir -p "$TMP/on-feat/src" && touch "$TMP/on-feat/src/file.ts"

pass=0
fail=0

# check <allow|block> <repo dir name> <command>
check() {
  local expect="$1" dir="$TMP/$2" cmd="$3" got
  local json
  json=$(CMD="$cmd" DIR="$dir" node -e \
    'process.stdout.write(JSON.stringify({tool_name:"Bash",cwd:process.env.DIR,tool_input:{command:process.env.CMD}}))')
  local rc=0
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
    echo "✖ expected $expect, got $got  [$2]  $cmd"
  fi
}

# --- allowed ---
check allow on-feat 'git status'
check allow on-feat 'git commit -m "feat(server): add thing"'
check allow on-feat 'git push -u origin feat/1a-thing'
check allow on-feat 'git push'
check allow on-feat 'git push origin HEAD'
check allow on-main 'git push -u origin chore/0b-monorepo-root'
check allow on-main 'git switch main && git pull'
check allow on-main 'git switch -c feat/2a-new && git commit -m "feat(client): x"'
check allow on-feat 'git fetch && git merge origin/main'
check allow on-feat 'git commit -m "docs(repo): explain why reset --hard and push --force are blocked"'
check allow on-feat 'git commit -F - <<EOF
docs(repo): heredoc message
git push --force origin main
EOF'
check allow on-feat 'git branch -d feat/existing'
check allow on-feat 'git checkout -- src/file.ts'
check allow on-feat 'git restore src/file.ts'
check allow on-feat 'git rebase -i HEAD~2'
check allow on-feat 'gh pr create --title "chore(repo): x"'
check allow on-main 'git log --oneline'
check allow on-feat 'git clean -n'
check allow on-feat 'git push -u origin feat/1a-thing 2>&1 | tail -4'
check allow on-feat 'git push > /dev/null'
check allow on-feat 'git push origin feat/1a-thing &>/dev/null'
check allow on-feat 'git push 2>/dev/null >>log.txt'

# --- blocked: main ---
check block on-main 'git commit -m "chore(repo): x"'
check block on-main 'git commit --amend --no-edit'
check block on-feat 'git switch main && git commit -m "x"'
check block on-feat 'git checkout main; git commit -m "x"'
check block on-feat 'cd '"$TMP"'/on-main && git commit -m x'
check block on-feat 'git -C '"$TMP"'/on-main commit -m x'
check block on-main 'git push'
check block on-main 'git push origin'
check block on-feat 'git push origin main'
check block on-feat 'git push origin main 2>&1 | tail -4'
check block on-feat 'git push origin main >/dev/null 2>&1'
check block on-feat 'git push origin HEAD:main'
check block on-feat 'git push origin feat/1a-thing:refs/heads/main'
check block on-main 'git rebase feat/existing'
check block on-feat 'bash -c "git push origin main"'

# --- blocked: force, delete, destructive ---
check block on-feat 'git push --force'
check block on-feat 'git push -f origin feat/1a-thing'
check block on-feat 'git push --force-with-lease'
check block on-feat 'git push origin +feat/1a-thing'
check block on-feat 'git push --mirror'
check block on-feat 'git push --all'
check block on-feat 'git push origin --delete feat/old'
check block on-feat 'git push origin :feat/old'
check block on-feat 'git push origin some-branch'
check block on-feat 'git reset --hard'
check block on-feat 'git reset --hard origin/main'
check block on-feat 'git clean -fd'
check block on-feat 'git clean -xdf'
check block on-feat 'git branch -D feat/existing'
check block on-feat 'git branch -d -f feat/existing'
check block on-feat 'git checkout .'
check block on-feat 'git restore .'

# --- blocked: skipping hooks ---
check block on-feat 'git commit --no-verify -m x'
check block on-feat 'git commit -nm x'
check block on-feat 'git push --no-verify'
check block on-feat 'HUSKY=0 git commit -m x'
check block on-feat 'git -c core.hooksPath=/dev/null commit -m x'
check block on-feat 'git config core.hooksPath /dev/null'
check block on-feat 'git config --unset core.hooksPath'
check allow on-feat 'git config core.hooksPath'
check allow on-feat 'git config --get core.hooksPath'

# --- blocked: branch can't be worked out ---
check block on-feat 'git switch - && git commit -m x'
check block on-feat 'gh pr merge 3 --squash --delete-branch && git commit -m x'

echo "git guardrails: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
