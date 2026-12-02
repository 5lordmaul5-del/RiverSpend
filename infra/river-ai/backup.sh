#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
cd "$ROOT_DIR"
COMPOSE=(docker compose --env-file "$SCRIPT_DIR/.env" -f "$SCRIPT_DIR/docker-compose.yml")
KEY_DIR="${RIVER_BACKUP_KEY_DIR:-$HOME/.config/riverspend/backup-keys}"
BACKUP_DIR="${RIVER_BACKUP_DIR:-$SCRIPT_DIR/backups}"
RECIPIENT="$KEY_DIR/recipient.txt"
RETENTION_DAYS="${RIVER_BACKUP_RETENTION_DAYS:-30}"
for tool in docker age tar sha256sum; do command -v "$tool" >/dev/null 2>&1 || { echo "Comando richiesto non trovato: $tool" >&2; exit 1; }; done
[[ -f "$SCRIPT_DIR/.env" ]] || { echo "Manca infra/river-ai/.env" >&2; exit 1; }
[[ -s "$RECIPIENT" ]] || { echo "Manca la chiave pubblica $RECIPIENT. Esegui backup-keygen.sh." >&2; exit 1; }
[[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || { echo "RIVER_BACKUP_RETENTION_DAYS deve essere un numero intero." >&2; exit 1; }
"${COMPOSE[@]}" ps --services --filter status=running | grep -qx riverdb || { echo "RiverDB non è in esecuzione." >&2; exit 1; }
"${COMPOSE[@]}" ps --services --filter status=running | grep -qx rivercommander-worker || { echo "RiverCommander worker non è in esecuzione." >&2; exit 1; }
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
umask 077
TMP_DIR="$(mktemp -d)"
WORKER_STOPPED=0
cleanup() {
  rm -rf "$TMP_DIR"
  if [[ "$WORKER_STOPPED" == "1" ]]; then "${COMPOSE[@]}" up -d rivercommander-worker >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE="river-backup-$STAMP"
ARCHIVE="$BACKUP_DIR/$BASE.tar.gz.age"

echo "Snapshot PostgreSQL con pg_dump..."
"${COMPOSE[@]}" exec -T riverdb pg_dump -U rivercore -d rivercore -Fc > "$TMP_DIR/database.dump"
[[ -s "$TMP_DIR/database.dump" ]] || { echo "Dump PostgreSQL vuoto." >&2; exit 1; }

echo "Snapshot coerente del ledger Commander..."
"${COMPOSE[@]}" stop rivercommander-worker >/dev/null
WORKER_STOPPED=1
"${COMPOSE[@]}" run --rm --no-deps --entrypoint sh rivercommander-worker -c 'if [ -f /var/lib/rivercommander/ledger.jsonl ]; then cat /var/lib/rivercommander/ledger.jsonl; else :; fi' > "$TMP_DIR/commander-ledger.jsonl"
cp "$SCRIPT_DIR/.env" "$TMP_DIR/runtime.env"
"${COMPOSE[@]}" exec -T ollama ollama list > "$TMP_DIR/models.txt"
printf '{"createdAt":"%s","formatVersion":1,"database":"PostgreSQL custom dump","commanderLedger":"JSONL","models":"Ollama model inventory; model weights can be re-pulled"}\n' "$STAMP" > "$TMP_DIR/manifest.json"
(
  cd "$TMP_DIR"
  sha256sum database.dump commander-ledger.jsonl runtime.env models.txt manifest.json > SHA256SUMS
)
tar -C "$TMP_DIR" -czf "$TMP_DIR/$BASE.tar.gz" database.dump commander-ledger.jsonl runtime.env models.txt manifest.json SHA256SUMS
age -R "$RECIPIENT" -o "$ARCHIVE" "$TMP_DIR/$BASE.tar.gz"
(cd "$BACKUP_DIR" && sha256sum "$(basename -- "$ARCHIVE")" > "$(basename -- "$ARCHIVE").sha256")
chmod 600 "$ARCHIVE" "$ARCHIVE.sha256"
# Verify the encrypted artifact can be decrypted and its complete payload passes checksums.
age -d -i "$KEY_DIR/identity.txt" -o "$TMP_DIR/verify.tar.gz" "$ARCHIVE"
mkdir "$TMP_DIR/verify"
tar -xzf "$TMP_DIR/verify.tar.gz" -C "$TMP_DIR/verify"
(cd "$TMP_DIR/verify" && sha256sum -c SHA256SUMS)
"${COMPOSE[@]}" up -d rivercommander-worker >/dev/null
WORKER_STOPPED=0
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'river-backup-*.tar.gz.age' -mtime +"$RETENTION_DAYS" -delete
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'river-backup-*.tar.gz.age.sha256' -mtime +"$RETENTION_DAYS" -delete
echo "Backup cifrato verificato: $ARCHIVE"
echo "SHA-256: $ARCHIVE.sha256"
echo "Contenuto: RiverDB + ledger Commander + configurazione runtime cifrata + inventario modelli."
echo "Conserva una copia del backup e della chiave privata fuori da questa macchina."
