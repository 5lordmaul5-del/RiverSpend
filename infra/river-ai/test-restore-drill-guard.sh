#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LAB="$ROOT/infra/river-ai"
TMP="$(mktemp -d)"
cleanup(){ rm -r "$TMP"; }
trap cleanup EXIT
mkdir -p "$TMP/infra/river-ai" "$TMP/bin"
touch "$TMP/infra/river-ai/.env"
cp "$LAB/restore-drill.sh" "$TMP/infra/river-ai/restore-drill.sh"
cp "$LAB/hmac_sha256.py" "$TMP/infra/river-ai/hmac_sha256.py"
chmod +x "$TMP/infra/river-ai/restore-drill.sh"
cat > "$TMP/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
set -e
printf '%s\n' "$*" >> "$DOCKER_LOG"
case "$*" in
  "context show") printf '%s\n' "$DOCKER_CONTEXT_NAME";;
  "context inspect default") printf '[{"Endpoints":{"docker":{"Host":"%s"}}}]\n' "$DOCKER_CONTEXT_ENDPOINT";;
  *) exit 99;;
esac
DOCKER
chmod +x "$TMP/bin/docker"
export PATH="$TMP/bin:$PATH" DOCKER_LOG="$TMP/docker.log" RIVER_AI_BACKUP_PASSPHRASE='synthetic-test-passphrase' DOCKER_CONTEXT_NAME=default DOCKER_CONTEXT_ENDPOINT='unix:///var/run/docker.sock'
BACKUP="$TMP/fixture.dump.enc"
printf 'synthetic plaintext fixture\n' > "$TMP/plain"
openssl enc -aes-256-cbc -pbkdf2 -iter 250000 -salt -in "$TMP/plain" -out "$BACKUP" -pass env:RIVER_AI_BACKUP_PASSPHRASE
sha256sum "$BACKUP" | awk '{print $1}' > "$BACKUP.sha256"
python3 "$TMP/infra/river-ai/hmac_sha256.py" "$BACKUP" > "$BACKUP.hmac"
# Missing confirmation must refuse before any Docker call.
: > "$DOCKER_LOG"
if RIVER_AI_RESTORE_DRILL_CONFIRM_DISPOSABLE= bash "$TMP/infra/river-ai/restore-drill.sh" "$BACKUP" >/dev/null 2>&1; then exit 1; fi
[[ ! -s "$DOCKER_LOG" ]]
# Endpoint override must refuse before any Docker call.
: > "$DOCKER_LOG"
if RIVER_AI_RESTORE_DRILL_CONFIRM_DISPOSABLE=YES DOCKER_HOST='ssh://example' bash "$TMP/infra/river-ai/restore-drill.sh" "$BACKUP" >/dev/null 2>&1; then exit 1; fi
[[ ! -s "$DOCKER_LOG" ]]
# Context override must refuse before any Docker call.
: > "$DOCKER_LOG"
if RIVER_AI_RESTORE_DRILL_CONFIRM_DISPOSABLE=YES DOCKER_CONTEXT=remote bash "$TMP/infra/river-ai/restore-drill.sh" "$BACKUP" >/dev/null 2>&1; then exit 1; fi
[[ ! -s "$DOCKER_LOG" ]]
# Non-default context must refuse before inspect/compose.
: > "$DOCKER_LOG"
if RIVER_AI_RESTORE_DRILL_CONFIRM_DISPOSABLE=YES DOCKER_CONTEXT_NAME=remote bash "$TMP/infra/river-ai/restore-drill.sh" "$BACKUP" >/dev/null 2>&1; then exit 1; fi
[[ "$(cat "$DOCKER_LOG")" == 'context show' ]]
# A non-Unix endpoint must refuse before compose.
: > "$DOCKER_LOG"
if RIVER_AI_RESTORE_DRILL_CONFIRM_DISPOSABLE=YES DOCKER_CONTEXT_ENDPOINT='tcp://remote:2375' bash "$TMP/infra/river-ai/restore-drill.sh" "$BACKUP" >/dev/null 2>&1; then exit 1; fi
! grep -q 'compose' "$DOCKER_LOG"
# Local Unix context passes the guard and reaches mocked createdb, without creating a database.
: > "$DOCKER_LOG"
if RIVER_AI_RESTORE_DRILL_CONFIRM_DISPOSABLE=YES bash "$TMP/infra/river-ai/restore-drill.sh" "$BACKUP" >/dev/null 2>&1; then exit 1; fi
grep -q 'context show' "$DOCKER_LOG"
grep -q 'context inspect default' "$DOCKER_LOG"
grep -q 'compose .*createdb' "$DOCKER_LOG"
echo 'Restore-drill context guard tests passed (mocked Docker; no database created).'