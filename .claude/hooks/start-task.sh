#!/usr/bin/env bash
# Claude Code hook (PRD §17): the logic lives in start-task.mjs.
exec node "$(dirname "$0")/start-task.mjs"
