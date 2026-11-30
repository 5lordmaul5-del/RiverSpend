#!/usr/bin/env bash
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE"
if [[ ! -f .riverssai-dev.env ]]; then
  python3 bootstrap-local-dev.py
fi
set -a
source .riverssai-dev.env
set +a
exec ./start-local.sh
