#!/usr/bin/env bash
# Starts the local single-node replica set `rs0` (PRD §16.1). Idempotent:
# does nothing if it's already running, initiates rs0 on first run, and
# returns only once the node accepts writes.
set -euo pipefail
source "$(dirname "$0")/db-common.sh"
require_binaries

if ! is_running; then
  mkdir -p "$MONGO_DBPATH"
  echo "→ starting mongod on $MONGO_HOST:$MONGO_PORT (data: $MONGO_DBPATH)"
  mongod \
    --replSet "$MONGO_REPLSET" \
    --bind_ip "$MONGO_HOST" \
    --port "$MONGO_PORT" \
    --dbpath "$MONGO_DBPATH" \
    --logpath "$MONGO_LOG" --logappend \
    --pidfilepath "$MONGO_PIDFILE" \
    --fork >/dev/null
fi

for _ in $(seq 1 30); do
  is_running && break
  sleep 1
done
is_running || { echo "✖ mongod did not start; see $MONGO_LOG" >&2; exit 1; }

# First run: create the replica set (transactions need one).
mongo_eval "(() => {
  try { rs.status() } catch (e) {
    if (e.codeName !== 'NotYetInitialized') throw e;
    rs.initiate({ _id: '$MONGO_REPLSET', members: [{ _id: 0, host: '$MONGO_HOST:$MONGO_PORT' }] });
    print('→ initiated replica set $MONGO_REPLSET');
  }
})()"

for _ in $(seq 1 30); do
  if [ "$(mongo_eval 'db.hello().isWritablePrimary' 2>/dev/null)" = "true" ]; then
    echo "✔ MongoDB ready: mongodb://$MONGO_HOST:$MONGO_PORT/?replicaSet=$MONGO_REPLSET"
    exit 0
  fi
  sleep 1
done
echo "✖ replica set $MONGO_REPLSET did not become primary; see $MONGO_LOG" >&2
exit 1
