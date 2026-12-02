import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("RC-168 disposable worker smoke enforces network, filesystem and resource limits", async () => {
  const script = await readFile(new URL("./scripts/worker-sandbox-smoke.sh", import.meta.url), "utf8");
  for (const flag of [
    "--network none", "--ipc=private", "--read-only",
    "--tmpfs /tmp:rw,noexec,nosuid,size=16m,mode=700,uid=1000,gid=1000",
    "--shm-size=16m", "--cap-drop=ALL",
    "--security-opt=no-new-privileges", "--security-opt=seccomp=default",
    "--memory=128m", "--memory-swap=128m", "--cpus=0.25", "--pids-limit=64",
    "--ulimit nofile=256:256", "--ulimit fsize=1048576:1048576", "--ulimit core=0:0",
    "--user 1000:1000", "timeout 15s docker run"
  ]) assert.ok(script.includes(flag), "missing sandbox constraint: " + flag);
  assert.match(script, /process\.getuid\(\)!==1000/);
  assert.match(script, /networkInterfaces\(\)/);
  assert.match(script, /memory\.swap\.max/);
  assert.match(script, /memory\.max/);
  assert.match(script, /pids\.max/);
  assert.match(script, /cpu\.max/);
  assert.match(script, /Max file size/);
  assert.match(script, /Max core file size/);
  assert.match(script, /root_filesystem_not_read_only/);
  assert.match(script, /tmpfs_noexec_not_enforced/);
  assert.match(script, /statfsSync\("\/dev\/shm"\)/);
  assert.match(script, /worker-sandbox-smoke-ok/);
  assert.ok(script.includes('image="\${1:-rivercloud-api:ci}"'));
  assert.doesNotMatch(script, /docker\.sock|--volume|(^|\s)-v\s/);
});

test("RC-168 sandbox smoke is wired into the CI workflow and shell syntax gate", async () => {
  const workflow = await readFile(new URL("../../.github/workflows/rivercloud-tests.yml", import.meta.url), "utf8");
  assert.match(workflow, /sh -n infra\/rivercloud\/bootstrap\.sh infra\/rivercloud\/scripts\/worker-sandbox-smoke\.sh/);
  assert.match(workflow, /sh infra\/rivercloud\/scripts\/worker-sandbox-smoke\.sh rivercloud-api:ci/);
});
