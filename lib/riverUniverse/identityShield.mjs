const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SERVICE_ID = /^[a-z][a-z0-9-]{1,39}$/;
const SCOPE = /^[a-z][a-z0-9._-]{0,63}$/;
const DECISIONS = new Set(["allow", "deny"]);

function safeId(value) {
  return typeof value === "string" && ID.test(value);
}

function safeServiceId(value) {
  return typeof value === "string" && SERVICE_ID.test(value);
}

function safeScope(value) {
  return typeof value === "string" && SCOPE.test(value);
}

export function validatePrincipal(principal) {
  const errors = [];
  if (!principal || typeof principal !== "object" || Array.isArray(principal)) {
    return { valid: false, errors: ["principal_must_be_object"] };
  }
  if (!safeId(principal.subject)) errors.push("invalid_subject");
  if (!safeServiceId(principal.issuer)) errors.push("invalid_issuer");
  if (!Array.isArray(principal.scopes) || principal.scopes.some(scope => !safeScope(scope)) || new Set(principal.scopes).size !== principal.scopes.length) {
    errors.push("invalid_scopes");
  }
  if (typeof principal.authenticatedAt !== "string" || !Number.isFinite(Date.parse(principal.authenticatedAt))) errors.push("invalid_authenticated_at");
  if (typeof principal.expiresAt !== "string" || !Number.isFinite(Date.parse(principal.expiresAt))) errors.push("invalid_expires_at");
  if (Number.isFinite(Date.parse(principal.authenticatedAt)) && Number.isFinite(Date.parse(principal.expiresAt)) &&
      Date.parse(principal.expiresAt) <= Date.parse(principal.authenticatedAt)) errors.push("invalid_session_window");
  return { valid: errors.length === 0, errors };
}

/**
 * Evaluates a single service request. This is a policy decision helper, not an
 * authentication mechanism: callers must verify session signatures and revocation
 * with their trusted identity provider before supplying a principal.
 */
export function evaluateRiverAccess({
  principal,
  serviceId,
  requiredScope,
  now = new Date().toISOString(),
  revokedSubjects = [],
  grants = []
} = {}) {
  const reasons = [];
  const principalResult = validatePrincipal(principal);
  if (!principalResult.valid) reasons.push("invalid_principal");
  if (!safeServiceId(serviceId)) reasons.push("invalid_service_id");
  if (!safeScope(requiredScope)) reasons.push("invalid_required_scope");
  if (typeof now !== "string" || !Number.isFinite(Date.parse(now))) reasons.push("invalid_evaluation_time");

  if (reasons.length) return Object.freeze({ decision: "deny", reasons: Object.freeze(reasons) });

  if (Date.parse(principal.expiresAt) <= Date.parse(now)) reasons.push("session_expired");
  if (Date.parse(principal.authenticatedAt) > Date.parse(now)) reasons.push("session_not_yet_valid");
  if (revokedSubjects.includes(principal.subject)) reasons.push("subject_revoked");
  if (!principal.scopes.includes(requiredScope)) reasons.push("scope_missing");

  const grant = grants.find(item =>
    item && item.subject === principal.subject &&
    item.serviceId === serviceId &&
    item.scope === requiredScope &&
    item.decision === "allow"
  );
  if (!grant) reasons.push("explicit_grant_missing");
  if (grant && grant.expiresAt !== undefined &&
      (!Number.isFinite(Date.parse(grant.expiresAt)) || Date.parse(grant.expiresAt) <= Date.parse(now))) {
    reasons.push("grant_expired");
  }

  return Object.freeze({
    decision: reasons.length === 0 ? "allow" : "deny",
    reasons: Object.freeze(reasons)
  });
}

export function createRevocationRecord({ subject, revokedAt, reasonCode, actor }) {
  const record = { subject, revokedAt, reasonCode, actor };
  const result = validateRevocationRecord(record);
  if (!result.valid) throw new TypeError(`invalid revocation record: ${result.errors.join(", ")}`);
  return Object.freeze(record);
}

export function validateRevocationRecord(record) {
  const errors = [];
  if (!record || typeof record !== "object" || Array.isArray(record)) return { valid: false, errors: ["record_must_be_object"] };
  if (!safeId(record.subject)) errors.push("invalid_subject");
  if (typeof record.revokedAt !== "string" || !Number.isFinite(Date.parse(record.revokedAt))) errors.push("invalid_revoked_at");
  if (typeof record.reasonCode !== "string" || !/^[A-Z][A-Z0-9_]{1,63}$/.test(record.reasonCode)) errors.push("invalid_reason_code");
  if (!safeId(record.actor)) errors.push("invalid_actor");
  return { valid: errors.length === 0, errors };
}

export function createSecurityAuditEvent({
  eventId,
  actor,
  action,
  resourceService,
  outcome,
  occurredAt = new Date().toISOString(),
  requestId
}) {
  const event = { eventId, actor, action, resourceService, outcome, occurredAt, requestId };
  const result = validateSecurityAuditEvent(event);
  if (!result.valid) throw new TypeError(`invalid security audit event: ${result.errors.join(", ")}`);
  return Object.freeze(event);
}

export function validateSecurityAuditEvent(event) {
  const errors = [];
  if (!event || typeof event !== "object" || Array.isArray(event)) return { valid: false, errors: ["event_must_be_object"] };
  if (!safeId(event.eventId)) errors.push("invalid_event_id");
  if (!safeId(event.actor)) errors.push("invalid_actor");
  if (typeof event.action !== "string" || !SCOPE.test(event.action)) errors.push("invalid_action");
  if (!safeServiceId(event.resourceService)) errors.push("invalid_resource_service");
  if (!DECISIONS.has(event.outcome)) errors.push("invalid_outcome");
  if (typeof event.occurredAt !== "string" || !Number.isFinite(Date.parse(event.occurredAt))) errors.push("invalid_occurred_at");
  if (!safeId(event.requestId)) errors.push("invalid_request_id");
  // Deliberately disallow payloads, message bodies, tokens, credentials and arbitrary metadata.
  const allowed = ["eventId", "actor", "action", "resourceService", "outcome", "occurredAt", "requestId"];
  if (Object.keys(event).some(key => !allowed.includes(key))) errors.push("unexpected_audit_field");
  return { valid: errors.length === 0, errors };
}
