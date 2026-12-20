import { inTenantTransaction } from "./rivercloud-tenant-store.mjs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ROLES = new Set(["owner", "admin", "developer", "billing", "viewer"]);
const STATUSES = new Set(["active", "suspended"]);

function validUuid(value, label) {
  if (typeof value !== "string" || !UUID_RE.test(value)) throw new TypeError(`A valid ${label} UUID is required`);
}

export async function listMembers(pool, { tenantId }) {
  return inTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `SELECT user_id, role, status, created_at
         FROM rivercloud_memberships
        WHERE tenant_id = $1
        ORDER BY created_at, user_id`,
      [tenantId]
    );
    return result.rows;
  });
}

/** Adds a verified identity-provider subject. Caller must authorize members:manage. */
export async function addMember(pool, { tenantId, userId, role = "viewer" }) {
  validUuid(userId, "user");
  if (!ROLES.has(role)) throw new TypeError("Unsupported member role");
  return inTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `INSERT INTO rivercloud_memberships (tenant_id, user_id, role, status)
       VALUES ($1, $2, $3, 'active')
       ON CONFLICT (tenant_id, user_id) DO NOTHING
       RETURNING user_id, role, status, created_at`,
      [tenantId, userId, role]
    );
    return result.rows[0] ?? null;
  });
}

/**
 * Changes role/status while preserving at least one active owner.
 * The tenant row lock serializes concurrent owner changes within this tenant.
 * Caller must authorize members:manage and must not let a user modify their own
 * role unless a separately reviewed policy explicitly permits it.
 */
export async function updateMember(pool, { tenantId, userId, role, status }) {
  validUuid(userId, "user");
  if (role !== undefined && !ROLES.has(role)) throw new TypeError("Unsupported member role");
  if (status !== undefined && !STATUSES.has(status)) throw new TypeError("Unsupported member status");
  if (role === undefined && status === undefined) throw new TypeError("At least one member field must change");

  return inTenantTransaction(pool, tenantId, async (client) => {
    await client.query("SELECT id FROM rivercloud_tenants WHERE id = $1 FOR UPDATE", [tenantId]);
    const current = await client.query(
      "SELECT user_id, role, status FROM rivercloud_memberships WHERE tenant_id = $1 AND user_id = $2 FOR UPDATE",
      [tenantId, userId]
    );
    const member = current.rows[0];
    if (!member) return null;

    const nextRole = role ?? member.role;
    const nextStatus = status ?? member.status;
    const removesActiveOwner = member.role === "owner" && member.status === "active"
      && (nextRole !== "owner" || nextStatus !== "active");

    if (removesActiveOwner) {
      const owners = await client.query(
        "SELECT count(*)::int AS total FROM rivercloud_memberships WHERE tenant_id = $1 AND role = 'owner' AND status = 'active'",
        [tenantId]
      );
      if ((owners.rows[0]?.total ?? 0) <= 1) {
        throw new Error("Cannot remove or suspend the last active tenant owner");
      }
    }

    const result = await client.query(
      `UPDATE rivercloud_memberships
          SET role = $3, status = $4
        WHERE tenant_id = $1 AND user_id = $2
        RETURNING user_id, role, status, created_at`,
      [tenantId, userId, nextRole, nextStatus]
    );
    return result.rows[0] ?? null;
  });
}
