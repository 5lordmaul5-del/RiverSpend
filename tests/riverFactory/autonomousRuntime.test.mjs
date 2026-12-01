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
    run = await startAutonomousRuntime({ ledgerPath: p, execute: async () => { calls++; return { testsPassed: true, acceptancePassed: true, evidence: ["verified"] }; }, maxRetries: 0 });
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
