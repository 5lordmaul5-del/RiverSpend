#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$BASE/../../.." && pwd)"
CONFIG="$BASE/.termux.env"
MODEL_FILE="${RIVER_AI_GGUF:-$HOME/models/river-qwen.gguf}"
if [[ ! -f "$ROOT/server/river-ai-standalone.mjs" || ! -f "$CONFIG" ]]; then echo "Bootstrap prima RiverSSAI." >&2; exit 1; fi
if ! command -v llama-server >/dev/null 2>&1; then
  echo "llama-server non trovato. In Termux prova: pkg install llama-cpp" >&2; exit 1
fi
if [[ ! -f "$MODEL_FILE" ]]; then
  echo "Modello GGUF non presente: $MODEL_FILE"
  echo "Scaricare un modello significa consumare spazio e traffico; non lo scarico automaticamente."
  echo "Quando scegliamo il modello, impostare RIVER_AI_GGUF sul suo percorso."
  exit 1
fi
PID="$BASE/model.pid"
LOG="$BASE/model.log"
if [[ -f "$PID" ]] && kill -0 "$(cat "$PID")" 2>/dev/null; then echo "llama-server già avviato."; exit 0; fi
nohup llama-server -m "$MODEL_FILE" --alias qwen2.5-1.5b --host 127.0.0.1 --port 11434 -c 2048 -t 2 >>"$LOG" 2>&1 &
echo $! > "$PID"
echo "llama-server avviato. Controllo endpoint in corso..."
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:11434/v1/models >/dev/null; then echo "Endpoint modello disponibile."; exit 0; fi
  sleep 1
done
echo "Endpoint non pronto entro 30 secondi. Log: $LOG" >&2
exit 1
