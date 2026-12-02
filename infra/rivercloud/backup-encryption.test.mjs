import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile, stat, mkdir, chmod, readdir, link, open, rename } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { addJob, transactState } from "./rc11-state.mjs";
import { fileURLToPath } from "node:url";
import { encryptFile, decryptFile, decryptOpenedFile, encryptTarDirectory, publishBackupPair, syncDirectoryPath } from "./backup-encryption.mjs";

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
    await addJob(path.join(source, "state.json"), { id: "backup-test", payload: "test-only-backup-state" });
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
    const restoredState = JSON.parse(await readFile(path.join(target, "state.json"), "utf8"));
    assert.equal(restoredState.jobs[0].id, "backup-test");
    assert.equal(restoredState.jobs[0].payload, "test-only-backup-state");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("RC-175 backup waits for an active RC-11 writer and archives the committed state", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc175-snapshot-lock-"));
  const key = randomBytes(32).toString("base64");
  let releaseWriter;
  let writerPromise;
  let child;
  try {
    const source = path.join(root, "data");
    const backupDir = path.join(root, "backups");
    const stateFile = path.join(source, "state.json");
    await mkdir(source, { mode: 0o700 });
    await chmod(source, 0o700);
    await mkdir(backupDir, { mode: 0o700 });
    await chmod(backupDir, 0o700);
    await addJob(stateFile, { id: "before-backup" });
    let markWriterStarted;
    const writerStarted = new Promise(resolve => { markWriterStarted = resolve; });
    const writerGate = new Promise(resolve => { releaseWriter = resolve; });
    writerPromise = transactState(stateFile, async state => {
      state.jobs.push({ id: "during-backup", state: "pending" });
      state.events.push({ event: "writer_commit_pending" });
      markWriterStarted();
      await writerGate;
    });
    await writerStarted;
    child = spawn("sh", [backupScript], {
      env: { ...process.env, RIVERCLOUD_DATA_DIR: source, RIVERCLOUD_BACKUP_DIR: backupDir, RIVERCLOUD_BACKUP_ENCRYPTION_KEY: key },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "", stderr = "";
    child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    const backupResult = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", code => resolve({ code, stdout, stderr }));
    });
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.equal(child.exitCode, null, "backup must wait while the RC-11 writer owns state.json.lock");
    assert.equal((await readdir(backupDir)).filter(name => name.endsWith(".tar.gz.enc")).length, 0,
      "backup must not publish an archive before the writer commits");
    releaseWriter();
    await writerPromise;
    const result = await backupResult;
    assert.equal(result.code, 0, result.stderr);
    const archiveName = (await readdir(backupDir)).find(name => name.endsWith(".tar.gz.enc"));
    assert.ok(archiveName);
    const decrypted = path.join(root, "snapshot.tar.gz");
    await decryptFile(path.join(backupDir, archiveName), decrypted, key);
    const target = path.join(root, "restored");
    const restored = spawnSync("python3", [safeRestore, decrypted, target], { encoding: "utf8" });
    assert.equal(restored.status, 0, restored.stderr);
    const snapshot = JSON.parse(await readFile(path.join(target, "state.json"), "utf8"));
    assert.deepEqual(snapshot.jobs.map(job => job.id).sort(), ["before-backup", "during-backup"]);
    assert.equal(snapshot.events.some(event => event.event === "writer_commit_pending"), true);
  } finally {
    releaseWriter?.();
    if (child && child.exitCode === null) child.kill("SIGTERM");
    await writerPromise?.catch(() => {});
    await rm(root, { recursive: true, force: true });
  }
});

