import test from "node:test";
import assert from "node:assert/strict";
import { validatePrincipal, roleAllows, authorizeTenant, availableRoles } from "../server/rivercloud-authorization.mjs";

const principal = { subject: "user_123", authenticated: true };

test("validates only authenticated principals with safe subject identifiers", () => {
  assert.deepEqual(validatePrincipal(principal), principal);
  assert.equal(validatePrincipal({ subject: "user_123" }), null);
  assert.equal(validatePrincipal({ subject: "x", authenticated: true }), null);
  assert.equal(validatePrincipal(null), null);
});

test("role permissions follow least-privilege defaults", () => {
  assert.equal(roleAllows("owner", "members:manage"), true);
  assert.equal(roleAllows("admin", "billing:manage"), false);
  assert.equal(roleAllows("developer", "keys:manage"), true);
  assert.equal(roleAllows("viewer", "keys:manage"), false);
  assert.equal(roleAllows("unknown", "tenant:read"), false);
  assert.deepEqual(availableRoles(), ["owner", "admin", "developer", "billing", "viewer"]);
});

test("authorizes active tenant membership and returns scoped role", async () => {
  const result = await authorizeTenant({
    principal, tenantId: "company_123", permission: "projects:manage",
    findMembership: async ({ subject, tenantId }) => {
      assert.equal(subject, "user_123");
      assert.equal(tenantId, "company_123");
      return { status: "active", role: "admin" };
    }
  });
  assert.equal(result.allowed, true);
  assert.equal(result.role, "admin");
});

test("denies missing, suspended, and insufficient memberships", async () => {
  const lookup = async () => ({ status: "active", role: "viewer" });
  assert.equal((await authorizeTenant({ principal, tenantId: "company_123", permission: "keys:manage", findMembership: lookup })).allowed, false);
  assert.equal((await authorizeTenant({ principal, tenantId: "company_123", permission: "tenant:read", findMembership: async () => ({ status: "suspended", role: "owner" }) })).allowed, false);
  assert.equal((await authorizeTenant({ principal, tenantId: "company_123", permission: "tenant:read", findMembership: async () => null })).allowed, false);
});

test("fails closed when identity or membership lookup is unavailable", async () => {
  assert.equal((await authorizeTenant({ principal: { ...principal, authenticated: false }, tenantId: "company_123", permission: "tenant:read", findMembership: async () => ({ status: "active", role: "owner" }) })).allowed, false);
  assert.equal((await authorizeTenant({ principal, tenantId: "company_123", permission: "tenant:read" })).allowed, false);
  assert.equal((await authorizeTenant({ principal, tenantId: "company_123", permission: "tenant:read", findMembership: async () => { throw new Error("db offline"); } })).allowed, false);
});
