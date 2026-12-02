#!/usr/bin/env sh
set -eu
: "${RIVERCLOUD_DATA_DIR:?Set RIVERCLOUD_DATA_DIR to the data directory}"
: "${RIVERCLOUD_BACKUP_DIR:?Set RIVERCLOUD_BACKUP_DIR to a separate backup directory}"
: "${RIVERCLOUD_BACKUP_ENCRYPTION_KEY:?Set RIVERCLOUD_BACKUP_ENCRYPTION_KEY to a separately stored 32-byte base64 key}"
[ -d "$RIVERCLOUD_DATA_DIR" ] || { echo "data directory missing" >&2; exit 2; }
DATA_DIR=$(cd "$RIVERCLOUD_DATA_DIR" && pwd -P)
case "$DATA_DIR" in /) echo "root data directory is not supported" >&2; exit 2;; esac
STATE_FILE=${RIVERCLOUD_STATE_FILE:-"$DATA_DIR/state.json"}
case "$STATE_FILE" in /*) ;; *) echo "state file path must be absolute" >&2; exit 2;; esac
STATE_NAME=$(basename -- "$STATE_FILE")
STATE_DIR=$(CDPATH= cd -- "$(dirname -- "$STATE_FILE")" && pwd -P)
[ "$STATE_DIR" = "$DATA_DIR" ] || { echo "state file must be directly inside the data directory" >&2; exit 2; }
case "$STATE_NAME" in ""|"."|"..") echo "invalid state file name" >&2; exit 2;; esac
STATE_FILE="$STATE_DIR/$STATE_NAME"
source_owner=$(stat -c '%u' "$DATA_DIR")
source_mode=$(stat -c '%a' "$DATA_DIR")
source_uid=$(id -u)
source_mode_bits=$((0$source_mode))
if [ "$source_owner" != "$source_uid" ] || [ $((source_mode_bits & 077)) -ne 0 ] || [ $((source_mode_bits & 0700)) -ne $((0700)) ]; then
  echo "data directory must be owned by current user and have private 0700 permissions" >&2
  exit 2
fi
# Keep newly created backup directories private; never silently repair an existing directory.
umask 077
mkdir -p "$RIVERCLOUD_BACKUP_DIR"
BACKUP_DIR=$(cd "$RIVERCLOUD_BACKUP_DIR" && pwd -P)
backup_owner=$(stat -c '%u' "$BACKUP_DIR")
backup_mode=$(stat -c '%a' "$BACKUP_DIR")
backup_uid=$(id -u)
backup_mode_bits=$((0$backup_mode))
if [ "$backup_owner" != "$backup_uid" ] || [ $((backup_mode_bits & 077)) -ne 0 ] || [ $((backup_mode_bits & 0700)) -ne $((0700)) ]; then
  echo "backup directory must be owned by current user and have private 0700 permissions" >&2
  exit 2
fi
case "$BACKUP_DIR" in "$DATA_DIR"|"$DATA_DIR"/*) echo "backup directory must be outside the data directory" >&2; exit 2;; esac
if find "$DATA_DIR" -mindepth 1 ! -type d ! -type f -print -quit | grep -q .; then echo "unsupported entry types (symlinks and special files) in data directory" >&2; exit 2; fi
if find "$DATA_DIR" -type f -links +1 -print -quit | grep -q .; then echo "hardlinked files in data directory are not supported" >&2; exit 2; fi
# RC-11 writers are serialized by the state lock acquired by encrypt-tar-snapshot below.
tmp_archive=$(mktemp "$BACKUP_DIR/.rivercloud-encrypted.XXXXXX")
rm -f "$tmp_archive"
random_suffix=${tmp_archive##*.}
base="rivercloud-data-$(date -u +%Y%m%dT%H%M%SZ)-$$-$random_suffix.tar.gz.enc"
archive="$BACKUP_DIR/$base"
tmp_checksum=$(mktemp "$BACKUP_DIR/.rivercloud-checksum.XXXXXX")
cleanup() {
  rm -f "$tmp_archive" "$tmp_checksum"
}
trap cleanup EXIT HUP INT TERM
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# Stream tar directly into AES-256-GCM; no plaintext archive is written to disk.
node "$script_dir/../backup-encryption.mjs" encrypt-tar-snapshot "$DATA_DIR" "$tmp_archive" "$STATE_FILE"
checksum_line=$(sha256sum "$tmp_archive")
checksum=${checksum_line%% *}
case "$checksum" in
  *[!0-9a-f]*|'') echo "backup checksum generation failed" >&2; exit 2;;
esac
[ "${#checksum}" -eq 64 ] || { echo "backup checksum generation failed" >&2; exit 2; }
printf '%s  %s\\n' "$checksum" "$base" > "$tmp_checksum"
# publish-pair fsyncs both files and the directory; the archive link is published last.
node "$script_dir/../backup-encryption.mjs" publish-pair "$tmp_archive" "$archive" "$tmp_checksum" "$archive.sha256" "$BACKUP_DIR"
printf '%s\\n' "$archive"
