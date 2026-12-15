#!/usr/bin/env bash
# Claude Code hook (PRD §17): the logic lives in typecheck-on-stop.mjs.
exec node "$(dirname "$0")/typecheck-on-stop.mjs"
