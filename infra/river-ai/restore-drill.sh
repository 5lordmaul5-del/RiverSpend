#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
ENV_FILE="infra/river-ai/.env"
BACKUP="${1:-}"
if [[ -z "$BACKUP" || ! -f "$BACKUP" ]]; then echo "Usage: $0 backup-file.dump.enc" >&2; exit 2; fi
if [[ ! -f "$ENV_FILE" ]]; then echo "Runtime .env missing." >&2; exit 1; fi
if [[ -z "${RIVER_AI_BACKUP_PASSPHRASE:-}" ]]; then echo "Set RIVER_AI_BACKUP_PASSPHRASE." >&2; exit 1; fi
command -v openssl >/dev/null || exit 1
command -v docker >/dev/null || exit 1
command -v sha256sum >/dev/null || exit 1
command -v python3 >/dev/null || { echo "python3 required for backup HMAC." >&2; exit 1; }
if [[ ! -f "$BACKUP.sha256" || ! -f "$BACKUP.hmac" ]]; then echo "Integrity sidecars missing; refusing restore." >&2; exit 1; fi
# Fail closed: manual restore drills require explicit disposable confirmation,
# no Docker endpoint/context override, and the default local Unix-socket context.
if [[ "${RIVER_AI_RESTORE_DRILL_CONFIRM_DISPOSABLE:-}" != "YES" ]]; then
  echo "Refusing restore drill: explicitly confirm a disposable local Compose environment." >&2
  exit 1
fi
if [[ -n "${DOCKER_HOST:-}" || -n "${DOCKER_CONTEXT:-}" ]]; then
  echo "Refusing restore drill: Docker endpoint/context overrides are not permitted." >&2
  exit 1
fi
CONTEXT_NAME="$(docker context show 2>/dev/null)" || { echo "Cannot inspect Docker context." >&2; exit 1; }
if [[ "$CONTEXT_NAME" != "default" ]]; then
  echo "Refusing restore drill: Docker context must be default (local)." >&2
  exit 1
fi
CONTEXT_ENDPOINT="$(docker context inspect default | python3 -c 'import json,sys; data=json.load(sys.stdin); print(data[0]["Endpoints"]["docker"]["Host"])')" || { echo "Cannot inspect default Docker endpoint." >&2; exit 1; }
if [[ "$CONTEXT_ENDPOINT" != unix://* ]]; then
  echo "Refusing restore drill: default Docker endpoint must be a local Unix socket." >&2
  exit 1
fi
EXPECTED_SHA="$(awk '{print $1}' "$BACKUP.sha256")"
ACTUAL_SHA="$(sha256sum "$BACKUP" | awk '{print $1}')"
if [[ -z "$EXPECTED_SHA" || "$EXPECTED_SHA" != "$ACTUAL_SHA" ]]; then echo "Checksum failed; refusing restore." >&2; exit 1; fi
EXPECTED="$(awk '{print $NF}' "$BACKUP.hmac")"
if [[ ! "$EXPECTED" =~ ^[[:xdigit:]]{64}$ ]]; then echo "Malformed HMAC sidecar; refusing restore." >&2; exit 1; fi
ACTUAL="$(python3 infra/river-ai/hmac_sha256.py "$BACKUP")"
if ! python3 - "$EXPECTED" "$ACTUAL" <<'PY'
import hmac, sys
expected, actual = sys.argv[1], sys.argv[2]
sys.exit(0 if hmac.compare_digest(expected.lower(), actual.lower()) else 1)
PY
then echo "HMAC authentication failed; refusing restore." >&2; exit 1; fi
KEEP_DB="${RIVER_AI_RESTORE_DRILL_KEEP_DB:-0}"
if [[ "$KEEP_DB" != "0" && "$KEEP_DB" != "1" ]]; then
  echo "RIVER_AI_RESTORE_DRILL_KEEP_DB must be 0 or 1." >&2
  exit 1
fi
TMP="$(mktemp)"
NAME="river_restore_drill_$(date -u +%Y%m%d%H%M%S)_${BASHPID}"
CREATED=0
cleanup() {
  rm -f "$TMP"
  if [[ "$CREATED" == "1" && "$KEEP_DB" != "1" ]]; then
    docker compose --env-file "$ENV_FILE" -f infra/river-ai/docker-compose.yml exec -T riverdb dropdb -U rivercore --if-exists "$NAME" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT
openssl enc -d -aes-256-cbc -pbkdf2 -iter 250000 -in "$BACKUP" -out "$TMP" -pass env:RIVER_AI_BACKUP_PASSPHRASE
[[ -s "$TMP" ]] || { echo "Decrypted dump is empty." >&2; exit 1; }
docker compose --env-file "$ENV_FILE" -f infra/river-ai/docker-compose.yml exec -T riverdb createdb -U rivercore "$NAME"
CREATED=1
docker compose --env-file "$ENV_FILE" -f infra/river-ai/docker-compose.yml exec -T riverdb pg_restore -U rivercore -d "$NAME" --no-owner --no-privileges < "$TMP"
TABLES="$(docker compose --env-file "$ENV_FILE" -f infra/river-ai/docker-compose.yml exec -T riverdb psql -U rivercore -d "$NAME" -Atc "SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema');")"
echo "Restore drill loaded successfully into disposable database $NAME."
if [[ "$KEEP_DB" == "1" ]]; then
  echo "Non-system tables detected: $TABLES (database retained for caller verification)."
else
  echo "Non-system tables detected: $TABLES (database will be dropped on exit)."
fi