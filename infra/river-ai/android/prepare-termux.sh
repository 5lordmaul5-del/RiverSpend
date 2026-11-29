#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
ROOT="$(pwd)"
if [[ ! -f "$ROOT/server/river-ai-standalone.mjs" || ! -f "$ROOT/infra/river-ai/schema.sql" ]]; then
  echo "Run this from the RiverSpend repository root."
  exit 1
fi

echo "Installing Termux prerequisites (Node.js, Git, PostgreSQL)..."
pkg update -y
pkg install -y nodejs git postgresql

if [[ ! -d "$PREFIX/var/lib/postgresql" ]]; then
  mkdir -p "$PREFIX/var/lib/postgresql"
  initdb -D "$PREFIX/var/lib/postgresql" >/dev/null
fi

if ! pg_ctl -D "$PREFIX/var/lib/postgresql" status >/dev/null 2>&1; then
  pg_ctl -D "$PREFIX/var/lib/postgresql" -l "$PREFIX/var/log/postgresql.log" start
fi

if ! psql postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='rivercore'" | grep -q 1; then
  DB_PASS="$(openssl rand -hex 24)"
  psql postgres -c "CREATE ROLE rivercore LOGIN PASSWORD '$DB_PASS';" >/dev/null
  psql postgres -c "CREATE DATABASE rivercore OWNER rivercore;" >/dev/null
else
  echo "PostgreSQL role rivercore already exists; preserving database."
fi

mkdir -p "$ROOT/infra/river-ai/android"
CONFIG="$ROOT/infra/river-ai/android/.termux.env"
if [[ ! -f "$CONFIG" ]]; then
  TOKEN="$(openssl rand -hex 32)"
  DB_PASS="$(psql postgres -tAc "SELECT rolpassword FROM pg_authid WHERE rolname='rivercore'" | sed 's/^SCRAM-SHA-256\$.*$/configured/;s/^md5.*$/configured/' | tr -d '[:space:]')"
  cat > "$CONFIG" <<EOF
RIVER_AI_ADMIN_TOKEN=$TOKEN
DATABASE_URL=postgres://rivercore:replace_db_password@127.0.0.1:5432/rivercore
PORT=8787
RIVER_AI_LOCAL_URL=http://127.0.0.1:11434/v1/chat/completions
RIVER_AI_LOCAL_MODEL=qwen2.5:1.5b
EOF
  chmod 600 "$CONFIG"
  echo "Created private config at $CONFIG."
  echo "IMPORTANT: edit DATABASE_URL and insert the database password you created."
else
  echo "Existing config found; leaving it unchanged."
fi

echo
echo "Preparation complete: Node.js and PostgreSQL are installed and PostgreSQL is running."
echo "The Android model runtime is not yet verified; RiverSSAI cannot be declared ready until it is installed and /ready plus acceptance tests pass."
