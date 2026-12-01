import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import { open, unlink } from "node:fs/promises";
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

export async function encryptFile(sourcePath, destinationPath, keyBase64) {
  const key = parseKey(keyBase64);
  const { handle: input } = await openRegularInput(sourcePath);
  let output;
  let completed = false;
  try {
    output = await openExclusiveOutput(destinationPath);
    const nonce = randomBytes(NONCE_LENGTH);
    const header = Buffer.concat([MAGIC, nonce]);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(MAGIC);
    await writeAll(output, header, 0);
    const appendTag = new Transform({
      transform(chunk, _encoding, callback) { callback(null, chunk); },
      flush(callback) { callback(null, cipher.getAuthTag()); }
    });
    await pipeline(input.createReadStream({ start: 0 }), cipher, appendTag, output.createWriteStream({ start: HEADER_LENGTH }));
    await syncOutputFile(destinationPath);
    completed = true;
  } finally {
    await input.close().catch(() => {});
    if (output) await output.close().catch(() => {});
    if (!completed) await unlink(destinationPath).catch(() => {});
  }
}

export async function decryptFile(sourcePath, destinationPath, keyBase64) {
  const key = parseKey(keyBase64);
  const { handle: input, info } = await openRegularInput(sourcePath);
  let output;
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
    if (!completed) await unlink(destinationPath).catch(() => {});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, source, destination] = process.argv.slice(2);
  const key = process.env.RIVERCLOUD_BACKUP_ENCRYPTION_KEY || "";
  if (!command || !source || !destination || process.argv.length !== 5 || !["encrypt", "decrypt"].includes(command)) {
    console.error("Usage: node backup-encryption.mjs <encrypt|decrypt> SOURCE DESTINATION");
    process.exitCode = 2;
  } else {
    try { if (command === "encrypt") await encryptFile(source, destination, key); else await decryptFile(source, destination, key); }
    catch (error) { console.error("Backup encryption operation failed:", error.message); process.exitCode = 1; }
  }
}