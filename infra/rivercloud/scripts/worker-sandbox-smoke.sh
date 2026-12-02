#!/usr/bin/env sh
set -eu

image="${1:-rivercloud-api:ci}"
name="rivercloud-worker-sandbox-$$"
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT HUP INT TERM

# Keep Docker's built-in default seccomp profile; do not override it.
timeout 15s docker run --rm --name "$name" \
  --network none \
  --ipc=private \
  --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m,mode=700,uid=1000,gid=1000 \
  --shm-size=16m \
  --cap-drop=ALL \
  --security-opt=no-new-privileges \
  --memory=128m \
  --memory-swap=128m \
  --cpus=0.25 \
  --pids-limit=64 \
  --ulimit nofile=256:256 \
  --ulimit fsize=1048576:1048576 \
  --ulimit core=0:0 \
  --user 1000:1000 \
  "$image" node -e 'const fs=require("node:fs"),os=require("node:os"),{spawnSync}=require("node:child_process");const fail=message=>{throw new Error(message)};if(process.getuid()!==1000)fail("nonroot_required");const names=Object.keys(os.networkInterfaces()).filter(n=>n!=="lo");if(names.length)fail("unexpected_network_interfaces");const read=name=>fs.readFileSync("/sys/fs/cgroup/"+name,"utf8").trim();if(read("memory.max")!=="134217728")fail("memory_limit_not_enforced");if(read("memory.swap.max")!=="0")fail("swap_not_disabled");if(read("pids.max")!=="64")fail("pids_limit_not_enforced");const cpu=read("cpu.max").split(/\s+/).map(Number);if(cpu.length!==2||cpu[0]<=0||cpu[1]<=0||cpu[0]/cpu[1]>0.25)fail("cpu_limit_not_enforced");const limits=fs.readFileSync("/proc/self/limits","utf8");for(const pattern of [/^Max open files\s+256\s+256\s+files$/m,/^Max file size\s+1048576\s+1048576\s+bytes$/m,/^Max core file size\s+0\s+0\s+bytes$/m])if(!pattern.test(limits))fail("process_limit_not_enforced");const mounts=fs.readFileSync("/proc/self/mountinfo","utf8").split("\n").map(line=>line.split(" "));const root=mounts.find(fields=>fields[4]==="/");if(!root||!root[5].split(",").includes("ro"))fail("root_filesystem_not_read_only");const tmp=mounts.find(fields=>fields[4]==="/tmp");if(!tmp||!["rw","noexec","nosuid"].every(flag=>tmp[5].split(",").includes(flag)))fail("tmpfs_mount_flags_not_enforced");const shm=fs.statfsSync("/dev/shm");if(shm.blocks*shm.bsize!==16*1024*1024)fail("shm_limit_not_enforced");const p="/tmp/worker-sandbox-smoke";fs.writeFileSync(p,"sandbox-ok",{flag:"wx"});if(fs.readFileSync(p,"utf8")!=="sandbox-ok")fail("tmpfs_write_read_failed");const probe="/tmp/worker-sandbox-noexec";fs.writeFileSync(probe,"#!/bin/sh\nexit 0\n",{flag:"wx",mode:0o700});fs.chmodSync(probe,0o700);const execution=spawnSync(probe,[]);fs.unlinkSync(probe);if(!execution.error||execution.error.code!=="EACCES")fail("tmpfs_noexec_not_enforced");console.log("worker-sandbox-smoke-ok");'
