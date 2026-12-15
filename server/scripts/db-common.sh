# Shared settings for the local MongoDB scripts (PRD §16.1). Sourced, not run.
MONGO_PORT="${MONGO_PORT:-27018}" # 27018, not 27017: inventory-app's local mongod may already use 27017.
MONGO_HOST="127.0.0.1"
MONGO_REPLSET="rs0"
MONGO_HOME="${MONGO_HOME:-$HOME/.local/share/vendora-mongo}"
MONGO_DBPATH="$MONGO_HOME/db"
MONGO_LOG="$MONGO_HOME/mongod.log"
MONGO_PIDFILE="$MONGO_HOME/mongod.pid"
export PATH="$HOME/.local/bin:$PATH"

require_binaries() {
  for bin in mongod mongosh; do
    if ! command -v "$bin" >/dev/null 2>&1; then
      echo "✖ $bin not found. Install MongoDB 8 + mongosh and put them on PATH (e.g. ~/.local/bin)." >&2
      exit 1
    fi
  done
}

# Runs a mongosh expression against the local server; prints its result.
mongo_eval() {
  mongosh "mongodb://$MONGO_HOST:$MONGO_PORT/?directConnection=true" \
    --quiet --norc --eval "$1"
}

is_running() {
  mongo_eval 'db.runCommand({ ping: 1 }).ok' >/dev/null 2>&1
}
