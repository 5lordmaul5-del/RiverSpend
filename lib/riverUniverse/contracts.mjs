export const RIVER_CONTRACT_VERSION = "1.0.0";

const SERVICE_ID = /^[a-z][a-z0-9-]{1,39}$/;
const STATUS = new Set(["healthy", "degraded", "unavailable"]);
const AUTH_SCHEMES = new Set(["none", "bearer", "session", "mtls"]);
const ERROR_CODE = /^[A-Z][A-Z0-9_]{1,63}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function isIsoUtc(value) {
  if (typeof value !== "string" || !ISO_UTC.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

function isServiceId(value) {
  return typeof value === "string" && SERVICE_ID.test(value);
}

export function createHealthEnvelope({
  serviceId,
  status = "healthy",
  version,
  dependencies = [],
  checkedAt = new Date().toISOString()
}) {
  const envelope = {
    contractVersion: RIVER_CONTRACT_VERSION,
    serviceId,
    status,
    version,
    checkedAt,
    dependencies: dependencies.map(item => ({ serviceId: item.serviceId, status: item.status }))
  };
  const result = validateHealthEnvelope(envelope);
  if (!result.valid) throw new TypeError(`invalid health envelope: ${result.errors.join(", ")}`);
  return Object.freeze({ ...envelope, dependencies: Object.freeze(envelope.dependencies.map(Object.freeze)) });
}

export function validateHealthEnvelope(value) {
  const errors = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) return { valid: false, errors: ["envelope_must_be_object"] };
  if (value.contractVersion !== RIVER_CONTRACT_VERSION) errors.push("invalid_contract_version");
  if (!isServiceId(value.serviceId)) errors.push("invalid_service_id");
  if (!STATUS.has(value.status)) errors.push("invalid_status");
  if (typeof value.version !== "string" || !value.version.trim() || value.version.length > 64) errors.push("invalid_version");
  if (!isIsoUtc(value.checkedAt)) errors.push("invalid_checked_at");
  if (!Array.isArray(value.dependencies)) errors.push("invalid_dependencies");
  else value.dependencies.forEach((item, index) => {
    if (!item || typeof item !== "object" || !isServiceId(item.serviceId)) errors.push(`invalid_dependency_service_id:${index}`);
    if (!item || !STATUS.has(item.status)) errors.push(`invalid_dependency_status:${index}`);
  });
  return { valid: errors.length === 0, errors };
}

export function createCapabilityEnvelope({
  serviceId,
  capabilities = [],
  authSchemes = ["bearer"]
}) {
  const envelope = {
    contractVersion: RIVER_CONTRACT_VERSION,
    serviceId,
    capabilities: [...capabilities],
    authSchemes: [...authSchemes]
  };
  const result = validateCapabilityEnvelope(envelope);
  if (!result.valid) throw new TypeError(`invalid capability envelope: ${result.errors.join(", ")}`);
  return Object.freeze({ ...envelope, capabilities: Object.freeze(envelope.capabilities), authSchemes: Object.freeze(envelope.authSchemes) });
}

export function validateCapabilityEnvelope(value) {
  const errors = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) return { valid: false, errors: ["envelope_must_be_object"] };
  if (value.contractVersion !== RIVER_CONTRACT_VERSION) errors.push("invalid_contract_version");
  if (!isServiceId(value.serviceId)) errors.push("invalid_service_id");
  if (!Array.isArray(value.capabilities) || value.capabilities.some(item => typeof item !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(item)) || new Set(value.capabilities).size !== value.capabilities.length) errors.push("invalid_capabilities");
  if (!Array.isArray(value.authSchemes) || value.authSchemes.length === 0 || value.authSchemes.some(item => !AUTH_SCHEMES.has(item)) || new Set(value.authSchemes).size !== value.authSchemes.length) errors.push("invalid_auth_schemes");
  return { valid: errors.length === 0, errors };
}

export function createErrorEnvelope({
  code,
  message,
  retryable = false,
  requestId,
  occurredAt = new Date().toISOString()
}) {
  const envelope = {
    contractVersion: RIVER_CONTRACT_VERSION,
    error: { code, message, retryable, requestId, occurredAt }
  };
  const result = validateErrorEnvelope(envelope);
  if (!result.valid) throw new TypeError(`invalid error envelope: ${result.errors.join(", ")}`);
  return Object.freeze({ ...envelope, error: Object.freeze({ ...envelope.error }) });
}

export function validateErrorEnvelope(value) {
  const errors = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) return { valid: false, errors: ["envelope_must_be_object"] };
  if (value.contractVersion !== RIVER_CONTRACT_VERSION) errors.push("invalid_contract_version");
  const error = value.error;
  if (!error || typeof error !== "object" || Array.isArray(error)) return { valid: false, errors: [...errors, "invalid_error_object"] };
  if (typeof error.code !== "string" || !ERROR_CODE.test(error.code)) errors.push("invalid_error_code");
  if (typeof error.message !== "string" || !error.message.trim() || error.message.length > 500) errors.push("invalid_error_message");
  if (typeof error.retryable !== "boolean") errors.push("invalid_retryable");
  if (typeof error.requestId !== "string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(error.requestId)) errors.push("invalid_request_id");
  if (!isIsoUtc(error.occurredAt)) errors.push("invalid_occurred_at");
  // Deliberately reject arbitrary extra fields: stack traces, tokens and internal diagnostics
  // must never become part of the public error contract.
  if (Object.keys(error).some(key => !["code", "message", "retryable", "requestId", "occurredAt"].includes(key))) errors.push("unexpected_error_field");
  return { valid: errors.length === 0, errors };
}
