#!/usr/bin/env bash
# RC445/RC closure convenience launcher: local-only, no cloud, no auto model downloads.
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
if [[ ! -f .riverssai-dev.env ]]; then
  python3 bootstrap-local-dev.py
fi
set -a
source .riverssai-dev.env
set +a
URL="${RIVERSSAI_MODEL_URL:-http://127.0.0.1:11434}"
BACKEND="${RIVERSSAI_MODEL_BACKEND:-ollama}"
MODEL="${RIVERSSAI_MODEL:-qwen2.5:3b}"
if [[ "$BACKEND" == "ollama" ]]; then
  if ! curl --silent --fail --max-time 3 "$URL/api/tags" >/dev/null; then
    echo "Ollama non raggiungibile su $URL. Avvia Ollama, poi rilancia questo script." >&2
    exit 2
  fi
  if ! curl --silent --fail --max-time 5 "$URL/api/tags" | python3 -c 'import json,sys; d=json.load(sys.stdin); print("\n".join(x.get("name","") for x in d.get("models",[])))' | grep -Fxq "$MODEL"; then
    echo "Modello $MODEL non presente. Nessun download automatico eseguito." >&2
    echo "Installa/carica il modello localmente in Ollama e rilancia." >&2
    exit 3
  fi
fi
echo "Avvio RiverSSAI locale. CTRL+C per fermare."
exec ./start-local.sh
