#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
cd "$ROOT_DIR"
COMPOSE=(docker compose --env-file "$SCRIPT_DIR/.env" -f "$SCRIPT_DIR/docker-compose.yml")
KEY_DIR="${RIVER_BACKUP_KEY_DIR:-$HOME/.config/riverspend/backup-keys}"
IDENTITY="$KEY_DIR/identity.txt"
ARCHIVE="${1:-}"
[[ -n "$ARCHIVE" && -f "$ARCHIVE" ]] || { echo "Uso: bash infra/river-ai/restore.sh /percorso/river-backup-....tar.gz.age" >&2; exit 2; }
[[ -s "$IDENTITY" ]] || { echo "Manca la chiave privata $IDENTITY. Recuperala dalla copia offline." >&2; exit 1; }
[[ -s "$ARCHIVE.sha256" ]] || { echo "Manca il file SHA-256 associato al backup." >&2; exit 1; }
for tool in docker age tar sha256sum; do command -v "$tool" >/dev/null 2>&1 || { echo "Comando richiesto non trovato: $tool" >&2; exit 1; }; done
if [[ "${RIVER_BACKUP_CONFIRM:-}" != "RESTORE" ]]; then
  if [[ ! -t 0 ]]; then echo "Ripristino distruttivo bloccato. Per autorizzarlo esplicitamente imposta RIVER_BACKUP_CONFIRM=RESTORE." >&2; exit 1; fi
  echo "ATTENZIONE: il ripristino sostituisce i dati correnti di RiverDB e il ledger Commander."
  read -r -p 'Scrivi RESTORE per continuare: ' CONFIRM
  [[ "$CONFIRM" == "RESTORE" ]] || { echo "Ripristino annullato."; exit 1; }
fi
BACKUP_DIR="$(cd -- "$(dirname -- "$ARCHIVE")" && pwd)"
ARCHIVE="$BACKUP_DIR/$(basename -- "$ARCHIVE")"
TMP_DIR="$(mktemp -d)"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT
(
  cd "$BACKUP_DIR"
  sha256sum -c "$(basename -- "$ARCHIVE").sha256"
)
age -d -i "$IDENTITY" -o "$TMP_DIR/payload.tar.gz" "$ARCHIVE"
mkdir "$TMP_DIR/payload"
tar -tzf "$TMP_DIR/payload.tar.gz" | while IFS= read -r item; do
  case "$item" in
    database.dump|commander-ledger.jsonl|runtime.env|models.txt|manifest.json|SHA256SUMS) ;;
    *) echo "Elemento non consentito nell'archivio: $item" >&2; exit 1 ;;
  esac
done
tar -xzf "$TMP_DIR/payload.tar.gz" -C "$TMP_DIR/payload" --no-same-owner --no-same-permissions
(
  cd "$TMP_DIR/payload"
  sha256sum -c SHA256SUMS
)
for item in database.dump commander-ledger.jsonl runtime.env models.txt manifest.json; do
  [[ -f "$TMP_DIR/payload/$item" ]] || { echo "Backup incompleto: manca $item" >&2; exit 1; }
done
"${COMPOSE[@]}" ps --services --filter status=running | grep -qx riverdb || { echo "RiverDB non è in esecuzione." >&2; exit 1; }
echo "Arresto API e worker prima del ripristino..."
"${COMPOSE[@]}" stop river-ai-worker rivercommander-worker river-ai >/dev/null || true
echo "Ripristino RiverDB..."
"${COMPOSE[@]}" exec -T riverdb pg_restore -U rivercore -d rivercore --clean --if-exists --no-owner --role=rivercore < "$TMP_DIR/payload/database.dump"
echo "Ripristino ledger persistente RiverCommander..."
"${COMPOSE[@]}" run --rm --no-deps --entrypoint sh rivercommander-worker -c 'rm -rf /var/lib/rivercommander/ledger.jsonl.append.lock /var/lib/rivercommander/ledger.jsonl.task-locks /var/lib/rivercommander/ledger.jsonl.queue-locks; cat > /var/lib/rivercommander/ledger.jsonl; chmod 600 /var/lib/rivercommander/ledger.jsonl' < "$TMP_DIR/payload/commander-ledger.jsonl"
install -m 600 "$TMP_DIR/payload/runtime.env" "$SCRIPT_DIR/.env.recovered"
echo "Riavvio API e worker..."
"${COMPOSE[@]}" up -d river-ai river-ai-worker rivercommander-worker
READY=0
for attempt in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T river-ai node -e "Promise.all([fetch('http://127.0.0.1:8787/health'),fetch('http://127.0.0.1:8787/ready')]).then(rs => process.exit(rs.every(r => r.ok) ? 0 : 1)).catch(() => process.exit(1))" >/dev/null 2>&1; then READY=1; break; fi
  sleep 5
done
if [[ "$READY" != "1" ]]; then
  "${COMPOSE[@]}" ps
  "${COMPOSE[@]}" logs --tail=80 riverdb river-ai river-ai-worker rivercommander-worker
  echo "Dati ripristinati, ma la readiness non è stata confermata. Controlla i log prima di riaprire il servizio." >&2
  exit 1
fi
echo "Ripristino completato e API pronta."
echo "La configurazione del backup è stata salvata in $SCRIPT_DIR/.env.recovered (permessi 600); il file .env attivo non è stato sovrascritto."
echo "I pesi Ollama non sono inclusi per evitare archivi enormi: il modello configurato viene riscaricato se necessario."
