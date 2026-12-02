#!/usr/bin/env bash
set -Eeuo pipefail
CLI="$(cd "$(dirname "$0")" && pwd)/riverctl"
bash -n "$CLI"
out="$(bash "$CLI" version)"
[[ "$out" == "riverctl 0.2.0" ]]
bash "$CLI" help >/dev/null
bash "$CLI" modules >/dev/null
bash "$CLI" policy | grep -q "deploy"
# Check the registry against a temporary repository without touching user data.
tmp_repo="$(mktemp -d)"
mkdir -p "$tmp_repo/infra/rivercloud" "$tmp_repo/lib/riverFactory" "$tmp_repo/infra/river-termux"
RIVERSPEND_HOME="$tmp_repo" RIVERSPEND_REPO="$tmp_repo" RIVERCTL_MODULE_REGISTRY="$(dirname "$CLI")/modules.registry" bash "$CLI" check >/dev/null
rm -rf "$tmp_repo"
bash "$CLI" self-test
set +e
bash "$CLI" not-a-command >/dev/null 2>&1
rc=$?
set -e
[[ "$rc" -eq 2 ]]
echo "riverctl tests: PASS"
