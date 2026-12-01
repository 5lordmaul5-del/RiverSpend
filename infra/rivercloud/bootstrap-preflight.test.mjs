import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile, chmod, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));

test("RC-150 bootstrap creates a private env and blocks placeholders before Compose startup", async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "rc150-bootstrap-"));
  try {
    const fakeBin = path.join(temp, "bin"), dockerLog = path.join(temp, "docker.log");
    await import("node:fs/promises").then(fs => fs.mkdir(fakeBin));
    for (const name of ["bootstrap.sh", "oidc-config.mjs", ".env.example"]) {
      await writeFile(path.join(temp, name), await readFile(path.join(repoRoot, name)));
    }
    await chmod(path.join(temp, "bootstrap.sh"), 0o755);
    const fakeId = path.join(fakeBin, "id");
    await writeFile(fakeId, "#!/bin/sh\n[ \"$1\" = \"-u\" ] && echo 0\n", { mode: 0o755 });
    const fakeDocker = path.join(fakeBin, "docker");
    await writeFile(fakeDocker, "#!/bin/sh\nprintf '%s\\n' \"$*\" >> \"$DOCKER_LOG\"\n[ \"$1\" = \"compose\" ] && [ \"$2\" = \"version\" ] && exit 0\nexit 0\n", { mode: 0o755 });
    const env = { ...process.env, PATH: fakeBin + path.delimiter + process.env.PATH, DOCKER_LOG: dockerLog };

    const first = spawnSync("sh", [path.join(temp, "bootstrap.sh")], { cwd: temp, env, encoding: "utf8" });
    assert.equal(first.status, 0, first.stderr);
    assert.equal((await stat(path.join(temp, ".env"))).mode & 0o777, 0o600);
    await assert.rejects(() => stat(dockerLog));

    const second = spawnSync("sh", [path.join(temp, "bootstrap.sh")], { cwd: temp, env, encoding: "utf8" });
    assert.equal(second.status, 1);
    assert.match(second.stderr, /configuration validation failed/);
    const calls = await readFile(dockerLog, "utf8");
    assert.equal(calls.trim(), "compose version");
    assert.doesNotMatch(calls, /config|info|up/);
  } finally { await rm(temp, { recursive: true, force: true }); }
});