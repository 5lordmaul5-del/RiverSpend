import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createPersistentLedger } from "../../lib/riverFactory/persistentLedger.mjs";

test("repairs malformed last journal record when no newline", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-torn-tail-"));
  try {
    const p = join(d, "ledger.jsonl");
    await writeFile(p, '{"id":"valid","type":"started"}\n{"id":"broken","type":');
    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get("valid").length, 1);
    assert.equal(ledger.get("broken").length, 0);
    assert.equal((await readFile(p, "utf8")).endsWith("\n"), true);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("repairs malformed final record even if newline was written", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-torn-tail-newline-"));
  try {
    const p = join(d, "ledger.jsonl");
    await writeFile(p, '{"id":"valid","type":"started"}\n{"id":"broken","type":\n');
    const ledger = await createPersistentLedger(p);
    assert.equal(ledger.get("valid").length, 1);
    assert.equal(ledger.get("broken").length, 0);
    assert.equal((await readFile(p, "utf8")).endsWith("\n"), true);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("does not discard corruption before the journal tail", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-torn-tail-middle-"));
  try {
    const p = join(d, "ledger.jsonl");
    await writeFile(p, '{"id":"valid","type":"started"}\ninvalid\n{"id":"later","type":"event"}\n');
    await assert.rejects(createPersistentLedger(p), /corrupt ledger line 2/);
  } finally { await rm(d, { recursive: true, force: true }); }
});

test("normalizes a valid unterminated final record before append and restart", async () => {
  const d = await mkdtemp(join(tmpdir(), "riverfactory-valid-tail-no-newline-"));
  try {
    const p = join(d, "ledger.jsonl");
    await writeFile(p, '{"id":"first","type":"started"}');
    const ledger = await createPersistentLedger(p);
    assert.equal((await readFile(p, "utf8")).endsWith("\\n"), true);
    await ledger.append({ id: "second", type: "attempt" });
    const restarted = await createPersistentLedger(p);
    assert.equal(restarted.get("first").length, 1);
    assert.equal(restarted.get("second").length, 1);
    assert.equal((await readFile(p, "utf8")).split("\\n").filter(Boolean).length, 2);
  } finally { await rm(d, { recursive: true, force: true }); }
});
