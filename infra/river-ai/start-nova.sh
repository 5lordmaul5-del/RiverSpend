#!/usr/bin/env bash
# RC447: canonical Nova launcher. Refresh ephemeral local identity each start.
# No installs, downloads, cloud services, or external credentials.
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 is required. Install Python 3.11+ and retry."; exit 2
fi
python3 - <<'PY'
import sys
if sys.version_info < (3,11):
    raise SystemExit("RiverSSAI requires Python 3.11+.")
PY
# Refuse unsafe config permissions before sourcing the local shell config.
if [[ -f .riverssai-dev.env ]]; then
  python3 - <<'PY'
import os, stat
p=".riverssai-dev.env"
st=os.stat(p)
if not stat.S_ISREG(st.st_mode):
    raise SystemExit("Local config must be a regular file.")
if hasattr(os, "getuid") and st.st_uid != os.getuid():
    raise SystemExit("Local config must be owned by the current user.")
if os.name == "posix" and st.st_mode & 0o077:
    raise SystemExit("Local config permissions are too broad; chmod 600 .riverssai-dev.env")
PY
  set -a
  source .riverssai-dev.env
  set +a
fi
# Stable defaults can be overridden by environment or the local config.
export RIVERSSAI_MODEL_BACKEND="${RIVERSSAI_MODEL_BACKEND:-}"
export RIVERSSAI_MODEL_URL="${RIVERSSAI_MODEL_URL:-http://127.0.0.1:8081}"
export RIVERSSAI_MODEL="${RIVERSSAI_MODEL:-}"

echo "Refreshing local-only synthetic RiverSSAI identity..."
python3 bootstrap-local-dev.py
set -a
source .riverssai-dev.env
set +a

MODEL_URL="${RIVERSSAI_MODEL_URL:-http://127.0.0.1:11434}"
MODEL="${RIVERSSAI_MODEL:-qwen2.5:3b}"
BACKEND="${RIVERSSAI_MODEL_BACKEND:-}"
if [[ -z "$BACKEND" ]]; then
  if [[ "$MODEL_URL" == *":8080"* || "$MODEL_URL" == *":8081"* || "$MODEL_URL" == *"/v1" ]]; then BACKEND="llama.cpp"; else BACKEND="ollama"; fi
fi
export RIVERSSAI_MODEL_BACKEND="$BACKEND"
export RIVERSSAI_MODEL_URL="$MODEL_URL"
export RIVERSSAI_MODEL="$MODEL"

if [[ "$BACKEND" == "llama.cpp" ]]; then
  echo "Using llama.cpp OpenAI-compatible endpoint: $MODEL_URL"
  if ! python3 - "$MODEL_URL" <<'PY'
import sys,urllib.request
try: urllib.request.urlopen(sys.argv[1].rstrip("/")+"/v1/models",timeout=3).close()
except Exception: raise SystemExit(1)
PY
  then echo "llama.cpp endpoint is not reachable; start llama-server first."; exit 2; fi
elif [[ "$BACKEND" == "ollama" ]]; then
  if ! python3 - "$MODEL_URL" <<'PY'
import sys,urllib.request
try: urllib.request.urlopen(sys.argv[1].rstrip('/')+'/api/tags',timeout=2).close()
except Exception: raise SystemExit(1)
PY
  then
    if ! command -v ollama >/dev/null 2>&1; then
      echo "Ollama endpoint non raggiungibile e binario ollama non installato."
      echo "Installa/avvia Ollama manualmente; nessun download eseguito."
      exit 2
    fi
    echo "Starting Ollama locally..."
    ollama serve >/dev/null 2>&1 &
    READY=0
    for _ in $(seq 1 20); do
      if python3 - "$MODEL_URL" <<'PY'
import sys,urllib.request
try: urllib.request.urlopen(sys.argv[1].rstrip('/')+'/api/tags',timeout=1).close();sys.exit(0)
except Exception:sys.exit(1)
PY
      then READY=1; break; fi
      sleep 1
    done
    if [[ "$READY" != "1" ]]; then
      echo "Ollama non si è avviato entro 20 secondi su $MODEL_URL."
      echo "Avvia il server e riprova; nessuna installazione o download eseguito."
      exit 2
    fi
  fi
else
  echo "Unsupported model backend: $BACKEND (supported: ollama, llama.cpp)."
  exit 2
fi

# Verify that the selected model is available before starting the service.
if [[ "$BACKEND" == "llama.cpp" ]]; then
  if ! python3 - "$MODEL_URL" "$MODEL" <<'PY'
import json,sys,urllib.request
try:
 d=json.loads(urllib.request.urlopen(sys.argv[1].rstrip('/')+'/v1/models',timeout=3).read())
 names=[x.get('id','') for x in d.get('data',[]) if isinstance(x,dict)]
 sys.exit(0 if not sys.argv[2] or any(n==sys.argv[2] or n.startswith(sys.argv[2]+":") for n in names) else 1)
except Exception:sys.exit(1)
PY
  then
    echo "Configured llama.cpp model endpoint/model not found: $MODEL"
    echo "Start llama-server and verify its /v1/models endpoint, then retry."
    exit 2
  fi
else
  if ! python3 - "$MODEL_URL" "$MODEL" <<'PY'
import json,sys,urllib.request
try:
 d=json.loads(urllib.request.urlopen(sys.argv[1].rstrip('/')+'/api/tags',timeout=3).read())
 names=[x.get('name','') for x in d.get('models',[]) if isinstance(x,dict)]
 sys.exit(0 if any(n==sys.argv[2] or n.startswith(sys.argv[2]+':') for n in names) else 1)
except Exception:sys.exit(1)
PY
  then
    echo "Model '$MODEL' is not present in Ollama."
    echo "Choose/install a model manually, then retry. No model download was started."
    exit 2
  fi
fi

echo "Running Nova Doctor checks..."
python3 nova-doctor.py
echo "Starting RiverSSAI runtime (loopback only)..."
exec ./start-local.sh
