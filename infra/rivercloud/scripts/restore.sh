#!/usr/bin/env sh
set -eu
: "${RIVERCLOUD_BACKUP_ARCHIVE:?Set RIVERCLOUD_BACKUP_ARCHIVE to a backup archive}"
: "${RIVERCLOUD_RESTORE_TARGET:?Set RIVERCLOUD_RESTORE_TARGET to a new restore directory}"
if [ "${CONFIRM_RIVERCLOUD_RESTORE:-}" != "YES" ]; then echo "Refusing restore; set CONFIRM_RIVERCLOUD_RESTORE=YES" >&2; exit 2; fi
command -v python3 >/dev/null 2>&1 || { echo "python3 is required for safe restore extraction" >&2; exit 2; }
[ -f "$RIVERCLOUD_BACKUP_ARCHIVE" ] || { echo "archive missing" >&2; exit 2; }
archive=$(cd "$(dirname "$RIVERCLOUD_BACKUP_ARCHIVE")" && pwd)/$(basename "$RIVERCLOUD_BACKUP_ARCHIVE")
base=$(basename "$archive")
[ -f "$archive.sha256" ] && [ ! -L "$archive.sha256" ] || { echo "checksum file missing or unsafe" >&2; exit 2; }
[ ! -e "$RIVERCLOUD_RESTORE_TARGET" ] || { echo "restore target must not already exist" >&2; exit 2; }
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
case "$base" in
  *.enc)
    : "${RIVERCLOUD_BACKUP_ENCRYPTION_KEY:?Set RIVERCLOUD_BACKUP_ENCRYPTION_KEY to decrypt this archive}"
    umask 077
    tmpdir=$(mktemp -d)
    cleanup() { rm -rf "$tmpdir"; }
    trap cleanup EXIT HUP INT TERM
    decrypted="$tmpdir/restore.tar.gz"
    # Checksum verification and AES-GCM decryption share one O_NOFOLLOW-opened archive descriptor.
    node "$script_dir/../backup-encryption.mjs" decrypt-verified "$archive" "$archive.sha256" "$decrypted"
    python3 "$script_dir/restore-safe.py" "$decrypted" "$RIVERCLOUD_RESTORE_TARGET"
    ;;
  *)
    # The extractor verifies the checksum on the same descriptor it uses for extraction.
    python3 "$script_dir/restore-safe.py" "$archive" "$RIVERCLOUD_RESTORE_TARGET" "$archive.sha256"
    ;;
esac
