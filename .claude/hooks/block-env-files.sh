#!/usr/bin/env bash
# Claude Code hook (PRD §17): the logic lives in block-env-files.mjs.
exec node "$(dirname "$0")/block-env-files.mjs"
