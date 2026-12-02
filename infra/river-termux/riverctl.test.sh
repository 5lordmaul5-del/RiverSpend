#!/usr/bin/env bash
set -Eeuo pipefail
CLI="$(cd "$(dirname "$0")" && pwd)/riverctl"
bash -n "$CLI"
out="$(bash "$CLI" version)"
[[ "$out" == "riverctl 0.3.0" ]]
bash "$CLI" help >/dev/null
bash "$CLI" modules >/dev/null
bash "$CLI" policy | grep -q "deploy"
# Check the registry against a temporary repository without touching user data.
tmp_repo="$(mktemp -d)"
mkdir -p "$tmp_repo/.git" "$tmp_repo/infra/rivercloud" "$tmp_repo/lib/riverFactory" "$tmp_repo/infra/river-termux"
RIVERSPEND_HOME="$tmp_repo" RIVERSPEND_REPO="$tmp_repo" RIVERCTL_MODULE_REGISTRY="$(dirname "$CLI")/modules.registry" bash "$CLI" check >/dev/null
rm -rf "$tmp_repo"
state="$(mktemp -d)"
export RIVERCTL_STATE_DIR="$state"
task_json="$(python "$(dirname "$CLI")/task-ledger.py" add --module market --title "Test task" --priority 1)"
task_id="$(printf '%s' "$task_json" | python -c 'import json,sys; print(json.load(sys.stdin)["id"])')"
claimed="$(python "$(dirname "$CLI")/task-ledger.py" claim --worker ci)"
printf '%s' "$claimed" | grep -q '"status": "running"'
python "$(dirname "$CLI")/task-ledger.py" complete "$task_id" --note "ok" >/dev/null
python "$(dirname "$CLI")/task-ledger.py" list | grep -q '"status": "done"'
python "$(dirname "$CLI")/task-ledger.py" events | grep -q '"event": "task.complete"'
rm -rf "$state"
bash "$CLI" self-test
set +e
bash "$CLI" not-a-command >/dev/null 2>&1
rc=$?
set -e
[[ "$rc" -eq 2 ]]
echo "riverctl tests: PASS"
