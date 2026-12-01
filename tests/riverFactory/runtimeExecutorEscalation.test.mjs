import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createRuntimeExecutor } from "../../lib/riverFactory/runtimeExecutor.mjs";

test("timeout escalation kills descendants that ignore SIGTERM", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverexec-ignore-term-"));
  const marker = join(d, "descendant-marker");
  try {
    const descendant = `process.on('SIGTERM',()=>{});setTimeout(()=>require('fs').writeFileSync(${JSON.stringify(marker)},'alive'),2200)`;
    const script = `import { spawn } from 'node:child_process';import test from 'node:test';test('stubborn descendant',()=>{spawn(process.execPath,['-e',${JSON.stringify(descendant)}],{stdio:'ignore'});return new Promise(resolve=>setTimeout(resolve,5000));});`;
    await writeFile(join(d, "slow.test.mjs"), script);
    const exec = createRuntimeExecutor({ cwd: d, timeoutMs: 1200 });
    const result = await exec({ command: "node --test" });
    assert.equal(result.failure, "timeout", result.output);
    await new Promise(resolve => setTimeout(resolve, 1500));
    await assert.rejects(access(marker));
  } finally { await rm(d, { recursive: true, force: true }); }
});
