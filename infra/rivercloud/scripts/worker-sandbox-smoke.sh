#!/usr/bin/env sh
set -eu

image="\${1:-rivercloud-api:ci}"
name="rivercloud-worker-sandbox-$$"
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT HUP INT TERM

timeout 15s docker run --rm --name "$name" \
  --network none \
  --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m,mode=700,uid=1000,gid=1000 \
  --cap-drop=ALL \
  --security-opt=no-new-privileges \
  --memory=128m \
  --cpus=0.25 \
  --pids-limit=64 \
  --ulimit nofile=256:256 \
  --user 1000:1000 \
  "$image" node -e 'const fs=require("node:fs"),os=require("node:os");if(process.getuid()!==1000)throw new Error("nonroot_required");const names=Object.keys(os.networkInterfaces()).filter(n=>n!=="lo");if(names.length)throw new Error("unexpected_network_interfaces");const p="/tmp/worker-sandbox-smoke";fs.writeFileSync(p,"sandbox-ok",{flag:"wx"});if(fs.readFileSync(p,"utf8")!=="sandbox-ok")throw new Error("tmpfs_write_read_failed");console.log("worker-sandbox-smoke-ok");'