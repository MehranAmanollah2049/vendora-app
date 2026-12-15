#!/usr/bin/env bash
# Claude Code hook (PRD §17): the logic lives in format-on-edit.mjs.
exec node "$(dirname "$0")/format-on-edit.mjs"
