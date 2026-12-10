import test from "node:test";
import assert from "node:assert/strict";
import {
  validatePrincipal,
  evaluateRiverAccess,
  createRevocationRecord,
  validateRevocationRecord,
  createSecurityAuditEvent,
  validateSecurityAuditEvent
} from "../../lib/riverUniverse/identityShield.mjs";

const NOW = "2026-12-10T12:00:00.000Z";
const principal = {
  subject: "user-123",
  issuer: "river-id",
  scopes: ["cloud.objects.read"],
  authenticatedAt: "2026-12-10T11:00:00.000Z",
  expiresAt: "2026-12-10T13:00:00.000Z"
};
const grant = {
  subject: "user-123",
  serviceId: "river-cloud",
  scope: "cloud.objects.read",
  decision: "allow",
  expiresAt: "2026-12-10T12:30:00.000Z"
};

test("principal validation requires identity, scopes and a valid session window", () => {
  assert.equal(validatePrincipal(principal).valid, true);
  assert.equal(validatePrincipal({ ...principal, expiresAt: principal.authenticatedAt }).valid, false);
});

test("access is denied by default when no explicit grant exists", () => {
  const result = evaluateRiverAccess({ principal, serviceId: "river-cloud", requiredScope: "cloud.objects.read", now: NOW });
  assert.equal(result.decision, "deny");
  assert.ok(result.reasons.includes("explicit_grant_missing"));
});

test("access is allowed only with valid principal, scope and explicit unexpired grant", () => {
  const result = evaluateRiverAccess({ principal, serviceId: "river-cloud", requiredScope: "cloud.objects.read", now: NOW, grants: [grant] });
  assert.equal(result.decision, "allow");
  assert.deepEqual(result.reasons, []);
});

test("expired sessions, revoked identities and expired grants are denied", () => {
  const expired = evaluateRiverAccess({ principal: { ...principal, expiresAt: "2026-12-10T11:30:00.000Z" }, serviceId: "river-cloud", requiredScope: "cloud.objects.read", now: NOW, grants: [grant] });
  assert.ok(expired.reasons.includes("session_expired"));
  const revoked = evaluateRiverAccess({ principal, serviceId: "river-cloud", requiredScope: "cloud.objects.read", now: NOW, grants: [grant], revokedSubjects: ["user-123"] });
  assert.ok(revoked.reasons.includes("subject_revoked"));
  const expiredGrant = evaluateRiverAccess({ principal, serviceId: "river-cloud", requiredScope: "cloud.objects.read", now: NOW, grants: [{ ...grant, expiresAt: "2026-12-10T11:30:00.000Z" }] });
  assert.ok(expiredGrant.reasons.includes("grant_expired"));
});

test("malformed principal and missing scope can never be allowed", () => {
  const malformed = evaluateRiverAccess({ principal: { subject: "user-123" }, serviceId: "river-cloud", requiredScope: "cloud.objects.read", now: NOW, grants: [grant] });
  assert.equal(malformed.decision, "deny");
  assert.ok(malformed.reasons.includes("invalid_principal"));
  const missingScope = evaluateRiverAccess({ principal, serviceId: "river-cloud", requiredScope: "cloud.objects.write", now: NOW, grants: [grant] });
  assert.ok(missingScope.reasons.includes("scope_missing"));
});

test("revocation records are validated and immutable", () => {
  const record = createRevocationRecord({ subject: "user-123", revokedAt: NOW, reasonCode: "USER_REQUEST", actor: "admin-1" });
  assert.equal(validateRevocationRecord(record).valid, true);
  assert.ok(Object.isFrozen(record));
  assert.equal(validateRevocationRecord({ ...record, reasonCode: "bad reason" }).valid, false);
});

test("security audit events are safe, correlated and exclude sensitive payloads", () => {
  const event = createSecurityAuditEvent({ eventId: "evt-1", actor: "user-123", action: "cloud.objects.read", resourceService: "river-cloud", outcome: "allow", occurredAt: NOW, requestId: "req-1" });
  assert.equal(validateSecurityAuditEvent(event).valid, true);
  assert.equal(validateSecurityAuditEvent({ ...event, token: "secret" }).valid, false);
  assert.equal(validateSecurityAuditEvent({ ...event, messageBody: "private text" }).valid, false);
});
