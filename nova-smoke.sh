#!/usr/bin/env bash
# RC465: run live inference and persistence smoke test from repository root.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AI="$ROOT/infra/river-ai"
ENV_FILE="$AI/.riverssai-dev.env"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "Local config missing. Start Nova once with: bash start-nova.sh"
  exit 2
fi
set -a
source "$ENV_FILE"
set +a
export RIVERSSAI_URL="${RIVERSSAI_URL:-${RIVERSSAI_LOCAL_URL:-http://127.0.0.1:8765}}"
exec python3 "$AI/rc421_live_smoke.py"
