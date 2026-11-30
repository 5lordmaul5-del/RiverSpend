#!/usr/bin/env bash
# RiverSSAI local launcher: refresh ephemeral local identity on every start.
# No cloud, credentials, external effects, or automatic model downloads.
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 non trovato. Installa Python 3.11+." >&2
  exit 10
fi
python3 - <<'PY'
import sys
if sys.version_info < (3,11):
    raise SystemExit("RiverSSAI richiede Python 3.11+.")
PY

# Rotate short-lived synthetic dev identities each launch.
python3 bootstrap-local-dev.py
set -a
source .riverssai-dev.env
set +a

URL="${RIVERSSAI_MODEL_URL:-http://127.0.0.1:11434}"
BACKEND="${RIVERSSAI_MODEL_BACKEND:-ollama}"
MODEL="${RIVERSSAI_MODEL:-qwen2.5:3b}"

if ! command -v curl >/dev/null 2>&1; then
  echo "curl non trovato; necessario per il preflight del modello locale." >&2
  exit 11
fi
if [[ "$BACKEND" == "ollama" ]]; then
  if ! curl --silent --fail --max-time 3 "$URL/api/tags" >/dev/null; then
    echo "Ollama non raggiungibile su $URL. Avvia Ollama e riprova." >&2
    exit 2
  fi
  if ! curl --silent --fail --max-time 5 "$URL/api/tags" | python3 -c 'import json,sys; model=sys.argv[1]; d=json.load(sys.stdin); names=[x.get("name","") for x in d.get("models",[])]; sys.exit(0 if any(n==model or n.startswith(model+":") for n in names) else 1)' "$MODEL"; then
    echo "Modello $MODEL non presente in Ollama. Nessun download automatico." >&2
    exit 3
  fi
elif [[ "$BACKEND" == "llama.cpp" ]]; then
  if ! curl --silent --fail --max-time 3 "$URL/v1/models" >/dev/null; then
    echo "llama.cpp server non raggiungibile su $URL (atteso endpoint /v1/models)." >&2
    exit 4
  fi
else
  echo "Backend non supportato: $BACKEND (ollama oppure llama.cpp)." >&2
  exit 5
fi

echo "Preflight completato. Avvio RiverSSAI in locale; CTRL+C per fermare."
exec ./start-local.sh
