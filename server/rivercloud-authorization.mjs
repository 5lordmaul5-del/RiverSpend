const ROLE_PERMISSIONS = Object.freeze({
  owner: new Set(["tenant:read", "tenant:manage", "members:manage", "projects:manage", "keys:manage", "usage:read", "billing:manage"]),
  admin: new Set(["tenant:read", "members:manage", "projects:manage", "keys:manage", "usage:read"]),
  developer: new Set(["tenant:read", "projects:read", "keys:manage", "usage:read"]),
  billing: new Set(["tenant:read", "usage:read", "billing:manage"]),
  viewer: new Set(["tenant:read", "projects:read", "usage:read"])
});

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,127}$/;

/**
 * Accept only an identity principal produced by a trusted authentication
 * verifier. Never construct this object directly from request headers/body.
 */
export function validatePrincipal(principal) {
  if (!principal || typeof principal !== "object") return null;
  if (typeof principal.subject !== "string" || !ID_RE.test(principal.subject)) return null;
  if (principal.authenticated !== true) return null;
  return Object.freeze({ subject: principal.subject, authenticated: true });
}

export function roleAllows(role, permission) {
  if (typeof role !== "string" || typeof permission !== "string") return false;
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

/**
 * Resolves membership using a trusted database-backed lookup. Fail closed:
 * missing lookup, missing membership, unknown role, or lookup errors deny access.
 */
export async function authorizeTenant({ principal, tenantId, permission, findMembership }) {
  const identity = validatePrincipal(principal);
  if (!identity || typeof tenantId !== "string" || !ID_RE.test(tenantId)) {
    return { allowed: false, reason: "invalid_identity_or_tenant" };
  }
  if (typeof findMembership !== "function") {
    return { allowed: false, reason: "membership_lookup_unavailable" };
  }

  let membership;
  try {
    membership = await findMembership({ subject: identity.subject, tenantId });
  } catch {
    return { allowed: false, reason: "membership_lookup_failed" };
  }

  if (!membership || membership.status !== "active") {
    return { allowed: false, reason: "membership_inactive_or_missing" };
  }
  if (!roleAllows(membership.role, permission)) {
    return { allowed: false, reason: "permission_denied" };
  }
  return {
    allowed: true,
    principal: identity,
    tenantId,
    role: membership.role
  };
}

export function availableRoles() {
  return Object.keys(ROLE_PERMISSIONS);
}
