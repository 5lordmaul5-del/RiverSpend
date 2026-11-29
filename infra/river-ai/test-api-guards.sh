#!/usr/bin/env bash
# Endpoint guard tests: authentication, bounded memory listing, and rejection.
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
command -v curl >/dev/null || { echo "curl missing" >&2; exit 1; }
command -v jq >/dev/null || { echo "jq missing" >&2; exit 1; }
[[ -f .env ]] || { echo ".env missing" >&2; exit 1; }
# Parse the small dotenv subset without executing shell code (test scripts must not source .env).
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line#"${line%%[![:space:]]*}"}"
  [[ -z "$line" || "$line" == \\#* ]] && continue
  [[ "$line" == *=* ]] || { echo "invalid .env line" >&2; exit 1; }
  key="${line%%=*}"; value="${line#*=}"
  case "$key" in RIVERDB_PASSWORD|RIVER_AI_ADMIN_TOKEN|RIVER_AI_BASE_URL|RIVER_AI_LOCAL_MODEL|RIVER_AI_MAX_REQUESTS_PER_MINUTE|RIVER_AI_MAX_PARALLEL|RIVER_AI_MAX_ACTIVE_CHAT_REQUESTS|RIVER_AI_MODEL_TIMEOUT_MS) ;; *) echo "unknown .env key: $key" >&2; exit 1;; esac
  if [[ "$value" == '"'* || "$value" == *'"' ]]; then [[ "$value" == '"'*'"' ]] || { echo "invalid quotes" >&2; exit 1; }; value="${value:1:-1}";
  elif [[ "$value" == "'"* || "$value" == *"'" ]]; then [[ "$value" == "'"*"'" ]] || { echo "invalid quotes" >&2; exit 1; }; value="${value:1:-1}"; fi
  export "$key=$value"
done < .env
[[ ${#RIVER_AI_ADMIN_TOKEN} -ge 32 ]] || { echo "admin token invalid" >&2; exit 1; }
BASE="${RIVER_AI_BASE_URL:-http://127.0.0.1:8787}"
echo "Checking auth rejection..."
STATUS="$(curl --connect-time 3 --max-time 10 -sS -o /dev/null -w '%{http_code}' "$BASE/v1/memories?limit=5")"
[[ "$STATUS" == "401" ]] || { echo "expected 401 unauthenticated, got $STATUS" >&2; exit 1; }
echo "Checking wrong-method rejection..."
STATUS="$(curl --connect-time 3 --max-time 10 -sS -o /dev/null -w '%{http_code}' "$BASE/v1/agents" -H "Authorization: Bearer $RIVER_AI_ADMIN_TOKEN" -X POST)"
[[ "$STATUS" == "405" ]] || { echo "expected 405 wrong-method, got $STATUS" >&2; exit 1; }
echo "Checking bounded authenticated memory endpoint..."
curl --fail --silent --show-error --max-time 10 "$BASE/v1/memories?limit=500" -H "Authorization: Bearer $RIVER_AI_ADMIN_TOKEN" | jq -e '.count <= 50 and (.memories | length <= 50)' >/dev/null
echo "PASS: unauthenticated request rejected; listing capped at 50."