test("RC-175 backup rejects stale transaction temporary files after acquiring the state lock", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc175-stale-marker-"));
  const key = randomBytes(32).toString("base64");
  try {
    const source = path.join(root, "data");
    const backupDir = path.join(root, "backups");
    await mkdir(source, { mode: 0o700 }); await chmod(source, 0o700);
    await mkdir(backupDir, { mode: 0o700 }); await chmod(backupDir, 0o700);
    await addJob(path.join(source, "state.json"), { id: "stale-marker-test" });
    await writeFile(path.join(source, "state.json.tmp-stale"), "incomplete");
    const result = spawnSync("sh", [backupScript], {
      encoding: "utf8",
      env: { ...process.env, RIVERCLOUD_DATA_DIR: source, RIVERCLOUD_BACKUP_DIR: backupDir, RIVERCLOUD_BACKUP_ENCRYPTION_KEY: key }
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /backup_transaction_artifact_present/);
    assert.equal((await readdir(backupDir)).some(name => name.endsWith(".tar.gz.enc")), false);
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


test("RC-176 publishes the checksum marker before the encrypted archive and fsyncs each publication", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc176-publish-order-"));
  try {
    const backupDir = path.join(root, "backups");
    await mkdir(backupDir, { mode: 0o700 });
    await chmod(backupDir, 0o700);
    const temporaryArchive = path.join(backupDir, ".archive.tmp");
    const temporaryChecksum = path.join(backupDir, ".checksum.tmp");
    const archive = path.join(backupDir, "snapshot.tar.gz.enc");
    const checksum = archive + ".sha256";
    const payload = Buffer.from("test-only-ciphertext");
    const digest = createHash("sha256").update(payload).digest("hex");
    await writeFile(temporaryArchive, payload, { mode: 0o600 });
    await writeFile(temporaryChecksum, `${digest}  ${path.basename(archive)}\n`, { mode: 0o600 });
    const operations = [];
    await publishBackupPair(temporaryArchive, archive, temporaryChecksum, checksum, backupDir, {
      linkFile: async (source, destination) => {
        operations.push(path.basename(destination));
        return link(source, destination);
      },
      syncDirectory: async directory => {
        operations.push("fsync-directory");
        return syncDirectoryPath(directory);
      }
    });
    assert.deepEqual(operations, [path.basename(checksum), "fsync-directory", path.basename(archive), "fsync-directory", "fsync-directory"]);
    assert.deepEqual(await readFile(archive), payload);
    assert.equal(await readFile(checksum, "utf8"), `${digest}  ${path.basename(archive)}\n`);
    assert.deepEqual((await readdir(backupDir)).sort(), [path.basename(archive), path.basename(checksum)].sort());
    await assert.rejects(() => stat(temporaryArchive));
    await assert.rejects(() => stat(temporaryChecksum));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("RC-176 failed archive publication removes only its newly linked checksum marker", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc176-publish-interrupted-"));
  try {
    const backupDir = path.join(root, "backups");
    await mkdir(backupDir, { mode: 0o700 });
    await chmod(backupDir, 0o700);
    const temporaryArchive = path.join(backupDir, ".archive.tmp");
    const temporaryChecksum = path.join(backupDir, ".checksum.tmp");
    const archive = path.join(backupDir, "snapshot.tar.gz.enc");
    const checksum = archive + ".sha256";
    await writeFile(temporaryArchive, "test-only-ciphertext", { mode: 0o600 });
    await writeFile(temporaryChecksum, "test-only-checksum", { mode: 0o600 });
    await assert.rejects(() => publishBackupPair(
      temporaryArchive, archive, temporaryChecksum, checksum, backupDir,
      { linkFile: async (source, destination) => {
        if (destination === archive) {
          const error = new Error("simulated archive link interruption");
          error.code = "EIO";
          throw error;
        }
        return link(source, destination);
      } }
    ), /simulated archive link interruption/);
    await assert.rejects(() => stat(archive));
    await assert.rejects(() => stat(checksum));
    assert.equal(await readFile(temporaryArchive, "utf8"), "test-only-ciphertext");
    assert.equal(await readFile(temporaryChecksum, "utf8"), "test-only-checksum");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("RC-176 existing archive is never overwritten and its checksum marker is rolled back", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc176-publish-no-clobber-"));
  try {
    const backupDir = path.join(root, "backups");
    await mkdir(backupDir, { mode: 0o700 });
    await chmod(backupDir, 0o700);
    const temporaryArchive = path.join(backupDir, ".archive.tmp");
    const temporaryChecksum = path.join(backupDir, ".checksum.tmp");
    const archive = path.join(backupDir, "snapshot.tar.gz.enc");
    const checksum = archive + ".sha256";
    await writeFile(archive, "pre-existing-archive", { mode: 0o600 });
    await writeFile(temporaryArchive, "new-ciphertext", { mode: 0o600 });
    await writeFile(temporaryChecksum, "new-checksum", { mode: 0o600 });
    await assert.rejects(() => publishBackupPair(temporaryArchive, archive, temporaryChecksum, checksum, backupDir), { code: "EEXIST" });
    assert.equal(await readFile(archive, "utf8"), "pre-existing-archive");
    await assert.rejects(() => stat(checksum));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("RC-176 reports uncertain durability without deleting a pair after archive publication", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc176-publish-durability-"));
  try {
    const backupDir = path.join(root, "backups");
    await mkdir(backupDir, { mode: 0o700 });
    await chmod(backupDir, 0o700);
    const temporaryArchive = path.join(backupDir, ".archive.tmp");
    const temporaryChecksum = path.join(backupDir, ".checksum.tmp");
    const archive = path.join(backupDir, "snapshot.tar.gz.enc");
    const checksum = archive + ".sha256";
    await writeFile(temporaryArchive, "test-only-ciphertext", { mode: 0o600 });
    await writeFile(temporaryChecksum, "test-only-checksum", { mode: 0o600 });
    let syncCount = 0;
    await assert.rejects(() => publishBackupPair(
      temporaryArchive, archive, temporaryChecksum, checksum, backupDir,
      { syncDirectory: async directory => {
        syncCount += 1;
        if (syncCount === 2) throw new Error("simulated directory fsync failure");
        return syncDirectoryPath(directory);
      } }
    ), { code: "backup_publication_durability_uncertain" });
    assert.equal(await readFile(archive, "utf8"), "test-only-ciphertext");
    assert.equal(await readFile(checksum, "utf8"), "test-only-checksum");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("RC-177 encrypted restore verifies SHA-256 and decrypts through the same opened archive handle", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc177-verified-decrypt-"));
  const key = randomBytes(32).toString("base64");
  try {
    const source = path.join(root, "source.bin");
    const archive = path.join(root, "snapshot.tar.gz.enc");
    const sidecar = archive + ".sha256";
    const output = path.join(root, "restored.tar.gz");
    const payload = Buffer.from("RC-177 authenticated restore payload");
    await writeFile(source, payload);
    await encryptFile(source, archive, key);
    const digest = createHash("sha256").update(await readFile(archive)).digest("hex");
    await writeFile(sidecar, `${digest}  ${path.basename(archive)}\\n`, { mode: 0o600 });
    await decryptFile(archive, output, key, { checksumPath: sidecar });
    assert.deepEqual(await readFile(output), payload);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("RC-177 encrypted restore rejects a mismatched checksum before publishing plaintext", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc177-checksum-reject-"));
  const key = randomBytes(32).toString("base64");
  try {
    const source = path.join(root, "source.bin");
    const archive = path.join(root, "snapshot.tar.gz.enc");
    const sidecar = archive + ".sha256";
    const output = path.join(root, "restored.tar.gz");
    await writeFile(source, "test-only payload");
    await encryptFile(source, archive, key);
    const digest = createHash("sha256").update(await readFile(archive)).digest("hex");
    const wrong = (digest[0] === "0" ? "1" : "0") + digest.slice(1);
    await writeFile(sidecar, `${wrong}  ${path.basename(archive)}\\n`, { mode: 0o600 });
    await assert.rejects(() => decryptFile(archive, output, key, { checksumPath: sidecar }), /backup_checksum_verification_failed/);
    await assert.rejects(() => stat(output));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("RC-177 archive path replacement after open cannot switch the bytes being verified or decrypted", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc177-path-replacement-"));
  const key = randomBytes(32).toString("base64");
  let opened;
  try {
    const source = path.join(root, "source.bin");
    const archive = path.join(root, "snapshot.tar.gz.enc");
    const held = archive + ".opened";
    const sidecar = archive + ".sha256";
    const output = path.join(root, "restored.tar.gz");
    const payload = Buffer.from("original opened inode");
    await writeFile(source, payload);
    await encryptFile(source, archive, key);
    const digest = createHash("sha256").update(await readFile(archive)).digest("hex");
    await writeFile(sidecar, `${digest}  ${path.basename(archive)}\\n`, { mode: 0o600 });
    opened = await open(archive, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    await rename(archive, held);
    await writeFile(archive, "replacement at the old path", { mode: 0o600 });
    await decryptOpenedFile(opened, archive, output, key, sidecar);
    assert.deepEqual(await readFile(output), payload);
    assert.equal(await readFile(archive, "utf8"), "replacement at the old path");
  } finally {
    await opened?.close().catch(() => {});
    await rm(root, { recursive: true, force: true });
  }
});

test("RC-177 authenticated encryption rejects a modified tag even when its checksum is updated", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "rc177-gcm-tag-"));
  const key = randomBytes(32).toString("base64");
  try {
    const source = path.join(root, "source.bin");
    const archive = path.join(root, "tampered.tar.gz.enc");
    const sidecar = archive + ".sha256";
    const output = path.join(root, "restored.tar.gz");
    await writeFile(source, "test-only authenticated content");
    await encryptFile(source, archive, key);
    const bytes = await readFile(archive);
    bytes[bytes.length - 1] ^= 1;
    await writeFile(archive, bytes, { mode: 0o600 });
    const digest = createHash("sha256").update(bytes).digest("hex");
    await writeFile(sidecar, `${digest}  ${path.basename(archive)}\\n`, { mode: 0o600 });
    await assert.rejects(() => decryptFile(archive, output, key, { checksumPath: sidecar }));
    await assert.rejects(() => stat(output));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
