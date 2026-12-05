#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
KEY_DIR="${RIVER_BACKUP_KEY_DIR:-$HOME/.config/riverspend/backup-keys}"
IDENTITY="$KEY_DIR/identity.txt"
RECIPIENT="$KEY_DIR/recipient.txt"
command -v age-keygen >/dev/null 2>&1 || { echo "Installa age (age-keygen) prima di creare le chiavi." >&2; exit 1; }
if [[ -e "$IDENTITY" || -e "$RECIPIENT" ]]; then
  echo "Chiavi già presenti in $KEY_DIR; non sovrascrivo mai una chiave esistente." >&2
  exit 1
fi
umask 077
mkdir -p "$KEY_DIR"
chmod 700 "$KEY_DIR"
age-keygen -o "$IDENTITY"
chmod 600 "$IDENTITY"
age-keygen -y "$IDENTITY" > "$RECIPIENT"
chmod 644 "$RECIPIENT"
echo "Chiave pubblica pronta: $RECIPIENT"
echo "CHIAVE PRIVATA: $IDENTITY"
echo "Copiala subito su un supporto offline separato. Senza identity.txt i backup cifrati non sono recuperabili."
