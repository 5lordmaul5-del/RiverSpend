import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { inTenantTransaction } from "./rivercloud-tenant-store.mjs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INVITABLE_ROLES = new Set(["admin", "developer", "billing", "viewer"]);

function requireUuid(value, name) {
  if (typeof value !== "string" || !UUID_RE.test(value)) throw new TypeError(`A valid ${name} UUID is required`);
}
function normalizeEmail(value) {
  if (typeof value !== "string") throw new TypeError("A valid invitation email is required");
  const email = value.trim().toLowerCase();
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new TypeError("A valid invitation email is required");
  return email;
}
function hashToken(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) throw new TypeError("A valid invitation token is required");
  return createHash("sha256").update(token, "utf8").digest();
}
function safeHashEqual(a, b) {
  return Buffer.isBuffer(a) && a.length === b.length && timingSafeEqual(a, b);
}

/** Caller must authorize members:manage and send the returned token once to the intended email. */
export async function createMemberInvitation(pool, { tenantId, invitedBy, email, role = "viewer", expiresInHours = 72 }) {
  requireUuid(tenantId, "tenant");
  requireUuid(invitedBy, "inviter");
  const normalizedEmail = normalizeEmail(email);
  if (!INVITABLE_ROLES.has(role)) throw new TypeError("Unsupported invitation role");
  if (!Number.isInteger(expiresInHours) || expiresInHours < 1 || expiresInHours > 168) {
    throw new TypeError("Invitation expiry must be between 1 and 168 hours");
  }
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest();
  const result = await inTenantTransaction(pool, tenantId, async (client) => {
    const inserted = await client.query(
      `INSERT INTO rivercloud_member_invitations
         (tenant_id, email, role, token_hash, invited_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + ($6 * interval '1 hour'))
       RETURNING id, tenant_id, email, role, expires_at, created_at`,
      [tenantId, normalizedEmail, role, tokenHash, invitedBy, expiresInHours]
    );
    return inserted.rows[0];
  });
  return { invitation: result, token };
}

/** verifiedEmail must come from the trusted identity provider, never from request JSON. */
export async function acceptMemberInvitation(pool, { tenantId, invitationId, token, userId, verifiedEmail }) {
  requireUuid(tenantId, "tenant");
  requireUuid(invitationId, "invitation");
  requireUuid(userId, "user");
  const email = normalizeEmail(verifiedEmail);
  const suppliedHash = hashToken(token);
  return inTenantTransaction(pool, tenantId, async (client) => {
    const found = await client.query(
      `SELECT id, email, role, token_hash, expires_at, accepted_at, revoked_at
         FROM rivercloud_member_invitations
        WHERE tenant_id = $1 AND id = $2
        FOR UPDATE`,
      [tenantId, invitationId]
    );
    const invite = found.rows[0];
    if (!invite || invite.accepted_at || invite.revoked_at || new Date(invite.expires_at).getTime() <= Date.now()
        || invite.email !== email || !safeHashEqual(invite.token_hash, suppliedHash)) {
      throw new Error("Invitation is invalid, expired, revoked, or does not match the verified email");
    }
    const membership = await client.query(
      `INSERT INTO rivercloud_memberships (tenant_id, user_id, role, status)
       VALUES ($1, $2, $3, 'active')
       ON CONFLICT (tenant_id, user_id) DO NOTHING
       RETURNING user_id, role, status, created_at`,
      [tenantId, userId, invite.role]
    );
    if (!membership.rows[0]) throw new Error("User is already a member of this tenant");
    const updated = await client.query(
      `UPDATE rivercloud_member_invitations SET accepted_at = now()
        WHERE tenant_id = $1 AND id = $2 AND accepted_at IS NULL AND revoked_at IS NULL
        RETURNING id, accepted_at`,
      [tenantId, invitationId]
    );
    if (!updated.rows[0]) throw new Error("Invitation could not be consumed");
    return { membership: membership.rows[0], invitation: updated.rows[0] };
  });
}

/** Caller must authorize members:manage. */
export async function revokeMemberInvitation(pool, { tenantId, invitationId }) {
  requireUuid(tenantId, "tenant");
  requireUuid(invitationId, "invitation");
  return inTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `UPDATE rivercloud_member_invitations SET revoked_at = now()
        WHERE tenant_id = $1 AND id = $2 AND accepted_at IS NULL AND revoked_at IS NULL
        RETURNING id, revoked_at`,
      [tenantId, invitationId]
    );
    return result.rows[0] ?? null;
  });
}

/** Caller must authorize members:manage. Tokens are never returned by list operations. */
export async function listMemberInvitations(pool, { tenantId }) {
  requireUuid(tenantId, "tenant");
  return inTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `SELECT id, email, role, expires_at, accepted_at, revoked_at, created_at
         FROM rivercloud_member_invitations
        WHERE tenant_id = $1
        ORDER BY created_at DESC`,
      [tenantId]
    );
    return result.rows;
  });
}
