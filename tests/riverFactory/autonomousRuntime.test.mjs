import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createPersistentLedger } from "../../lib/riverFactory/persistentLedger.mjs";
import { startAutonomousRuntime } from "../../lib/riverFactory/autonomousRuntime.mjs";

test("journal append is reopened and recovered", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try { const p = join(d, "ledger.jsonl"); let l = await createPersistentLedger(p); await l.append({ id: "x", type: "started" }); l = await createPersistentLedger(p); assert.equal(l.get("x").length, 1); }
  finally { await rm(d, { recursive: true, force: true }); }
});

test("runtime resumes a blocked task and is idempotent after completion", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    const p = join(d, "ledger.jsonl");
    let run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => ({ testsPassed: false, acceptancePassed: false, failure: "initial failure" }), maxRetries: 0 });
    assert.equal((await run({ id: "resume-1", title: "safe task" })).status, "blocked");
    let calls = 0;
    run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true, evidence: ["verified"] }; }, maxRetries: 1 });
    assert.equal((await run({ id: "resume-1", title: "safe task" })).status, "completed");
    assert.equal((await run({ id: "resume-1", title: "safe task" })).recovered, true);
    assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("repair handler runs after thrown executor errors and retry can pass", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    let calls = 0, repairs = 0;
    const run = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; if (calls === 1) throw new Error("transient"); return { testsPassed: true, acceptancePassed: true }; }, repair: async () => { repairs++; return { retry: true }; }, maxRetries: 1 });
    assert.equal((await run({ id: "repair-1", title: "safe task" })).status, "completed");
    assert.equal(repairs, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("guarded task is blocked and journaled", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    const p = join(d, "ledger.jsonl");
    const run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { throw new Error("must not run"); } });
    assert.equal((await run({ id: "guard-1", title: "deploy", actions: ["deploy"] })).status, "blocked");
    const l = await createPersistentLedger(p);
    assert.equal(l.get("guard-1").some((x) => x.type === "approval_required"), true);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("repair context is fed into the next execution attempt", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    let seen;
    const run = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async task => { seen = task.repairContext; return task.repairContext ? { testsPassed: true, acceptancePassed: true } : { testsPassed: false, acceptancePassed: false, failure: "first" }; }, repair: async () => ({ retry: true, repairContext: "corrected" }), maxRetries: 1 });
    const r = await run({ id: "t3", title: "repair flow" });
    assert.equal(r.status, "completed"); assert.equal(seen, "corrected");
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("ledger recovers a torn final journal record without losing earlier entries", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    const p = join(d, "ledger.jsonl");
    let l = await createPersistentLedger(p);
    await l.append({ id: "valid", type: "started" });
    const { appendFile } = await import("node:fs/promises");
    await appendFile(p, '{"id":"torn","type":');
    l = await createPersistentLedger(p);
    assert.equal(l.get("valid").length, 1);
    assert.equal(l.get("torn").length, 0);
    const recovered = await (await import("node:fs/promises")).readFile(p, "utf8");
    assert.ok(recovered.endsWith("\n"));
    assert.equal(recovered.includes("torn"), false);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("ledger serializes concurrent appends and preserves every record", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    const p = join(d, "ledger.jsonl"), l = await createPersistentLedger(p);
    await Promise.all(Array.from({ length: 40 }, (_, i) => l.append({ id: "batch", type: "event", n: i })));
    const reopened = await createPersistentLedger(p);
    assert.equal(reopened.get("batch").length, 40);
    assert.deepEqual(reopened.get("batch").map(x => x.n).sort((x,y)=>x-y), Array.from({length:40},(_,i)=>i));
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("runtime coalesces concurrent invocations for the same task id", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    let calls = 0;
    const run = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 50)); return { testsPassed: true, acceptancePassed: true }; }, maxRetries: 0 });
    const [one, two] = await Promise.all([run({ id: "same-task", title: "safe task" }), run({ id: "same-task", title: "safe task" })]);
    assert.equal(one.status, "completed");
    assert.equal(two.status, "completed");
    assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("blocked result reports actual attempts when repair stops early", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    let calls = 0;
    const run = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "no" }; }, repair: async () => ({ retry: false }), maxRetries: 3 });
    const r = await run({ id: "stop-repair", title: "safe task" });
    assert.equal(r.status, "blocked");
    assert.equal(r.attempts, 1);
    assert.equal(calls, 1);
    const resumed = await startAutonomousRuntime({
      ledgerPath: join(d, "ledger.jsonl"),
      execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; },
      maxRetries: 5
    });
    const restartResult = await resumed({ id: "stop-repair", title: "safe task" });
    assert.equal(restartResult.reason, "terminal_block");
    assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("runtime instances coalesce the same task id against the same ledger path", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-shared-lock-"));
  try {
    const p = join(d, "ledger.jsonl");
    let calls = 0;
    const execute = async () => { calls++; await new Promise(resolve => setTimeout(resolve, 60)); return { testsPassed: true, acceptancePassed: true }; };
    const runA = await startAutonomousRuntime({ ledgerPath: p, execute, maxRetries: 0 });
    const runB = await startAutonomousRuntime({ ledgerPath: p, execute, maxRetries: 0 });
    const [a, b] = await Promise.all([runA({ id: "shared-lock", title: "safe task" }), runB({ id: "shared-lock", title: "safe task" })]);
    assert.equal(a.status, "completed");
    assert.equal(b.status, "completed");
    assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("retry budget is cumulative across runtime restarts", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-budget-"));
  try {
    const p = join(d, "ledger.jsonl");
    let calls = 0;
    let run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "failed" }; }, maxRetries: 0 });
    assert.equal((await run({ id: "budget", title: "safe task" })).status, "blocked");
    run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "failed" }; }, maxRetries: 0 });
    assert.equal((await run({ id: "budget", title: "safe task" })).reason, "retry_limit_exceeded");
    assert.equal(calls, 1);
    run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; }, maxRetries: 1 });
    assert.equal((await run({ id: "budget", title: "safe task" })).status, "completed");
    assert.equal(calls, 2);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("non-retryable executor failure skips repair and further attempts", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-nonretry-"));
  try {
    let calls = 0, repairs = 0;
    const run = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "denied", retryable: false }; }, repair: async () => { repairs++; return { retry: true }; }, maxRetries: 3 });
    const result = await run({ id: "nonretry", title: "safe task" });
    assert.equal(result.status, "blocked");
    assert.equal(result.attempts, 1);
    assert.equal(calls, 1);
    assert.equal(repairs, 0);
    const resumed = await startAutonomousRuntime({
      ledgerPath: join(d, "ledger.jsonl"),
      execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; },
      maxRetries: 5
    });
    const restartResult = await resumed({ id: "nonretry", title: "safe task" });
    assert.equal(restartResult.reason, "terminal_block");
    assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});
