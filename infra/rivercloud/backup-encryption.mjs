import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import { lstat, open, readdir, unlink, link } from "node:fs/promises";
import { readState, withStateExclusiveLock } from "./rc11-state.mjs";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { Readable, Transform } from "node:stream";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MAGIC = Buffer.from("RCB1", "ascii");
const NONCE_LENGTH = 12;
const TAG_LENGTH = 16;
const HEADER_LENGTH = MAGIC.length + NONCE_LENGTH;
const OPEN_NOFOLLOW = fsConstants.O_NOFOLLOW || 0;

function parseKey(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(value)) throw new Error("backup_key_must_be_32_byte_base64");
  const key = Buffer.from(value, "base64");
  if (key.length !== 32 || key.toString("base64") !== value) throw new Error("backup_key_must_be_32_byte_base64");
  return key;
}

async function writeAll(handle, buffer, position) {
  let offset = 0;
  while (offset < buffer.length) {
    const result = await handle.write(buffer, offset, buffer.length - offset, position + offset);
    if (!result.bytesWritten) throw new Error("backup_file_write_failed");
    offset += result.bytesWritten;
  }
}

async function openRegularInput(filePath) {
  const handle = await open(filePath, fsConstants.O_RDONLY | OPEN_NOFOLLOW);
  const info = await handle.stat();
  if (!info.isFile()) { await handle.close(); throw new Error("backup_input_must_be_regular_file"); }
  return { handle, info };
}

async function openExclusiveOutput(filePath) {
  return open(filePath, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL | OPEN_NOFOLLOW, 0o600);
}

async function syncOutputFile(filePath) {
  const handle = await open(filePath, fsConstants.O_RDONLY | OPEN_NOFOLLOW);
  try { await handle.sync(); } finally { await handle.close(); }
}

