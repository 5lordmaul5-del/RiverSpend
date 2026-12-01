import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("RC-148 disposable worker smoke enforces network, filesystem and resource limits", async () => {
  const script = await readFile(new URL("./scripts/worker-sandbox-smoke.sh", import.meta.url), "utf8");
  for (const flag of [
    "--network none", "--read-only",
    "--tmpfs /tmp:rw,noexec,nosuid,size=16m,mode=700,uid=1000,gid=1000",
    "--cap-drop=ALL", "--security-opt=no-new-privileges",
    "--memory=128m", "--cpus=0.25", "--pids-limit=64",
    "--ulimit nofile=256:256", "--user 1000:1000", "timeout 15s docker run"
  ]) assert.ok(script.includes(flag), "missing sandbox constraint: " + flag);
  assert.match(script, /process\.getuid\(\)!==1000/);
  assert.match(script, /networkInterfaces\(\)/);
  assert.match(script, /worker-sandbox-smoke-ok/);
  assert.match(script, /image="\\$\\{1:-rivercloud-api:ci\\}"/);
  assert.doesNotMatch(script, /docker\.sock|--volume|(^|\s)-v\s/);
});

test("RC-148 sandbox smoke is wired into the CI workflow and shell syntax gate", async () => {
  const workflow = await readFile(new URL("../../.github/workflows/rivercloud-tests.yml", import.meta.url), "utf8");
  assert.match(workflow, /sh -n infra\/rivercloud\/bootstrap\.sh infra\/rivercloud\/scripts\/worker-sandbox-smoke\.sh/);
  assert.match(workflow, /sh infra\/rivercloud\/scripts\/worker-sandbox-smoke\.sh rivercloud-api:ci/);
});
