#!/data/data/com.termux/files/usr/bin/bash
# RiverSSAI Android bootstrap — conservative and resumable.
set -euo pipefail
PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
ROOT="$(pwd)"
CONFIG="$ROOT/infra/river-ai/android/.termux.env"
if [[ ! -f "$ROOT/server/river-ai-standalone.mjs" || ! -f "$ROOT/infra/river-ai/schema.sql" ]]; then
  echo "Errore: esegui dalla cartella principale del repository RiverSpend." >&2; exit 1
fi
if [[ -f "$CONFIG" ]]; then
  echo "Configurazione già presente: non la sovrascrivo. Usa river-android.sh check per verificare." 
  exit 0
fi
pkg update -y
pkg install -y nodejs git postgresql openssl
mkdir -p "$PREFIX/var/lib/postgresql" "$PREFIX/var/log"
if [[ ! -f "$PREFIX/var/lib/postgresql/PG_VERSION" ]]; then initdb -D "$PREFIX/var/lib/postgresql" >/dev/null; fi
if ! pg_ctl -D "$PREFIX/var/lib/postgresql" status >/dev/null 2>&1; then
  pg_ctl -D "$PREFIX/var/lib/postgresql" -l "$PREFIX/var/log/postgresql.log" start
fi
if psql postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='rivercore'" | grep -q 1; then
  echo "Ruolo RiverDB già presente. Fermato per non alterare credenziali esistenti." >&2; exit 1
fi
DB_PASS="$(openssl rand -hex 24)"
TOKEN="$(openssl rand -hex 32)"
psql postgres -c "CREATE ROLE rivercore LOGIN PASSWORD '$DB_PASS';" >/dev/null
psql postgres -c "CREATE DATABASE rivercore OWNER rivercore;" >/dev/null
mkdir -p "$(dirname "$CONFIG")"
cat > "$CONFIG" <<EOF
RIVER_AI_ADMIN_TOKEN=$TOKEN
DATABASE_URL=postgres://rivercore:$DB_PASS@127.0.0.1:5432/rivercore
PORT=8787
RIVER_AI_LOCAL_URL=http://127.0.0.1:11434/v1/chat/completions
RIVER_AI_LOCAL_MODEL=qwen2.5-1.5b
EOF
chmod 600 "$CONFIG"
# Install server-only dependency in an isolated folder, not the marketplace project.
cd "$ROOT/infra/river-ai/android"
npm init -y >/dev/null
npm install --omit=dev pg@8.16.3
echo "Bootstrap database and Node dependency completed."
echo "Model runtime and model file are still required; Nova is not yet running."
