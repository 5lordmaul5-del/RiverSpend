import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const PREFIX = "rsc_live";
const SECRET_BYTES = 32;
const PREFIX_BYTES = 6;

function digest(value) {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Creates a one-time display token. Persist only keyHash, keyPrefix and metadata.
 * Never log or store the returned plaintext token.
 */
export function createApiKey() {
  const prefix = randomBytes(PREFIX_BYTES).toString("hex");
  const secret = randomBytes(SECRET_BYTES).toString("base64url");
  const token = `${PREFIX}_${prefix}_${secret}`;
  return {
    token,
    keyPrefix: `${PREFIX}_${prefix}`,
    keyHash: digest(token).toString("hex")
  };
}

/** Validates token shape and compares its digest without timing-sensitive string equality. */
export function verifyApiKey(token, storedHash) {
  if (typeof token !== "string" || typeof storedHash !== "string") return false;
  if (token.length > 160 || !/^rsc_live_[a-f0-9]{12}_[A-Za-z0-9_-]{43}$/.test(token)) return false;
  if (!/^[a-f0-9]{64}$/.test(storedHash)) return false;
  const actual = digest(token);
  const expected = Buffer.from(storedHash, "hex");
  return timingSafeEqual(actual, expected);
}

/** Extracts the non-secret lookup prefix; callers must still verify the hash. */
export function getApiKeyPrefix(token) {
  if (typeof token !== "string") return null;
  const match = /^(rsc_live_[a-f0-9]{12})_[A-Za-z0-9_-]{43}$/.exec(token);
  return match?.[1] ?? null;
}
