import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, chmod, symlink, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runSandboxJob, calculateWorkspaceDigest } from "./worker-sandbox.mjs";

const imageId = "sha256:" + "a".repeat(64);
const inspect = network => JSON.stringify([{
  Config: { User: "1000:1000", WorkingDir: "/workspace", Entrypoint: ["node"], Cmd: ["-e", "setInterval(() => {}, 1000)"] },
  HostConfig: {
    NetworkMode: network,
    IpcMode: "private",
    ReadonlyRootfs: true,
    Privileged: false,
    Memory: 134217728,
    MemorySwap: 134217728,
    NanoCpus: 250000000,
    PidsLimit: 64,
    ShmSize: 16777216,
    CapDrop: ["ALL"],
    SecurityOpt: ["no-new-privileges:true"],
    Tmpfs: {
      "/workspace": "rw,noexec,nosuid,nodev,size=8m,mode=700,uid=1000,gid=1000",
      "/tmp": "rw,noexec,nosuid,nodev,size=16m,mode=700,uid=1000,gid=1000"
    },
    Binds: [],
    Mounts: [],
    Devices: [],
    DeviceRequests: [],
    Ulimits: [
      { Name: "nofile", Soft: 256, Hard: 256 },
      { Name: "fsize", Soft: 8388608, Hard: 8388608 },
      { Name: "core", Soft: 0, Hard: 0 }
    ]
  },
  Mounts: [
    { Type: "tmpfs", Destination: "/workspace" },
    { Type: "tmpfs", Destination: "/tmp" }
  ]
}]);

async function fixture(t, options = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "rivercloud-worker-test-"));
  const bin = path.join(root, "bin");
  const workspace = path.join(root, "workspace");
  await mkdir(bin, { mode: 0o700 });
  await mkdir(workspace, { mode: 0o700 });
  await writeFile(path.join(workspace, "index.mjs"), "export const value = 42;\n", { mode: 0o600 });
  await writeFile(path.join(workspace, "smoke.test.mjs"), "import test from 'node:test'; import assert from 'node:assert/strict'; import { value } from './index.mjs'; test('sandbox smoke',()=>assert.equal(value,42));\n", { mode: 0o600 });
  const calls = path.join(root, "calls.log");
  const script = [
    "#!/bin/sh",
    "printf '%s\\n' \"$*\" >> '" + calls + "'",
    "shift 2",
    "case \"$1\" in",
    "  image) printf '%s\\n' '" + imageId + "' ;;",
    "  create) printf '%s\\n' 'abcdef1234567890' ;;",
    "  inspect) printf '%s\\n' '" + inspect(options.network || "none").replace(/'/g, "'\\''") + "' ;;",
    "  start) exit 0 ;;",
    "  exec) if [ \"$2\" = \"-i\" ]; then cat >/dev/null; printf '%s\\n' 'workspace-ready'; exit 0; fi; " + (options.execDelay ? "exec sleep 10; " : "") + "printf '%s\\n' 'sandbox-ok'; exit " + (options.exitCode ?? 0) + " ;;",
    "  kill) exit " + (options.killExitCode ?? 0) + " ;;",
    "  rm) exit " + (options.cleanupExitCode ?? 0) + " ;;",
    "  *) exit 91 ;;",
    "esac"
  ].join("\n") + "\n";
  const docker = path.join(bin, "docker");
  await writeFile(docker, script, { mode: 0o700 });
  await chmod(docker, 0o700);
  const oldPath = process.env.PATH;
  process.env.PATH = bin + path.delimiter + oldPath;
  t.after(async () => {
    process.env.PATH = oldPath;
    await rm(root, { recursive: true, force: true });
  });
  return { root, workspace, calls };
}

test("runs an allowlisted node test profile with immutable image and no host mounts", async t => {
  const f = await fixture(t);
  const expectedWorkspaceDigest = await calculateWorkspaceDigest(f.workspace);
  const result = await runSandboxJob({
    image: "rivercloud-api:ci", workspace: f.workspace, profile: "node-tests", expectedWorkspaceDigest
  });
  assert.equal(result.ok, true);
  assert.equal(result.exitCode, 0);
  assert.equal(result.imageId, imageId);
  assert.equal(result.outputDigest.length, 64);
  const calls = await readFile(f.calls, "utf8");
  assert.match(calls, /--network none/);
  assert.match(calls, /--read-only/);
  assert.match(calls, /--cap-drop=ALL/);
  assert.match(calls, /--memory=128m/);
  assert.match(calls, /--pids-limit=64/);
  const create = calls.split("\n").find(line => line.includes(" create "));
  assert.ok(create);
  assert.doesNotMatch(create.slice(create.indexOf(" create ") + 8), /--mount|-v |docker\.sock/);
  assert.match(calls, /exec -i --user 1000:1000/);
  assert.match(calls, /exec --user 1000:1000/);
  assert.match(calls, /rm -f/);
});

test("rejects a bridge-network container even when Docker creates it", async t => {
  const f = await fixture(t, { network: "bridge" });
  await assert.rejects(
    runSandboxJob({ image: "rivercloud-api:ci", workspace: f.workspace, profile: "node-tests" }),
    /worker_sandbox_policy_not_enforced/
  );
});

