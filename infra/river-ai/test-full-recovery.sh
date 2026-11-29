#!/usr/bin/env bash
# Milestone 7: full compose restart, readiness and durable-memory recovery.
# Preserves volumes; never runs down -v or deletes data.
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
for bin in docker curl jq; do command -v "$bin" >/dev/null || { echo "Missing prerequisite: $bin" >&2; exit 1; }; done
docker compose version >/dev/null
[[ -f .env ]] || { echo ".env missing" >&2; exit 1; }
# Parse approved dotenv values without executing the file as shell code.
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line#"${line%%[![:space:]]*}"}"
  [[ -z "$line" || "$line" == \\#* ]] && continue
  [[ "$line" == *=* ]] || { echo "invalid .env line" >&2; exit 1; }
  key="${line%%=*}"; value="${line#*=}"
  case "$key" in RIVERDB_PASSWORD|RIVER_AI_ADMIN_TOKEN|RIVER_AI_LOCAL_MODEL|RIVER_AI_MAX_REQUESTS_PER_MINUTE|RIVER_AI_MAX_PARALLEL|RIVER_AI_MAX_ACTIVE_CHAT_REQUESTS|RIVER_AI_MODEL_TIMEOUT_MS|RIVER_AI_BASE_URL) ;; *) echo "unknown .env key: $key" >&2; exit 1;; esac
  if [[ "$value" == '"'* || "$value" == *'"' ]]; then [[ "$value" == '"'*'"' ]] || { echo "invalid quotes" >&2; exit 1; }; value="${value:1:-1}";
  elif [[ "$value" == "'"* || "$value" == *"'" ]]; then [[ "$value" == "'"*"'" ]] || { echo "invalid quotes" >&2; exit 1; }; value="${value:1:-1}"; fi
  export "$key=$value"
done < .env
[[ ${#RIVER_AI_ADMIN_TOKEN} -ge 32 ]] || { echo "Admin token invalid" >&2; exit 1; }
BASE="${RIVER_AI_BASE_URL:-http://127.0.0.1:8787}"
AUTH=(-H "Authorization: Bearer $RIVER_AI_ADMIN_TOKEN" -H "Content-Type: application/json")
TITLE="full-stack-recovery-$(date +%s)"
CONTENT="RiverSSAI recovery marker $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "1/5 Write durable marker..."
curl --fail --silent --show-error --connect-time 3 --max-time 10 -X POST "$BASE/v1/memories" "${AUTH[@]}" -d "$(jq -n --arg title "$TITLE" --arg content "$CONTENT" '{title:$title,content:$content,category:"recovery-test"}')" | jq .
echo "2/5 Restart all services (volumes retained)..."
docker compose restart
echo "3/5 Wait for health and model readiness..."
READY=0
for i in $(seq 1 90); do
  if curl --fail --silent --connect-time 3 --max-time 5 "$BASE/ready" >/dev/null 2>&1; then READY=1; break; fi
  sleep 2
done
[[ $READY -eq 1 ]] || { docker compose ps; docker compose logs --tail=100; echo "Readiness timeout" >&2; exit 1; }
curl --fail --silent --show-error --connect-time 3 --max-time 10 "$BASE/health" | jq .
curl --fail --silent --show-error --connect-time 3 --max-time 10 "$BASE/ready" | jq .
echo "4/5 Retrieve persisted marker through authenticated memory endpoint..."
MEMORIES="$(curl --fail --silent --show-error --connect-time 3 --max-time 10 "$BASE/v1/memories?limit=50" "${AUTH[@]}")"
echo "$MEMORIES" | jq .
echo "$MEMORIES" | jq -e --arg title "$TITLE" --arg content "$CONTENT" '.memories | any(.title == $title and .content == $content)' >/dev/null
echo "5/5 PASS: full-stack restart, readiness and durable memory recovery verified."
