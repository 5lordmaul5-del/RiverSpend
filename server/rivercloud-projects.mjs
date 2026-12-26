import { inTenantTransaction } from "./rivercloud-tenant-store.mjs";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const NAME_MIN = 2;
const NAME_MAX = 120;

function validateProjectInput({ slug, displayName }) {
  if (typeof slug !== "string" || !SLUG_RE.test(slug)) {
    throw new TypeError("Project slug must be 3-63 lowercase letters, numbers or hyphens");
  }
  if (typeof displayName !== "string" || displayName.trim().length < NAME_MIN || displayName.trim().length > NAME_MAX) {
    throw new TypeError("Project name must contain 2-120 characters");
  }
}

export async function createProject(pool, { tenantId, slug, displayName }) {
  validateProjectInput({ slug, displayName });
  return inTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `INSERT INTO rivercloud_projects (tenant_id, slug, display_name)
       VALUES ($1, $2, $3)
       RETURNING id, tenant_id, slug, display_name, status, created_at`,
      [tenantId, slug, displayName.trim()]
    );
    return result.rows[0];
  });
}

export async function listProjects(pool, { tenantId, includeArchived = false }) {
  if (typeof includeArchived !== "boolean") throw new TypeError("includeArchived must be boolean");
  return inTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `SELECT id, tenant_id, slug, display_name, status, created_at
         FROM rivercloud_projects
        WHERE tenant_id = $1 AND ($2::boolean OR status <> 'archived')
        ORDER BY created_at DESC, id`,
      [tenantId, includeArchived]
    );
    return result.rows;
  });
}

export async function setProjectStatus(pool, { tenantId, projectId, status }) {
  if (typeof projectId !== "string" || !/^[0-9a-f-]{36}$/i.test(projectId)) {
    throw new TypeError("A valid project UUID is required");
  }
  if (!["active", "suspended", "archived"].includes(status)) {
    throw new TypeError("Unsupported project status");
  }
  return inTenantTransaction(pool, tenantId, async (client) => {
    const result = await client.query(
      `UPDATE rivercloud_projects
          SET status = $3
        WHERE tenant_id = $1 AND id = $2
        RETURNING id, tenant_id, slug, display_name, status, created_at`,
      [tenantId, projectId, status]
    );
    return result.rows[0] ?? null;
  });
}
