#!/usr/bin/env bash
set -Eeuo pipefail
COMPOSE=infra/river-ai/docker-compose.yml
export RIVERDB_PASSWORD='validation-only-placeholder'
export RIVER_AI_ADMIN_TOKEN='validation-only-placeholder'
export RIVERCLOUD_ROOT_USER='validation-only-user'
export RIVERCLOUD_ROOT_PASSWORD='validation-only-password'
echo "Validate Compose file structure and exposure controls (static)"
test -f "$COMPOSE"
for service in riverdb ollama ollama-model-init rivercommander-volume-init river-ai-worker river-ai rivercommander-worker rivergit rivercloud; do
  grep -E "^  ${service}:" "$COMPOSE" >/dev/null || { echo "Missing service: ${service}"; exit 1; }
done
grep -F '127.0.0.1:8787:8787' "$COMPOSE" >/dev/null
grep -F '127.0.0.1:3001:3000' "$COMPOSE" >/dev/null
grep -F '127.0.0.1:9000:9000' "$COMPOSE" >/dev/null
grep -F '127.0.0.1:9001:9001' "$COMPOSE" >/dev/null
grep -F '../rivercloud/init-db:/docker-entrypoint-initdb.d:ro' "$COMPOSE" >/dev/null
grep -F 'river-private' "$COMPOSE" >/dev/null
grep -F 'ollama-egress' "$COMPOSE" >/dev/null
grep -F 'POSTGRES_PASSWORD: ${RIVERDB_PASSWORD' "$COMPOSE" >/dev/null
grep -F 'RIVER_AI_ADMIN_TOKEN: ${RIVER_AI_ADMIN_TOKEN' "$COMPOSE" >/dev/null
grep -F 'RIVER_AI_RESCUE_ORDER: ${RIVER_AI_RESCUE_ORDER' "$COMPOSE" >/dev/null
grep -F 'provider-egress' "$COMPOSE" >/dev/null
grep -F 'RIVER_AI_ANTHROPIC_API_KEY' "$COMPOSE" >/dev/null
grep -F 'RIVER_AI_GROQ_API_KEY' "$COMPOSE" >/dev/null
grep -F 'RIVER_SSAI_BASE_URL: http://river-ai:8787' "$COMPOSE" >/dev/null
grep -F 'RIVER_WORKER_ADAPTER: /app/lib/riverFactory/adapters/riverSsaiHttpAdapter.mjs' "$COMPOSE" >/dev/null
grep -F 'rivercommander_data:/var/lib/rivercommander' "$COMPOSE" >/dev/null
grep -F 'command: ["pull", "${RIVER_AI_LOCAL_MODEL:-qwen2.5:7b}"]' "$COMPOSE" >/dev/null
grep -F 'OLLAMA_HOST: http://127.0.0.1:11434' "$COMPOSE" >/dev/null
grep -F 'network_mode: "service:ollama"' "$COMPOSE" >/dev/null
grep -F 'chown -R 1000:1000 /var/lib/rivercommander' "$COMPOSE" >/dev/null
grep -F "8787/ready" "$COMPOSE" >/dev/null
grep -F 'condition: service_completed_successfully' "$COMPOSE" >/dev/null
test -x infra/river-ai/start.sh
test -x infra/river-ai/status.sh
test -f infra/river-ai/.env.example
grep -F 'infra/river-ai/.env' .gitignore >/dev/null
if grep -E '0\.0\.0\.0:|:::8787' "$COMPOSE"; then
  echo "Unexpected non-loopback published port found"; exit 1
fi
grep -F 'RIVERCLOUD_ROOT_PASSWORD' "$COMPOSE" >/dev/null
grep -F 'FORGEJO__database__HOST: riverdb:5432' "$COMPOSE" >/dev/null
echo "Static Compose checks passed."
