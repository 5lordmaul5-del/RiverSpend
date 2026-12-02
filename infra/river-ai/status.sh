#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
cd "$ROOT_DIR"
COMPOSE=(docker compose --env-file "$SCRIPT_DIR/.env" -f "$SCRIPT_DIR/docker-compose.yml")
if [[ ! -f "$SCRIPT_DIR/.env" ]]; then
  echo "RiverSSAI non inizializzato: manca infra/river-ai/.env"
  exit 1
fi
"${COMPOSE[@]}" ps
echo
if curl -fsS http://127.0.0.1:8787/health; then echo; else echo "API non raggiungibile"; fi
if curl -fsS http://127.0.0.1:8787/ready; then echo; else echo "Modello o database non ancora pronti"; fi
