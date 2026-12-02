#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
cd "$ROOT_DIR"
COMPOSE=(docker compose --env-file "$SCRIPT_DIR/.env" -f "$SCRIPT_DIR/docker-compose.yml")
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker non trovato. Installa Docker Engine + Compose plugin e riprova." >&2
  exit 1
fi
docker compose version >/dev/null
if [[ ! -f "$SCRIPT_DIR/.env" ]]; then
  command -v openssl >/dev/null 2>&1 || { echo "Serve openssl per generare credenziali locali sicure." >&2; exit 1; }
  umask 077
  cat > "$SCRIPT_DIR/.env" <<EOF
RIVERDB_PASSWORD=$(openssl rand -hex 32)
RIVER_AI_ADMIN_TOKEN=$(openssl rand -hex 48)
RIVER_AI_LOCAL_MODEL=qwen2.5:7b
RIVER_AI_WORKER_CONCURRENCY=1
RIVER_AI_WORKER_POLL_MS=2500
RIVER_AI_WORKER_LEASE_SECONDS=180
RIVER_AI_WORKER_MAX_TOKENS=1200
RIVER_AI_MAX_REQUESTS_PER_MINUTE=20
RIVER_AI_MAX_PARALLEL=1
RIVER_WORKER_IDLE_MS=1000
RIVER_WORKER_LOCK_TIMEOUT_MS=300000
RIVERGIT_ROOT_URL=http://localhost:3001/
RIVERCLOUD_ROOT_USER=rivercloudadmin
RIVERCLOUD_ROOT_PASSWORD=$(openssl rand -hex 32)
EOF
  chmod 600 "$SCRIPT_DIR/.env"
  echo "Creato .env con credenziali casuali; non condividerlo e non inserirlo in Git."
fi
echo "Avvio RiverDB, RiverSSAI, RiverCommander, RiverGit e RiverCloud..."
"${COMPOSE[@]}" config --quiet
"${COMPOSE[@]}" up -d --build
echo
"${COMPOSE[@]}" ps
echo
echo "Controllo readiness API (modello locale incluso)..."
for attempt in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8787/ready; then
    echo
    echo "Stack locale pronto: RiverSSAI su localhost:8787, RiverGit su localhost:3001, RiverCloud su localhost:9000/9001."
    exit 0
  fi
  sleep 5
done
echo "Avvio completato ma API non ancora pronta. Diagnostica:"
"${COMPOSE[@]}" ps
"${COMPOSE[@]}" logs --tail=80 riverdb ollama ollama-model-init river-ai river-ai-worker rivercommander-worker
exit 1
