import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile, stat, mkdir, chmod, readdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { encryptFile, decryptFile, encryptTarDirectory } from "./backup-encryption.mjs";

const scriptDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "scripts");
const safeRestore = path.join(scriptDir, "restore-safe.py");
const backupScript = path.join(scriptDir, "backup.sh");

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
    const originalEncrypted = await readFile(encrypted);
    await assert.rejects(() => encryptFile(source, encrypted, key));
    assert.deepEqual(await readFile(encrypted), originalEncrypted);
    const preservedOutput = path.join(root, "preserved-output.tar.gz");
    await writeFile(preservedOutput, "keep-existing-output");
    await assert.rejects(() => decryptFile(encrypted, preservedOutput, key));
    assert.equal(await readFile(preservedOutput, "utf8"), "keep-existing-output");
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

test("RC-174 backup command streams tar directly into AES-GCM without a plaintext archive on disk", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc174-backup-"));
  const key = randomBytes(32).toString("base64");
  try {
    const source = path.join(root, "data");
    const backupDir = path.join(root, "backups");
    await mkdir(source, { mode: 0o700 });
    await chmod(source, 0o700);
    await mkdir(backupDir, { mode: 0o700 });
    await chmod(backupDir, 0o700);
    await writeFile(path.join(source, "state.json"), "test-only-backup-state\n");
    const result = spawnSync("sh", [backupScript], {
      encoding: "utf8",
      env: {
        ...process.env,
        RIVERCLOUD_DATA_DIR: source,
        RIVERCLOUD_BACKUP_DIR: backupDir,
        RIVERCLOUD_BACKUP_ENCRYPTION_KEY: key
      }
    });
    assert.equal(result.status, 0, result.stderr);
    const entries = await readdir(backupDir);
    const archives = entries.filter(name => name.endsWith(".tar.gz.enc"));
    assert.equal(archives.length, 1);
    assert.deepEqual(entries.sort(), [archives[0], archives[0] + ".sha256"].sort());
    assert.equal((await stat(path.join(backupDir, archives[0]))).mode & 0o077, 0);
    const decrypted = path.join(root, "restored.tar.gz");
    await decryptFile(path.join(backupDir, archives[0]), decrypted, key);
    const target = path.join(root, "restored");
    const restored = spawnSync("python3", [safeRestore, decrypted, target], { encoding: "utf8" });
    assert.equal(restored.status, 0, restored.stderr);
    assert.equal(await readFile(path.join(target, "state.json"), "utf8"), "test-only-backup-state\n");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("RC-174 tar producer failure removes partial ciphertext and never deletes an existing destination", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc174-tar-failure-"));
  const key = randomBytes(32).toString("base64");
  try {
    const missing = path.join(root, "missing-source");
    const partial = path.join(root, "partial.enc");
    await assert.rejects(() => encryptTarDirectory(missing, partial, key), /backup_tar_(?:failed|empty)/);
    await assert.rejects(() => stat(partial));
    const existing = path.join(root, "existing.enc");
    await writeFile(existing, "preserve-existing-file");
    await assert.rejects(() => encryptTarDirectory(missing, existing, key));
    assert.equal(await readFile(existing, "utf8"), "preserve-existing-file");
  } finally { await rm(root, { recursive: true, force: true }); }
});
