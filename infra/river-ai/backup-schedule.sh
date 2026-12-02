#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
MARKER="# RIVERSPEND_DAILY_ENCRYPTED_BACKUP"
MODE="${1:-install}"
command -v crontab >/dev/null 2>&1 || { echo "crontab non trovato. Installa cron prima di pianificare i backup." >&2; exit 1; }
CURRENT="$(crontab -l 2>/dev/null || true)"
FILTERED="$(printf '%s\\n' "$CURRENT" | grep -Fv "$MARKER" || true)"
if [[ "$MODE" == "--remove" ]]; then
  printf '%s\\n' "$FILTERED" | crontab -
  echo "Pianificazione backup RiverSpend rimossa."
  exit 0
fi
if [[ "$MODE" != "install" ]]; then echo "Uso: backup-schedule.sh [install|--remove]" >&2; exit 2; fi
[[ -f "$SCRIPT_DIR/.env" ]] || { echo "Avvia prima RiverSSAI: manca .env." >&2; exit 1; }
KEY_DIR="${RIVER_BACKUP_KEY_DIR:-$HOME/.config/riverspend/backup-keys}"
[[ -s "$KEY_DIR/recipient.txt" && -s "$KEY_DIR/identity.txt" ]] || { echo "Crea prima le chiavi con backup-keygen.sh e conserva identity.txt offline." >&2; exit 1; }
mkdir -p "$SCRIPT_DIR/backups"
chmod 700 "$SCRIPT_DIR/backups"
ENTRY="15 3 * * * RIVER_BACKUP_KEY_DIR='$KEY_DIR' '$SCRIPT_DIR/backup.sh' >> '$SCRIPT_DIR/backups/backup.log' 2>&1 $MARKER"
{ printf '%s\\n' "$FILTERED"; printf '%s\\n' "$ENTRY"; } | crontab -
echo "Backup cifrato giornaliero installato alle 03:15 (ora locale)."
echo "Log: $SCRIPT_DIR/backups/backup.log"
