#!/usr/bin/env bash
# RC452: one-command launcher from repository root.
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$ROOT/infra/river-ai/start-nova.sh" "$@"
