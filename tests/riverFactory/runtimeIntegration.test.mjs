import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { startAutonomousRuntime } from "../../lib/riverFactory/autonomousRuntime.mjs";
import { createRuntimeExecutor } from "../../lib/riverFactory/runtimeExecutor.mjs";

test("persistent Commander runtime executes a real test, repairs its fixture, retries and verifies acceptance", async () => {
  const directory = await mkdtemp(join(tmpdir(), "riverfactory-runtime-integration-"));
  const ledgerPath = join(directory, "commander-ledger.jsonl");
  const fixturePath = join(directory, "acceptance.test.mjs");
  try {
    await writeFile(
      fixturePath,
      "import test from 'node:test'; import assert from 'node:assert/strict'; test('acceptance fixture', () => assert.equal(1, 2));\n"
    );

    const execute = createRuntimeExecutor({
      cwd: directory,
      timeoutMs: 10000,
      verifyAcceptance: async ({ task, exitCode, output }) => ({
        passed: exitCode === 0 &&
          task.acceptanceCriteria?.includes("fixture test passes") === true &&
          output.includes("# pass 1") &&
          output.includes("# fail 0")
      })
    });

    let repairs = 0;
    const run = await startAutonomousRuntime({
      ledgerPath,
      maxRetries: 1,
      execute,
      repair: async ({ task, result }) => {
        repairs++;
        assert.equal(result.failure, "command_failed");
        await writeFile(
          fixturePath,
          "import test from 'node:test'; import assert from 'node:assert/strict'; test('acceptance fixture', () => assert.equal(1, 1));\n"
        );
        return { retry: true, repairContext: "isolated fixture corrected" };
      }
    });

    const result = await run({
      id: "runtime-integration",
      title: "Verify isolated runtime integration",
      acceptanceCriteria: ["fixture test passes"],
      risk: "low",
      command: "node --test"
    });

    assert.equal(result.status, "completed");
    assert.equal(result.attempt, 1);
    assert.equal(result.result.testsPassed, true);
    assert.equal(result.result.acceptancePassed, true);
    assert.equal(repairs, 1);

    const { createPersistentLedger } = await import("../../lib/riverFactory/persistentLedger.mjs");
    const ledger = await createPersistentLedger(ledgerPath);
    const events = ledger.get("runtime-integration");
    assert.equal(events.filter(event => event.type === "attempt").length, 2);
    assert.equal(events.filter(event => event.type === "failure").length, 1);
    assert.equal(events.filter(event => event.type === "repair").length, 1);
    assert.equal(events.filter(event => event.type === "completed").length, 1);
    assert.equal(events.find(event => event.type === "attempt" && event.attempt === 1).taskSnapshot.repairContext, "isolated fixture corrected");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
