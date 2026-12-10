#!/usr/bin/env bash
set -Eeuo pipefail
ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
COMPOSE=(docker compose --env-file infra/river-ai/.env -f infra/river-ai/docker-compose.yml)
TASK_ID="compose-smoke-$(date +%s)-$RANDOM"
JOB_ID=""
cleanup() {
  "${COMPOSE[@]}" down --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

cat > infra/river-ai/.env <<'EOF'
RIVERDB_PASSWORD=ci-compose-db-password-1234567890
RIVER_AI_ADMIN_TOKEN=ci-compose-admin-token-at-least-32-characters
RIVER_AI_LOCAL_MODEL=qwen2.5:0.5b
RIVER_AI_WORKER_CONCURRENCY=1
RIVER_AI_WORKER_POLL_MS=500
RIVER_AI_WORKER_LEASE_SECONDS=180
RIVER_AI_WORKER_MAX_TOKENS=256
RIVER_AI_MAX_REQUESTS_PER_MINUTE=100
RIVER_AI_MAX_PARALLEL=1
RIVERGIT_ROOT_URL=http://localhost:3001/
RIVERCLOUD_ROOT_USER=rivercloud-ci-user
RIVERCLOUD_ROOT_PASSWORD=ci-only-minio-password-1234567890
RIVER_WORKER_IDLE_MS=100
RIVER_WORKER_LOCK_TIMEOUT_MS=300000
EOF
chmod 600 infra/river-ai/.env

"${COMPOSE[@]}" config --quiet

dump_startup_diagnostics() {
  echo "===== Compose services (including stopped containers) ====="
  "${COMPOSE[@]}" ps --all || true
  for service in riverdb ollama ollama-model-init river-ai river-ai-worker rivercommander-worker; do
    echo "===== Logs: $service ====="
    "${COMPOSE[@]}" logs --no-color --tail=200 "$service" || true
  done
  for container_id in $("${COMPOSE[@]}" ps -aq river-ai 2>/dev/null); do
    echo "===== Docker state: $container_id ====="
    docker inspect --format '{{json .State}}' "$container_id" || true
    docker inspect --format '{{json .State.Health}}' "$container_id" || true
  done
}

if ! "${COMPOSE[@]}" up -d --build; then
  echo "Compose startup failed; collecting diagnostics before cleanup."
  dump_startup_diagnostics
  exit 1
fi
echo "Waiting for API and actual Ollama model readiness..."
ready=0
for attempt in $(seq 1 120); do
  if "${COMPOSE[@]}" exec -T river-ai node -e "fetch('http://127.0.0.1:8787/ready').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" >/dev/null 2>&1; then ready=1; break; fi
  sleep 5
done
if [[ "$ready" != "1" ]]; then
  echo "API readiness timed out; collecting startup diagnostics."
  dump_startup_diagnostics
  exit 1
fi

echo "Enqueueing task through the persistent Commander ledger..."
"${COMPOSE[@]}" run --rm --no-deps --entrypoint node rivercommander-worker scripts/rivercommander-enqueue.mjs "{\"id\":\"$TASK_ID\",\"title\":\"Compose runtime smoke test\",\"description\":\"Verify the persistent container stack\",\"task\":\"Reply in Italian with a concise runtime verification report.\",\"agentKey\":\"nova\",\"priority\":1}"

echo "Waiting for real local inference and Commander ledger completion..."
EVENT_JSON=""
for attempt in $(seq 1 180); do
  if EVENT_JSON=$("${COMPOSE[@]}" exec -T -e RIVER_SMOKE_TASK_ID="$TASK_ID" rivercommander-worker node --input-type=module -e 'import { createPersistentLedger } from "./lib/riverFactory/persistentLedger.mjs"; const ledger = await createPersistentLedger(process.env.RIVER_WORKER_LEDGER); await ledger.refresh(); const event = ledger.get(process.env.RIVER_SMOKE_TASK_ID).find(item => item.type === "worker_done" && item.status === "completed"); if (!event) process.exit(2); process.stdout.write(JSON.stringify(event));' 2>/dev/null); then break; fi
  EVENT_JSON=""
  sleep 2
done
if [[ -z "$EVENT_JSON" ]]; then
  "${COMPOSE[@]}" logs --tail=100 river-ai river-ai-worker rivercommander-worker
  exit 1
fi
JOB_ID=$(printf '%s' "$EVENT_JSON" | node -e 'let input=""; process.stdin.on("data", chunk => input += chunk).on("end", () => process.stdout.write(JSON.parse(input).result.jobId));')
if [[ ! "$JOB_ID" =~ ^[0-9a-f-]{36}$ ]]; then echo "Invalid RiverSSAI job ID"; exit 1; fi

DB_STATUS=$("${COMPOSE[@]}" exec -T riverdb psql -U rivercore -d rivercore -Atc "SELECT status FROM river_ai_jobs WHERE id='$JOB_ID'")
[[ "$DB_STATUS" == "succeeded" ]] || { echo "Unexpected DB job status: $DB_STATUS"; exit 1; }

echo "Restarting Commander worker to verify durable ledger survives container restart..."
"${COMPOSE[@]}" restart rivercommander-worker >/dev/null
PERSISTED=""
for attempt in $(seq 1 30); do
  if PERSISTED=$("${COMPOSE[@]}" exec -T -e RIVER_SMOKE_TASK_ID="$TASK_ID" rivercommander-worker node --input-type=module -e 'import { createPersistentLedger } from "./lib/riverFactory/persistentLedger.mjs"; const ledger = await createPersistentLedger(process.env.RIVER_WORKER_LEDGER); await ledger.refresh(); const event = ledger.get(process.env.RIVER_SMOKE_TASK_ID).find(item => item.type === "worker_done" && item.status === "completed"); if (!event) process.exit(2); process.stdout.write(event.id);' 2>/dev/null); then break; fi
  PERSISTED=""
  sleep 2
done
[[ "$PERSISTED" == "$TASK_ID" ]] || { echo "Commander ledger did not persist across worker restart"; exit 1; }

echo "Preparing encrypted backup and recovery key..."
sudo apt-get update -qq
sudo apt-get install -y age
export RIVER_BACKUP_KEY_DIR="$ROOT_DIR/infra/river-ai/backup-keys"
export RIVER_BACKUP_DIR="$ROOT_DIR/infra/river-ai/backups"
bash infra/river-ai/backup-keygen.sh
bash infra/river-ai/backup.sh
BACKUP_FILE="$(find "$RIVER_BACKUP_DIR" -maxdepth 1 -type f -name 'river-backup-*.tar.gz.age' -print | sort | tail -n 1)"
[[ -n "$BACKUP_FILE" && -s "$BACKUP_FILE" ]] || { echo "Encrypted backup artifact missing"; exit 1; }

echo "Corrupting test state, then restoring the encrypted snapshot..."
"${COMPOSE[@]}" exec -T riverdb psql -U rivercore -d rivercore -v ON_ERROR_STOP=1 -c "UPDATE river_ai_jobs SET payload = payload || jsonb_build_object('restoreSentinel', true) WHERE id='$JOB_ID'" >/dev/null
"${COMPOSE[@]}" run --rm --no-deps --entrypoint sh rivercommander-worker -c "printf '%s\\n' 'restore-sentinel' >> /var/lib/rivercommander/ledger.jsonl"
RIVER_BACKUP_CONFIRM=RESTORE bash infra/river-ai/restore.sh "$BACKUP_FILE"
RESTORED_STATUS=$("${COMPOSE[@]}" exec -T riverdb psql -U rivercore -d rivercore -Atc "SELECT status FROM river_ai_jobs WHERE id='$JOB_ID'")
[[ "$RESTORED_STATUS" == "succeeded" ]] || { echo "Post-restore database mismatch: $RESTORED_STATUS"; exit 1; }
RESTORED_SENTINEL=$("${COMPOSE[@]}" exec -T riverdb psql -U rivercore -d rivercore -Atc "SELECT (payload ? 'restoreSentinel')::text FROM river_ai_jobs WHERE id='$JOB_ID'")
[[ "$RESTORED_SENTINEL" == "false" ]] || { echo "Database mutation survived restore"; exit 1; }
RESTORED_LEDGER=$("${COMPOSE[@]}" exec -T rivercommander-worker sh -c 'cat /var/lib/rivercommander/ledger.jsonl')
printf '%s' "$RESTORED_LEDGER" | grep -F "$TASK_ID" >/dev/null
if printf '%s' "$RESTORED_LEDGER" | grep -F 'restore-sentinel' >/dev/null; then echo "Unbacked sentinel survived restore"; exit 1; fi

echo "Compose runtime smoke passed: real Ollama inference, RiverDB, Commander ledger, restart persistence, encrypted backup and verified restore."
echo "$EVENT_JSON"
