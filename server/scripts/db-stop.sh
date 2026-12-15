#!/usr/bin/env bash
# Stops the local MongoDB cleanly. Idempotent.
set -euo pipefail
source "$(dirname "$0")/db-common.sh"
require_binaries

if ! is_running; then
  echo "MongoDB is not running."
  exit 0
fi
mongod --dbpath "$MONGO_DBPATH" --shutdown >/dev/null
echo "✔ MongoDB stopped"
