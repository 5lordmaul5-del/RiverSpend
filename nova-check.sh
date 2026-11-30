#!/usr/bin/env bash
# RC462: one-command, read-only Nova readiness check from repository root.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AI="$ROOT/infra/river-ai"
if [[ -f "$AI/.riverssai-dev.env" ]]; then
  set -a
  source "$AI/.riverssai-dev.env"
  set +a
fi
export RIVERSSAI_URL="${RIVERSSAI_URL:-${RIVERSSAI_LOCAL_URL:-http://127.0.0.1:8765}}"\nexport RIVERSSAI_LOCAL_URL="${RIVERSSAI_LOCAL_URL:-$RIVERSSAI_URL}"\necho "=== Nova local check ==="
bash "$AI/termux-preflight.sh"
echo
echo "=== Nova Doctor ==="
python3 "$AI/nova-doctor.py"
echo
echo "=== RiverSSAI readiness ==="
python3 "$AI/rc419_readiness.py"
