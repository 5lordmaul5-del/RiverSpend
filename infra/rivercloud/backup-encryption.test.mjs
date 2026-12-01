import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile, stat, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { encryptFile, decryptFile } from "./backup-encryption.mjs";

const safeRestore = path.join(path.dirname(fileURLToPath(import.meta.url)), "scripts", "restore-safe.py");

test("RC-149 streaming encryption roundtrip and authenticated integrity failure cleanup", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc149-encryption-"));
  const key = randomBytes(32).toString("base64");
  try {
    const source = path.join(root, "archive.tar.gz"), encrypted = path.join(root, "archive.tar.gz.enc"), decrypted = path.join(root, "restored.tar.gz");
    await writeFile(source, Buffer.alloc(2 * 1024 * 1024, 0x5a));
    await encryptFile(source, encrypted, key);
    await decryptFile(encrypted, decrypted, key);
    assert.deepEqual(await readFile(decrypted), await readFile(source));
    assert.equal((await stat(encrypted)).mode & 0o077, 0);
    const tampered = path.join(root, "tampered.enc"), failedOutput = path.join(root, "failed.tar.gz");
    const encryptedBytes = await readFile(encrypted); encryptedBytes[17] ^= 1; await writeFile(tampered, encryptedBytes);
    await assert.rejects(() => decryptFile(tampered, failedOutput, key));
    await assert.rejects(() => stat(failedOutput));
    const wrongOutput = path.join(root, "wrong-key.tar.gz");
    await assert.rejects(() => decryptFile(encrypted, wrongOutput, randomBytes(32).toString("base64")));
    await assert.rejects(() => stat(wrongOutput));
    await assert.rejects(() => encryptFile(source, encrypted, key));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("RC-149 encrypted test archive restores safely into a separate temporary directory", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc149-restore-"));
  const key = randomBytes(32).toString("base64");
  try {
    const sourceDir = path.join(root, "source"), archive = path.join(root, "source.tar.gz"), encrypted = path.join(root, "source.tar.gz.enc"), decrypted = path.join(root, "restore.tar.gz"), target = path.join(root, "restored");
    await mkdir(sourceDir);
    await writeFile(path.join(sourceDir, "state.json"), "test-only-state\n");
    const tar = spawnSync("tar", ["-czf", archive, "-C", sourceDir, "."], { encoding: "utf8" }); assert.equal(tar.status, 0, tar.stderr);
    await encryptFile(archive, encrypted, key); await decryptFile(encrypted, decrypted, key);
    const result = spawnSync("python3", [safeRestore, decrypted, target], { encoding: "utf8" }); assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(path.join(target, "state.json"), "utf8"), "test-only-state\n");
  } finally { await rm(root, { recursive: true, force: true }); }
});