import test from "node:test";
import assert from "node:assert/strict";
import {
  RIVER_CONTRACT_VERSION,
  createHealthEnvelope,
  validateHealthEnvelope,
  createCapabilityEnvelope,
  validateCapabilityEnvelope,
  createErrorEnvelope,
  validateErrorEnvelope
} from "../../lib/riverUniverse/contracts.mjs";

const NOW = "2026-12-10T12:00:00.000Z";

test("health envelope is versioned, immutable and validates dependencies", () => {
  const value = createHealthEnvelope({
    serviceId: "river-ai",
    version: "1.0.0",
    status: "degraded",
    checkedAt: NOW,
    dependencies: [{ serviceId: "river-db", status: "healthy" }]
  });
  assert.equal(value.contractVersion, RIVER_CONTRACT_VERSION);
  assert.equal(validateHealthEnvelope(value).valid, true);
  assert.ok(Object.isFrozen(value));
  assert.ok(Object.isFrozen(value.dependencies));
});

test("health contract rejects unknown status and malformed timestamp", () => {
  const result = validateHealthEnvelope({
    contractVersion: RIVER_CONTRACT_VERSION,
    serviceId: "river-ai",
    status: "online",
    version: "1.0",
    checkedAt: "yesterday",
    dependencies: []
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes("invalid_status"));
  assert.ok(result.errors.includes("invalid_checked_at"));
});

test("capability envelope declares supported features and auth schemes", () => {
  const value = createCapabilityEnvelope({
    serviceId: "river-cloud",
    capabilities: ["objects.read", "objects.write", "backup.export"],
    authSchemes: ["bearer", "mtls"]
  });
  assert.equal(validateCapabilityEnvelope(value).valid, true);
  assert.ok(Object.isFrozen(value.capabilities));
});

test("capability contract rejects duplicate or unknown auth schemes", () => {
  const result = validateCapabilityEnvelope({
    contractVersion: RIVER_CONTRACT_VERSION,
    serviceId: "river-cloud",
    capabilities: ["objects.read", "objects.read"],
    authSchemes: ["magic"]
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes("invalid_capabilities"));
  assert.ok(result.errors.includes("invalid_auth_schemes"));
});

test("error envelope is stable and excludes stack or secret fields", () => {
  const value = createErrorEnvelope({
    code: "MODEL_UNAVAILABLE",
    message: "Local inference is temporarily unavailable.",
    retryable: true,
    requestId: "req-123",
    occurredAt: NOW
  });
  assert.equal(validateErrorEnvelope(value).valid, true);
  assert.equal(value.error.retryable, true);
  const unsafe = { ...value, error: { ...value.error, stack: "internal stack" } };
  assert.ok(validateErrorEnvelope(unsafe).errors.includes("unexpected_error_field"));
});

test("error contract rejects invalid identifiers and oversized messages", () => {
  const result = validateErrorEnvelope({
    contractVersion: RIVER_CONTRACT_VERSION,
    error: {
      code: "bad code",
      message: "x".repeat(501),
      retryable: "yes",
      requestId: "",
      occurredAt: NOW
    }
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes("invalid_error_code"));
  assert.ok(result.errors.includes("invalid_error_message"));
  assert.ok(result.errors.includes("invalid_retryable"));
  assert.ok(result.errors.includes("invalid_request_id"));
});
