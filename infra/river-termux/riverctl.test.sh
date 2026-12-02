#!/usr/bin/env bash
set -Eeuo pipefail
CLI="$(cd "$(dirname "$0")" && pwd)/riverctl"
bash -n "$CLI"
out="$(bash "$CLI" version)"
[[ "$out" == "riverctl 0.1.0" ]]
bash "$CLI" help >/dev/null
bash "$CLI" self-test
set +e
bash "$CLI" not-a-command >/dev/null 2>&1
rc=$?
set -e
[[ "$rc" -eq 2 ]]
echo "riverctl tests: PASS"
