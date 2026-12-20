/**
 * Minimal PostgreSQL access helpers for the RiverCloud control plane.
 *
 * The caller must pass a principal verified by a trusted identity provider.
 * The pool must connect as a dedicated non-owner, non-superuser runtime role
 * with NOBYPASSRLS. Never use the migration/table-owner credentials here.
 */

export async function inTenantTransaction(pool, tenantId, work) {
  if (!pool || typeof pool.connect !== "function") throw new TypeError("A PostgreSQL pool is required");
  if (typeof tenantId !== "string" || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(tenantId)) {
    throw new TypeError("A valid tenant UUID is required");
  }
  if (typeof work !== "function") throw new TypeError("A transaction callback is required");

  const client = await pool.connect();
  let began = false;
  try {
    await client.query("BEGIN");
    began = true;
    // Transaction-local setting is cleared automatically at COMMIT/ROLLBACK.
    await client.query("SELECT set_config('rivercloud.tenant_id', $1, true)", [tenantId]);
    const result = await work(client);
    await client.query("COMMIT");
    began = false;
    return result;
  } catch (error) {
    if (began) {
      try { await client.query("ROLLBACK"); } catch { /* preserve original failure */ }
    }
    throw error;
  } finally {
    client.release();
  }
}

/** Fetches only the membership and tenant state inside the requested RLS scope. */
export async function findActiveMembership(pool, { tenantId, userId }) {
  if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return null;
  }
  return inTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `SELECT m.role, m.status AS membership_status, t.status AS tenant_status
         FROM rivercloud_memberships AS m
         JOIN rivercloud_tenants AS t ON t.id = m.tenant_id
        WHERE m.tenant_id = $1 AND m.user_id = $2
        LIMIT 1`,
      [tenantId, userId]
    );
    const row = result.rows?.[0];
    if (!row || row.membership_status !== "active" || row.tenant_status !== "active") return null;
    return { role: row.role, status: "active" };
  });
}