async function syncPrivateRegularFile(filePath) {
  if (typeof fsConstants.O_NOFOLLOW !== "number") throw new Error("backup_safe_publish_unavailable");
  const before = await lstat(filePath);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1) {
    throw new Error("backup_publish_input_must_be_private_regular_file");
  }
  if (typeof process.getuid === "function" && before.uid !== process.getuid()) {
    throw new Error("backup_publish_input_owner_mismatch");
  }
  if ((before.mode & 0o077) !== 0) throw new Error("backup_publish_input_permissions_unsafe");
  const handle = await open(filePath, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
  try {
    const after = await handle.stat();
    if (!after.isFile() || after.dev !== before.dev || after.ino !== before.ino) {
      throw new Error("backup_publish_input_changed");
    }
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export async function syncDirectoryPath(directoryPath) {
  if (typeof fsConstants.O_NOFOLLOW !== "number" || typeof fsConstants.O_DIRECTORY !== "number") {
    throw new Error("backup_safe_directory_sync_unavailable");
  }
  const before = await lstat(directoryPath);
  if (!before.isDirectory() || before.isSymbolicLink()) throw new Error("backup_publish_directory_not_regular");
  if (typeof process.getuid === "function" && before.uid !== process.getuid()) {
    throw new Error("backup_publish_directory_owner_mismatch");
  }
  if ((before.mode & 0o077) !== 0 || (before.mode & 0o700) !== 0o700) {
    throw new Error("backup_publish_directory_permissions_unsafe");
  }
  const handle = await open(directoryPath, fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW);
  try {
    const after = await handle.stat();
    if (!after.isDirectory() || after.dev !== before.dev || after.ino !== before.ino) {
      throw new Error("backup_publish_directory_changed");
    }
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export async function publishBackupPair(
  temporaryArchivePath,
  archivePath,
  temporaryChecksumPath,
  checksumPath,
  backupDirectoryPath,
  { linkFile = link, syncDirectory = syncDirectoryPath } = {}
) {
  const directory = path.resolve(backupDirectoryPath);
  const paths = [temporaryArchivePath, archivePath, temporaryChecksumPath, checksumPath];
  if (paths.some(value => typeof value !== "string" || !path.isAbsolute(value) || path.dirname(path.resolve(value)) !== directory)) {
    throw new Error("backup_publish_paths_must_share_directory");
  }
  const temporaryArchive = path.resolve(temporaryArchivePath);
  const archive = path.resolve(archivePath);
  const temporaryChecksum = path.resolve(temporaryChecksumPath);
  const checksum = path.resolve(checksumPath);
  if (temporaryArchive === archive || temporaryChecksum === checksum ||
      temporaryArchive === temporaryChecksum || archive === checksum || checksum !== archive + ".sha256") {
    throw new Error("backup_publish_paths_invalid");
  }
  if (typeof linkFile !== "function" || typeof syncDirectory !== "function") {
    throw new Error("backup_publish_operations_invalid");
  }

  await syncPrivateRegularFile(temporaryArchive);
  await syncPrivateRegularFile(temporaryChecksum);

  let sidecarPublished = false;
  let archivePublished = false;
  try {
    // The sidecar is visible first. Restore refuses an archive without this marker.
    // The archive hard link is the final commit marker and is never allowed to overwrite.
    await linkFile(temporaryChecksum, checksum);
    sidecarPublished = true;
    await syncDirectory(directory);
    await linkFile(temporaryArchive, archive);
    archivePublished = true;
    await syncDirectory(directory);
  } catch (cause) {
    if (sidecarPublished && !archivePublished) {
      await unlink(checksum).catch(() => {});
      await syncDirectory(directory).catch(() => {});
    }
    if (archivePublished) {
      const error = new Error("backup_publication_durability_uncertain", { cause });
      error.code = "backup_publication_durability_uncertain";
      throw error;
    }
    throw cause;
  }

  const cleanup = await Promise.allSettled([unlink(temporaryChecksum), unlink(temporaryArchive)]);
  const failedCleanup = cleanup.find(result => result.status === "rejected");
  if (failedCleanup) {
    const error = new Error("backup_publication_cleanup_failed", { cause: failedCleanup.reason });
    error.code = "backup_publication_cleanup_failed";
    throw error;
  }
  await syncDirectory(directory);
  return { archivePath: archive, checksumPath: checksum };
}

async function encryptReadable(readable, destinationPath, key) {
  let output;
  let outputCreated = false;
  let completed = false;
  try {
    output = await openExclusiveOutput(destinationPath);
    outputCreated = true;
    const nonce = randomBytes(NONCE_LENGTH);
    const header = Buffer.concat([MAGIC, nonce]);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(MAGIC);
    await writeAll(output, header, 0);
    const appendTag = new Transform({
      transform(chunk, _encoding, callback) { callback(null, chunk); },
      flush(callback) { callback(null, cipher.getAuthTag()); }
    });
    await pipeline(readable, cipher, appendTag, output.createWriteStream({ start: HEADER_LENGTH }));
    await syncOutputFile(destinationPath);
    completed = true;
  } finally {
    if (output) await output.close().catch(() => {});
    // Never remove a pre-existing destination when O_EXCL correctly rejects an overwrite.
    if (outputCreated && !completed) await unlink(destinationPath).catch(() => {});
  }
}

function waitForTar(child) {
  return new Promise((resolve, reject) => {
    let settled = false;
    child.once("error", () => {
      if (settled) return;
      settled = true;
      reject(new Error("backup_tar_start_failed"));
    });
    child.once("close", code => {
      if (settled) return;
      settled = true;
      if (code === 0) resolve();
      else reject(new Error("backup_tar_failed"));
    });
  });
}

export async function encryptFile(sourcePath, destinationPath, keyBase64) {
  const key = parseKey(keyBase64);
  const { handle: input } = await openRegularInput(sourcePath);
  try {
    await encryptReadable(input.createReadStream({ start: 0 }), destinationPath, key);
  } finally {
    await input.close().catch(() => {});
  }
}

export async function encryptTarDirectory(sourceDirectory, destinationPath, keyBase64) {
  const key = parseKey(keyBase64);
  if (typeof sourceDirectory !== "string" || !path.isAbsolute(sourceDirectory) || sourceDirectory.includes("\0")) {
    throw new Error("backup_source_directory_must_be_absolute");
  }
  // tar writes only to stdout; plaintext archive bytes are never stored in a temporary file.
  const child = spawn("tar", [
    "--exclude=*.lock",
    "--exclude=*.tmp-*",
    "-czf", "-",
    "-C", sourceDirectory,
    "."
  ], { stdio: ["ignore", "pipe", "pipe"], shell: false });
  child.stderr.on("data", () => {});
  const exited = waitForTar(child);
  // Attach a rejection handler immediately: a fast tar failure may precede the first await.
  void exited.catch(() => {});
  let tarBytes = 0;
  const tarOutput = new Transform({
    transform(chunk, _encoding, callback) {
      tarBytes += chunk.length;
      callback(null, chunk);
    }
  });
  // Buffer the child output immediately while the destination is opened asynchronously.
  // This prevents fast tar processes from losing their first chunks before pipeline attaches.
  tarOutput.on("error", () => {});
  child.stdout.on("error", error => tarOutput.destroy(error));
  child.stdout.pipe(tarOutput);
  let encrypted = false;
  try {
    await encryptReadable(tarOutput, destinationPath, key);
    encrypted = true;
    await exited;
    if (tarBytes === 0) throw new Error("backup_tar_empty");
  } catch (error) {
    child.kill("SIGTERM");
    await exited.catch(() => {});
    if (encrypted) await unlink(destinationPath).catch(() => {});
    throw error;
  }
}

async function assertSnapshotDirectorySafe(sourceDirectory,stateLockPath){
 const root=await lstat(sourceDirectory);
 if(!root.isDirectory()||root.isSymbolicLink())throw new Error("backup_source_directory_not_regular");
 async function walk(directory){
  for(const entry of await readdir(directory,{withFileTypes:true})){
   const full=path.join(directory,entry.name);
   const info=await lstat(full);
   if(info.isSymbolicLink())throw new Error("backup_source_symlink_unsupported");
   if(full!==stateLockPath&&(entry.name.endsWith(".lock")||entry.name.includes(".tmp-"))){
    throw new Error("backup_transaction_artifact_present");
   }
   if(info.isDirectory()){await walk(full);continue;}
   if(!info.isFile())throw new Error("backup_source_special_file_unsupported");
   if(full!==stateLockPath&&info.nlink>1)throw new Error("backup_source_hardlink_unsupported");
  }
 }
 await walk(sourceDirectory);
}
export async function encryptTarDirectorySnapshot(sourceDirectory,destinationPath,keyBase64,stateFile){
 if(typeof sourceDirectory!=="string"||!path.isAbsolute(sourceDirectory)||
    typeof stateFile!=="string"||!path.isAbsolute(stateFile))throw new Error("backup_snapshot_paths_must_be_absolute");
 const source=path.resolve(sourceDirectory),statePath=path.resolve(stateFile);
 if(path.dirname(statePath)!==source||["",".",".."].includes(path.basename(statePath))){
  throw new Error("backup_state_file_must_be_direct_child");
 }
 const stateLockPath=statePath+".lock";
 return withStateExclusiveLock(statePath,async()=>{
  await readState(statePath);
  await assertSnapshotDirectorySafe(source,stateLockPath);
  return encryptTarDirectory(source,destinationPath,keyBase64);
 },{lockTimeoutMs:10000});
}

export async function decryptFile(sourcePath, destinationPath, keyBase64) {
  const key = parseKey(keyBase64);
  const { handle: input, info } = await openRegularInput(sourcePath);
  let output;
  let outputCreated = false;
  let completed = false;
  try {
    if (info.size < HEADER_LENGTH + TAG_LENGTH) throw new Error("encrypted_backup_format_invalid");
    const header = Buffer.alloc(HEADER_LENGTH);
    const headerRead = await input.read(header, 0, header.length, 0);
    if (headerRead.bytesRead !== header.length || !header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("encrypted_backup_format_invalid");
    const tag = Buffer.alloc(TAG_LENGTH);
    const tagRead = await input.read(tag, 0, tag.length, info.size - TAG_LENGTH);
    if (tagRead.bytesRead !== tag.length) throw new Error("encrypted_backup_format_invalid");
    const nonce = header.subarray(MAGIC.length);
    const decipher = createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAAD(MAGIC);
    decipher.setAuthTag(tag);
    output = await openExclusiveOutput(destinationPath);
    outputCreated = true;
    const ciphertextLength = info.size - HEADER_LENGTH - TAG_LENGTH;
    const inputStream = ciphertextLength > 0
      ? input.createReadStream({ start: HEADER_LENGTH, end: info.size - TAG_LENGTH - 1 })
      : Readable.from([]);
    await pipeline(inputStream, decipher, output.createWriteStream({ start: 0 }));
    await syncOutputFile(destinationPath);
    completed = true;
  } finally {
    await input.close().catch(() => {});
    if (output) await output.close().catch(() => {});
    // A failed decrypt may remove only the output file created by this invocation.
    if (outputCreated && !completed) await unlink(destinationPath).catch(() => {});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [command, ...params] = args;
  const key = process.env.RIVERCLOUD_BACKUP_ENCRYPTION_KEY || "";
  const expectedArgs = command === "encrypt-tar-snapshot" ? 4 : command === "publish-pair" ? 6 : 3;
  if (!command || args.length !== expectedArgs ||
      !["encrypt", "decrypt", "encrypt-tar-snapshot", "publish-pair"].includes(command)) {
    console.error("Usage: node backup-encryption.mjs <encrypt|decrypt> SOURCE DESTINATION");
    console.error("   or: node backup-encryption.mjs encrypt-tar-snapshot SOURCE DESTINATION STATE_FILE");
    console.error("   or: node backup-encryption.mjs publish-pair TEMP_ARCHIVE ARCHIVE TEMP_CHECKSUM CHECKSUM BACKUP_DIR");
    process.exitCode = 2;
  } else {
    try {
      if (command === "encrypt") await encryptFile(params[0], params[1], key);
      else if (command === "decrypt") await decryptFile(params[0], params[1], key);
      else if (command === "encrypt-tar-snapshot") await encryptTarDirectorySnapshot(params[0], params[1], key, params[2]);
      else await publishBackupPair(...params);
    } catch (error) {
      console.error("Backup encryption operation failed:", error.message);
      process.exitCode = 1;
    }
  }
}
