#!/usr/bin/env bash
# Reports whether the local MongoDB is running and its replica set state.
set -euo pipefail
source "$(dirname "$0")/db-common.sh"
require_binaries

if ! is_running; then
  echo "MongoDB: stopped (start it with pnpm db:start)"
  exit 1
fi
mongo_eval "
  const s = rs.status();
  print('MongoDB: running ' + db.version() + ' on $MONGO_HOST:$MONGO_PORT');
  print('Replica set: ' + s.set + ', this node ' + s.members[0].stateStr);
  print('Data: $MONGO_DBPATH');
"
