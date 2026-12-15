#!/usr/bin/env bash
# Git guardrails (PRD §17). PreToolUse hook on Bash: the logic lives in
# block-dangerous-git.mjs (Node is a prerequisite of the repo; jq is not).
exec node "$(dirname "$0")/block-dangerous-git.mjs"
