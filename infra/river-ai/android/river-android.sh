#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$BASE/../../.." && pwd)"
CONFIG="$BASE/.termux.env"
ACTION="${1:-status}"
if [[ ! -f "$ROOT/server/river-ai-standalone.mjs" || ! -f "$CONFIG" ]]; then echo "Repo/config non trovati: bootstrap prima." >&2; exit 1; fi
# This file is created by our bootstrap with restricted permissions; it is not user input.
set -a
source "$CONFIG"
set +a
mkdir -p "$BASE"
API_PID="$BASE/api.pid"
MODEL_PID="$BASE/model.pid"
RUNNER_PID="$BASE/runner.pid"
LOG="$BASE/river-android.log"
case "$ACTION" in
  status)
    echo "RiverDB:"
    pg_ctl -D "${PREFIX:-/data/data/com.termux/files/usr}/var/lib/postgresql" status || true
    echo "Queue runner:"
    if [[ -f "$RUNNER_PID" ]] && kill -0 "$(cat "$RUNNER_PID")" 2>/dev/null; then echo "process running (pid $(cat "$RUNNER_PID"))"; else echo "stopped"; fi
    echo "API:"
    if [[ -f "$API_PID" ]] && kill -0 "$(cat "$API_PID")" 2>/dev/null; then echo "process running (pid $(cat "$API_PID"))"; else echo "stopped"; fi
    echo "Inference:"
    if [[ -f "$MODEL_PID" ]] && kill -0 "$(cat "$MODEL_PID")" 2>/dev/null; then echo "process running (pid $(cat "$MODEL_PID"))"; else echo "stopped / not configured"; fi
    curl -fsS http://127.0.0.1:8787/health || true; echo
    ;;
  stop)
    for file in "$API_PID" "$MODEL_PID" "$RUNNER_PID"; do if [[ -f "$file" ]]; then pid="$(cat "$file")"; kill "$pid" 2>/dev/null || true; rm -f "$file"; fi; done
    echo "Richiesta arresto processi RiverSSAI completata."
    ;;
  start)
    MODEL_FILE="${RIVER_AI_GGUF:-$HOME/models/river-qwen.gguf}"
    if command -v llama-server >/dev/null 2>&1 && [[ -f "$MODEL_FILE" ]]; then
      bash "$BASE/start-model.sh"
    else
      echo "Modello non avviato automaticamente: runtime o GGUF non disponibili. API può partire ma /ready sarà non-ready."
    fi
    PGDATA="${PREFIX:-/data/data/com.termux/files/usr}/var/lib/postgresql"
    if ! pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then
      pg_ctl -D "$PGDATA" -l "${PREFIX:-/data/data/com.termux/files/usr}/var/log/postgresql.log" start
    fi
    if [[ -f "$API_PID" ]] && kill -0 "$(cat "$API_PID")" 2>/dev/null; then echo "API già avviata."; else
      cd "$ROOT"; nohup node server/river-ai-standalone.mjs >>"$LOG" 2>&1 & echo $! > "$API_PID"
      sleep 2
      if ! kill -0 "$(cat "$API_PID")" 2>/dev/null; then rm -f "$API_PID"; echo "API non avviata. Consultare log." >&2; exit 1; fi
    fi
    if [[ -f "$RUNNER_PID" ]] && kill -0 "$(cat "$RUNNER_PID")" 2>/dev/null; then echo "Queue runner già avviato."; else
      cd "$ROOT"; nohup node infra/river-ai/queue-runner.mjs >>"$LOG" 2>&1 & echo $! > "$RUNNER_PID"
      sleep 1
      if ! kill -0 "$(cat "$RUNNER_PID")" 2>/dev/null; then rm -f "$RUNNER_PID"; echo "Runner non avviato; API è attiva, consultare log." >&2; fi
    fi
    echo "API e runner avviati (verifica con: bash infra/river-ai/android/river-android.sh status)."
    echo "Il modello deve essere già disponibile sull'endpoint configurato. Questa modalità non avvia né scarica automaticamente un modello."
    ;;
  model)
    bash "$BASE/start-model.sh"
    ;;
  device)
    echo "Android/Termux capacity diagnostic (no modifications):"
    echo "Storage:"
    df -h "$HOME" || true
    echo "RAM:"
    if command -v free >/dev/null 2>&1; then free -h; elif [[ -r /proc/meminfo ]]; then head -n 5 /proc/meminfo; fi
    echo "llama-server:"
    command -v llama-server || echo "not installed"
    echo "Model file:"
    [[ -f "${RIVER_AI_GGUF:-$HOME/models/river-qwen.gguf}" ]] && ls -lh "${RIVER_AI_GGUF:-$HOME/models/river-qwen.gguf}" || echo "not configured"
    ;;
  check)
    node --version; npm --version; psql --version
    [[ -d "$ROOT/node_modules/pg" ]] && echo "pg dependency: installed" || echo "pg dependency: MISSING"
    curl -fsS http://127.0.0.1:8787/health || true; echo
    ;;
  *) echo "Uso: bash infra/river-ai/android/river-android.sh {start|stop|status|check}" >&2; exit 2 ;;
esac
