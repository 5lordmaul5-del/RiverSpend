import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createRuntimeExecutor } from "../../lib/riverFactory/runtimeExecutor.mjs";

test("executor rejects unlisted command without spawning", async () => {
  const exec = createRuntimeExecutor({ cwd: process.cwd() });
  assert.equal((await exec({ command: "node -e" })).failure, "command_not_allowlisted");
});

test("executor runs bounded allowlisted test command", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverexec-"));
  try {
    await writeFile(join(d, "ok.test.mjs"), "import test from 'node:test';import assert from 'node:assert/strict';test('works',()=>assert.equal(1,1));\n");
    const exec = createRuntimeExecutor({ cwd: d, timeoutMs: 10000 });
    const r = await exec({ command: "node --test" });
    assert.equal(r.testsPassed, true, r.output);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("executor escalates and reports timeout for a slow test process", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverexec-"));
  try {
    await writeFile(join(d, "slow.test.mjs"), "import test from 'node:test';test('slow',()=>new Promise(resolve=>setTimeout(resolve,5000)));\n");
    const exec = createRuntimeExecutor({ cwd: d, timeoutMs: 1200 });
    const r = await exec({ command: "node --test" });
    assert.equal(r.failure, "timeout");
    assert.equal(r.retryable, true);
    assert.equal(r.testsPassed, false);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("executor timeout kills descendant processes too", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverexec-tree-"));
  const marker = join(d, "descendant-marker");
  try {
    const childCode = `setTimeout(()=>require('fs').writeFileSync(${JSON.stringify(marker)},'alive'),2200)`;
    const script = `import { spawn } from 'node:child_process';import test from 'node:test';test('slow with descendant',()=>{spawn(process.execPath,['-e',${JSON.stringify(childCode)}],{stdio:'ignore'});return new Promise(resolve=>setTimeout(resolve,5000));});\\n`;
    await writeFile(join(d, "slow.test.mjs"), script);
    const exec = createRuntimeExecutor({ cwd: d, timeoutMs: 1200 });
    const r = await exec({ command: "node --test" });
    assert.equal(r.failure, "timeout", r.output);
    await new Promise(resolve => setTimeout(resolve, 1800));
    await assert.rejects(access(marker));
  } finally { await rm(d, { recursive: true, force: true }); }
});