test("rejects unsupported profiles before contacting Docker", async t => {
  const f = await fixture(t);
  await assert.rejects(
    runSandboxJob({ image: "rivercloud-api:ci", workspace: f.workspace, profile: "arbitrary-shell" }),
    /worker_sandbox_profile_not_allowlisted/
  );
  assert.equal(await readFile(f.calls, "utf8").catch(() => ""), "");
});

test("rejects symlinks in a workspace before copying it", async t => {
  const f = await fixture(t);
  await symlink(path.join(f.workspace, "index.mjs"), path.join(f.workspace, "alias.mjs"));
  await assert.rejects(
    runSandboxJob({ image: "rivercloud-api:ci", workspace: f.workspace, profile: "node-tests" }),
    /worker_workspace_symlink_rejected/
  );
  assert.equal(await readFile(f.calls, "utf8").catch(() => ""), "");
});

test("rejects hidden and credential-shaped workspace entries", async t => {
  for (const name of [".env", ".ssh", "id_rsa"]) {
    const f = await fixture(t);
    await writeFile(path.join(f.workspace, name), "test-only", { mode: 0o600 });
    await assert.rejects(
      runSandboxJob({ image: "rivercloud-api:ci", workspace: f.workspace, profile: "node-tests" }),
      /worker_workspace_entry_not_allowed/
    );
    assert.equal(await readFile(f.calls, "utf8").catch(() => ""), "");
    await rm(f.root, { recursive: true, force: true });
  }
});

test("rejects an oversized workspace file before contacting Docker", async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.workspace, "large.bin"), Buffer.alloc(1024 * 1024 + 1), { mode: 0o600 });
  await assert.rejects(
    runSandboxJob({ image: "rivercloud-api:ci", workspace: f.workspace, profile: "node-tests" }),
    /worker_workspace_file_not_allowed/
  );
  assert.equal(await readFile(f.calls, "utf8").catch(() => ""), "");
});

test("reports a nonzero process exit without claiming success", async t => {
  const f = await fixture(t, { exitCode: 7 });
  const result = await runSandboxJob({ image: "rivercloud-api:ci", workspace: f.workspace, profile: "node-tests" });
  assert.equal(result.ok, false);
  assert.equal(result.exitCode, 7);
});

test("does not report success when the sandbox container cannot be removed", async t => {
  const f = await fixture(t, { cleanupExitCode: 17, killExitCode: 0 });
  await assert.rejects(
    runSandboxJob({ image: "rivercloud-api:ci", workspace: f.workspace, profile: "node-tests" }),
    /worker_container_cleanup_failed/
  );
  const calls = await readFile(f.calls, "utf8");
  assert.match(calls, / kill /);
  assert.equal((calls.match(/ rm -f /g) || []).length, 2);
});


test("rejects accessor-bearing sandbox requests without invoking getters", async t => {
  const f = await fixture(t);
  let getterCalls = 0;
  const input = { image: "rivercloud-api:ci", workspace: f.workspace };
  Object.defineProperty(input, "profile", {
    enumerable: true,
    get() { getterCalls++; return "node-tests"; }
  });
  await assert.rejects(runSandboxJob(input), /worker_sandbox_request_invalid/);
  assert.equal(getterCalls, 0);
  assert.equal(await readFile(f.calls, "utf8").catch(() => ""), "");
});

test("rejects an already-aborted request before contacting Docker", async t => {
  const f = await fixture(t);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    runSandboxJob({
      image: "rivercloud-api:ci",
      workspace: f.workspace,
      profile: "node-tests",
      signal: controller.signal
    }),
    /worker_execution_aborted:before_snapshot/
  );
  assert.equal(await readFile(f.calls, "utf8").catch(() => ""), "");
});

test("aborts an active sandbox command and removes its container", async t => {
  const f = await fixture(t, { execDelay: true });
  const controller = new AbortController();
  const running = runSandboxJob({
    image: "rivercloud-api:ci",
    workspace: f.workspace,
    profile: "node-tests",
    signal: controller.signal
  });
  let calls = "";
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    calls = await readFile(f.calls, "utf8").catch(() => "");
    if (calls.includes("exec --user 1000:1000")) break;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.match(calls, /exec --user 1000:1000/);
  controller.abort();
  const result = await running;
  assert.equal(result.ok, false);
  assert.equal(result.aborted, true);
  assert.equal(result.timedOut, false);
  calls = await readFile(f.calls, "utf8");
  assert.match(calls, /rm -f/);
});


test("rejects workspace bytes changed after attestation before contacting Docker", async t => {
  const f = await fixture(t);
  const expectedWorkspaceDigest = await calculateWorkspaceDigest(f.workspace);
  await writeFile(path.join(f.workspace, "index.mjs"), "export const value = 99;\n", { mode: 0o600 });
  await assert.rejects(
    runSandboxJob({
      image: "rivercloud-api:ci",
      workspace: f.workspace,
      profile: "node-tests",
      expectedWorkspaceDigest
    }),
    /worker_workspace_attestation_mismatch/
  );
  assert.equal(await readFile(f.calls, "utf8").catch(() => ""), "");
});
