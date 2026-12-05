import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, mkdir, writeFile, utimes } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { createPersistentLedger, acquireFileLock } from "../../lib/riverFactory/persistentLedger.mjs";
import { startAutonomousRuntime } from "../../lib/riverFactory/autonomousRuntime.mjs";

function runNode(code, env = {}) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", code], { cwd: process.cwd(), env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.once("error", rejectRun);
    child.once("close", (code) => code === 0 ? resolveRun(stdout) : rejectRun(new Error(stderr || "child exit " + code)));
  });
}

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
    const p = join(d, "ledger.jsonl"); let l = await createPersistentLedger(p); await l.append({ id: "valid", type: "started" });
    const { appendFile } = await import("node:fs/promises"); await appendFile(p, '{"id":"torn","type":');
    l = await createPersistentLedger(p); assert.equal(l.get("valid").length, 1); assert.equal(l.get("torn").length, 0);
    const recovered = await readFile(p, "utf8"); assert.ok(recovered.endsWith("\n")); assert.equal(recovered.includes("torn"), false);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("ledger serializes concurrent appends and preserves every record", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    const p = join(d, "ledger.jsonl"), l = await createPersistentLedger(p);
    await Promise.all(Array.from({ length: 40 }, (_, i) => l.append({ id: "batch", type: "event", n: i })));
    const reopened = await createPersistentLedger(p); assert.equal(reopened.get("batch").length, 40);
    assert.deepEqual(reopened.get("batch").map(x => x.n).sort((x,y)=>x-y), Array.from({length:40},(_,i)=>i));
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("runtime coalesces concurrent invocations for the same task id", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    let calls = 0;
    const run = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 50)); return { testsPassed: true, acceptancePassed: true }; }, maxRetries: 0 });
    const [one, two] = await Promise.all([run({ id: "same-task", title: "safe task" }), run({ id: "same-task", title: "safe task" })]);
    assert.equal(one.status, "completed"); assert.equal(two.status, "completed"); assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("blocked result reports actual attempts when repair stops early", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-"));
  try {
    let calls = 0;
    const run = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "no" }; }, repair: async () => ({ retry: false }), maxRetries: 3 });
    const r = await run({ id: "stop-repair", title: "safe task" });
    assert.equal(r.status, "blocked"); assert.equal(r.attempts, 1); assert.equal(calls, 1);
    const resumed = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; }, maxRetries: 5 });
    const restartResult = await resumed({ id: "stop-repair", title: "safe task" });
    assert.equal(restartResult.reason, "terminal_block"); assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("runtime instances coalesce the same task id against the same ledger path", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-shared-lock-"));
  try {
    const p = join(d, "ledger.jsonl"); let calls = 0;
    const execute = async () => { calls++; await new Promise(resolve => setTimeout(resolve, 60)); return { testsPassed: true, acceptancePassed: true }; };
    const runA = await startAutonomousRuntime({ ledgerPath: p, execute, maxRetries: 0 });
    const runB = await startAutonomousRuntime({ ledgerPath: p, execute, maxRetries: 0 });
    const [a, b] = await Promise.all([runA({ id: "shared-lock", title: "safe task" }), runB({ id: "shared-lock", title: "safe task" })]);
    assert.equal(a.status, "completed"); assert.equal(b.status, "completed"); assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("retry budget is cumulative across runtime restarts", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-budget-"));
  try {
    const p = join(d, "ledger.jsonl"); let calls = 0;
    let run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "failed" }; }, maxRetries: 0 });
    assert.equal((await run({ id: "budget", title: "safe task" })).status, "blocked");
    run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "failed" }; }, maxRetries: 0 });
    assert.equal((await run({ id: "budget", title: "safe task" })).reason, "retry_limit_exceeded");
    assert.equal(calls, 1);
    run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; }, maxRetries: 1 });
    assert.equal((await run({ id: "budget", title: "safe task" })).status, "completed"); assert.equal(calls, 2);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("non-retryable executor failure skips repair and further attempts", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-nonretry-"));
  try {
    let calls = 0, repairs = 0;
    const run = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "denied", retryable: false }; }, repair: async () => { repairs++; return { retry: true }; }, maxRetries: 3 });
    const result = await run({ id: "nonretry", title: "safe task" });
    assert.equal(result.status, "blocked"); assert.equal(result.attempts, 1); assert.equal(calls, 1); assert.equal(repairs, 0);
    const resumed = await startAutonomousRuntime({ ledgerPath: join(d, "ledger.jsonl"), execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; }, maxRetries: 5 });
    const restartResult = await resumed({ id: "nonretry", title: "safe task" });
    assert.equal(restartResult.reason, "terminal_block"); assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("persistent ledger serializes appends across separate Node processes", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-multiprocess-ledger-"));
  try {
    const p = join(d, "ledger.jsonl");
    const code = "import {createPersistentLedger} from './lib/riverFactory/persistentLedger.mjs'; const l=await createPersistentLedger(process.env.RIVER_LEDGER); for(let i=0;i<12;i++) await l.append({id:'multi',type:'child',n:Number(process.env.RIVER_OFFSET)+i});";
    await Promise.all(Array.from({ length: 4 }, (_, offset) => runNode(code, { RIVER_LEDGER: p, RIVER_OFFSET: String(offset * 12) })));
    const reopened = await createPersistentLedger(p);
    assert.equal(reopened.get("multi").length, 48);
    assert.deepEqual(reopened.get("multi").map(x => x.n).sort((a,b)=>a-b), Array.from({length:48},(_,i)=>i));
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("task execution is serialized across separate Node processes", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-multiprocess-task-"));
  try {
    const p = join(d, "ledger.jsonl"), sideEffects = join(d, "effects.txt");
    const code = "import {startAutonomousRuntime} from './lib/riverFactory/autonomousRuntime.mjs'; import {appendFile} from 'node:fs/promises'; const run=await startAutonomousRuntime({ledgerPath:process.env.RIVER_LEDGER,maxRetries:0,execute:async()=>{await appendFile(process.env.RIVER_EFFECTS,'x'); await new Promise(r=>setTimeout(r,150)); return {testsPassed:true,acceptancePassed:true};}}); const result=await run({id:'cross-process-task',title:'safe task'}); process.stdout.write(JSON.stringify(result));";
    await Promise.all([runNode(code, { RIVER_LEDGER: p, RIVER_EFFECTS: sideEffects }), runNode(code, { RIVER_LEDGER: p, RIVER_EFFECTS: sideEffects })]);
    assert.equal((await readFile(sideEffects, "utf8")).length, 1);
    const reopened = await createPersistentLedger(p);
    assert.equal(reopened.get("cross-process-task").filter(x => x.type === "completed").length, 1);
    assert.equal(reopened.get("cross-process-task").filter(x => x.type === "attempt").length, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});


test("process lock reclaims an aged incomplete owner record", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-stale-lock-"));
  try {
    const lockPath = join(d, "stale.lock");
    await mkdir(lockPath, { mode: 0o700 });
    await writeFile(join(lockPath, "owner.json"), "{");
    const old = new Date(Date.now() - 5000);
    await utimes(lockPath, old, old);
    const release = await acquireFileLock(lockPath, { timeoutMs: 2000 });
    await release();
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("completed task ID cannot be reused with changed task content", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-id-conflict-"));
  try {
    const p = join(d, "ledger.jsonl"); let calls = 0;
    const run = await startAutonomousRuntime({ ledgerPath: p, maxRetries: 0, execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; } });
    assert.equal((await run({ id: "same-id", title: "original task" })).status, "completed");
    assert.deepEqual(await run({ id: "same-id", title: "different task" }), { status: "blocked", reason: "task_id_conflict" });
    assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});
test("concurrent same-ID runtime calls with different content are rejected", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-concurrent-id-conflict-"));
  try {
    let calls = 0, releaseExecution, startedResolve;
    const started = new Promise(resolve => { startedResolve = resolve; });
    const hold = new Promise(resolve => { releaseExecution = resolve; });
    const run = await startAutonomousRuntime({
      ledgerPath: join(d, "ledger.jsonl"), maxRetries: 0,
      execute: async () => { calls++; startedResolve(); await hold; return { testsPassed: true, acceptancePassed: true }; }
    });
    const first = run({ id: "concurrent-conflict", title: "original task" });
    await started;
    const second = await run({ id: "concurrent-conflict", title: "different task" });
    assert.deepEqual(second, { status: "blocked", reason: "task_id_conflict" });
    releaseExecution();
    assert.equal((await first).status, "completed");
    assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});



test("repair cannot bypass policy by introducing a guarded action", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-repair-policy-"));
  try {
    const p = join(d, "ledger.jsonl"); let calls = 0;
    const run = await startAutonomousRuntime({
      ledgerPath: p, maxRetries: 1,
      execute: async () => { calls++; return { testsPassed: false, acceptancePassed: false, failure: "initial failure" }; },
      repair: async () => ({ retry: true, updatedTask: { title: "deploy production release", actions: ["deploy"] } })
    });
    const result = await run({ id: "repair-policy", title: "safe development task" });
    assert.equal(result.status, "blocked");
    assert.equal(result.reason, "approval_required");
    assert.equal(calls, 1, "guarded repaired task must never reach executor");
    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get("repair-policy").some(event => event.type === "approval_required" && event.reason === "repair_introduced_guarded_action"), true);
  } finally { await rm(d, { recursive: true, force: true }); }
});


test("runtime restart replays persisted repair snapshot before next retry", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-repair-recovery-"));
  try {
    const p = join(d, "ledger.jsonl");
    const original = { id: "repair-recovery", title: "safe task" };
    const repairedTask = { ...original, repairContext: "persisted correction" };
    const ledger = await createPersistentLedger(p);
    await ledger.append({ id: original.id, type: "task_started", task: original });
    await ledger.append({ id: original.id, type: "attempt", attempt: 0, taskSnapshot: original });
    await ledger.append({ id: original.id, type: "failure", attempt: 0, result: { failure: "simulated crash window" } });
    await ledger.append({ id: original.id, type: "repair", attempt: 0, repaired: { retry: true, repairContext: repairedTask.repairContext }, taskBefore: original, taskAfter: repairedTask });

    let observed;
    const run = await startAutonomousRuntime({
      ledgerPath: p, maxRetries: 1,
      execute: async task => { observed = task.repairContext; return { testsPassed: true, acceptancePassed: true }; }
    });
    const result = await run(original);
    assert.equal(result.status, "completed");
    assert.equal(observed, "persisted correction");
    const reopened = await createPersistentLedger(p);
    assert.equal(reopened.get(original.id).find(event => event.type === "attempt" && event.attempt === 1).taskSnapshot.repairContext, "persisted correction");
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("runtime restart replays legacy repair journal entries without task snapshots", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-legacy-repair-recovery-"));
  try {
    const p = join(d, "ledger.jsonl");
    const original = { id: "legacy-repair-recovery", title: "safe task" };
    const ledger = await createPersistentLedger(p);
    await ledger.append({ id: original.id, type: "task_started", task: original });
    await ledger.append({ id: original.id, type: "attempt", attempt: 0 });
    await ledger.append({ id: original.id, type: "failure", attempt: 0, result: { failure: "simulated crash window" } });
    await ledger.append({ id: original.id, type: "repair", attempt: 0, repaired: { retry: true, repairContext: "legacy correction" } });

    let observed;
    const run = await startAutonomousRuntime({
      ledgerPath: p, maxRetries: 1,
      execute: async task => { observed = task.repairContext; return { testsPassed: true, acceptancePassed: true }; }
    });
    assert.equal((await run(original)).status, "completed");
    assert.equal(observed, "legacy correction");
  } finally { await rm(d, { recursive: true, force: true }); }
});


test("repair cannot change durable task identity", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-repair-id-"));
  try {
    const p = join(d, "ledger.jsonl");
    const seen = [];
    const run = await startAutonomousRuntime({
      ledgerPath: p,
      maxRetries: 1,
      execute: async task => {
        seen.push({ id: task.id, repairContext: task.repairContext });
        return seen.length === 1
          ? { testsPassed: false, acceptancePassed: false, failure: "initial failure" }
          : { testsPassed: true, acceptancePassed: true };
      },
      repair: async () => ({ retry: true, updatedTask: { id: "different-task-id", repairContext: "must not apply" } })
    });
    const result = await run({ id: "stable-task-id", title: "safe task" });
    assert.equal(result.status, "completed");
    assert.deepEqual(seen, [
      { id: "stable-task-id", repairContext: undefined },
      { id: "stable-task-id", repairContext: undefined }
    ]);
    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get("stable-task-id").some(event => event.type === "repair_error" && event.failure.includes("cannot change task id")), true);
    assert.equal(ledger.get("different-task-id").length, 0);
  } finally { await rm(d, { recursive: true, force: true }); }
});


test("thrown non-retryable executor errors are terminal and never invoke repair", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-thrown-nonretry-"));
  try {
    const p = join(d, "ledger.jsonl");
    let calls = 0, repairs = 0;
    const run = await startAutonomousRuntime({
      ledgerPath: p,
      execute: async () => {
        calls++;
        throw Object.assign(new Error("policy denied"), { retryable: false });
      },
      repair: async () => { repairs++; return { retry: true }; },
      maxRetries: 4
    });
    const result = await run({ id: "thrown-nonretry", title: "safe task" });
    assert.equal(result.status, "blocked");
    assert.equal(result.attempts, 1);
    assert.equal(calls, 1);
    assert.equal(repairs, 0);

    const ledger = await createPersistentLedger(p);
    const terminal = ledger.get("thrown-nonretry").find(event => event.type === "terminal_block");
    assert.equal(terminal?.reason, "non_retryable_failure");
    assert.equal(terminal?.result?.retryable, false);

    const resumed = await startAutonomousRuntime({
      ledgerPath: p,
      execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; },
      maxRetries: 5
    });
    const restartResult = await resumed({ id: "thrown-nonretry", title: "safe task" });
    assert.equal(restartResult.reason, "terminal_block");
    assert.equal(calls, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("changed task revision can resume after a prior non-retryable terminal block", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-revision-terminal-"));
  try {
    const p = join(d, "ledger.jsonl");
    let calls = 0;
    let run = await startAutonomousRuntime({
      ledgerPath: p,
      maxRetries: 2,
      execute: async () => {
        calls++;
        return { testsPassed: false, acceptancePassed: false, failure: "old revision denied", retryable: false };
      }
    });
    const original = { id: "revision-terminal", title: "first revision" };
    assert.equal((await run(original)).reason, undefined);
    const first = await createPersistentLedger(p);
    assert.equal(first.get(original.id).some(event => event.type === "terminal_block"), true);

    run = await startAutonomousRuntime({
      ledgerPath: p,
      maxRetries: 0,
      execute: async task => {
        calls++;
        assert.equal(task.title, "corrected revision");
        return { testsPassed: true, acceptancePassed: true };
      }
    });
    const resumed = await run({ id: original.id, title: "corrected revision" });
    assert.equal(resumed.status, "completed");
    assert.equal(calls, 2);
    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get(original.id).filter(event => event.type === "task_resumed").length, 1);
    assert.equal(ledger.get(original.id).filter(event => event.type === "terminal_block").length, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("terminal block from an older revision does not block a resumed revision after restart", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-revision-terminal-restart-"));
  try {
    const p = join(d, "ledger.jsonl");
    const original = { id: "revision-terminal-restart", title: "first revision" };
    let run = await startAutonomousRuntime({
      ledgerPath: p, maxRetries: 0,
      execute: async () => ({ testsPassed: false, acceptancePassed: false, failure: "permanent old failure", retryable: false })
    });
    assert.equal((await run(original)).status, "blocked");

    const corrected = { id: original.id, title: "corrected revision" };
    run = await startAutonomousRuntime({
      ledgerPath: p, maxRetries: 1,
      execute: async () => ({ testsPassed: false, acceptancePassed: false, failure: "temporary new failure", retryable: true })
    });
    assert.equal((await run(corrected)).status, "blocked");

    let calls = 0;
    run = await startAutonomousRuntime({
      ledgerPath: p, maxRetries: 1,
      execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true }; }
    });
    const laterRevision = { id: original.id, title: "corrected revision after restart" };
    const result = await run(laterRevision);
    assert.equal(result.status, "completed");
    assert.equal(calls, 1);
    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get(original.id).filter(event => event.type === "terminal_block").length, 1);
    assert.equal(ledger.get(original.id).filter(event => event.type === "task_resumed").length, 2);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("resumed task revision receives a fresh retry budget while prior attempts remain audited", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-revision-budget-"));
  try {
    const p = join(d, "ledger.jsonl");
    let calls = 0;
    let run = await startAutonomousRuntime({
      ledgerPath: p,
      maxRetries: 0,
      execute: async () => {
        calls++;
        return { testsPassed: false, acceptancePassed: false, failure: "old revision failed" };
      }
    });
    const original = { id: "revision-budget", title: "first revision" };
    assert.equal((await run(original)).status, "blocked");

    run = await startAutonomousRuntime({
      ledgerPath: p,
      maxRetries: 0,
      execute: async task => {
        calls++;
        assert.equal(task.title, "corrected revision");
        return { testsPassed: true, acceptancePassed: true };
      }
    });
    const resumed = await run({ id: original.id, title: "corrected revision" });
    assert.equal(resumed.status, "completed");
    assert.equal(calls, 2);

    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get(original.id).filter(event => event.type === "attempt").length, 2);
    assert.equal(ledger.get(original.id).filter(event => event.type === "task_resumed").length, 1);
  } finally { await rm(d, { recursive: true, force: true }); }
});
