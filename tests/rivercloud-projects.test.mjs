import test from "node:test";
import assert from "node:assert/strict";
import { createProject, listProjects, setProjectStatus } from "../server/rivercloud-projects.mjs";

const tenantId = "11111111-1111-4111-8111-111111111111";
const projectId = "33333333-3333-4333-8333-333333333333";

function fakePool({ rows = [] } = {}) {
  const calls = [];
  let released = false;
  return {
    calls,
    get released() { return released; },
    async connect() {
      return {
        async query(sql, params) {
          const normalized = sql.trim().replace(/\s+/g, " ");
          calls.push({ sql: normalized, params });
          if (/INSERT INTO rivercloud_projects/.test(normalized)) return { rows: [{ id: projectId, tenant_id: tenantId, slug: params[1], display_name: params[2], status: "active" }] };
          if (/SELECT id, tenant_id, slug, display_name/.test(normalized)) return { rows };
          if (/UPDATE rivercloud_projects/.test(normalized)) return { rows };
          return { rows: [] };
        },
        release() { released = true; }
      };
    }
  };
}

test("creates a project with normalized name inside tenant transaction", async () => {
  const pool = fakePool();
  const result = await createProject(pool, { tenantId, slug: "river-api", displayName: " River API " });
  assert.equal(result.slug, "river-api");
  assert.equal(pool.calls[2].params[0], tenantId);
  assert.equal(pool.calls[2].params[2], "River API");
  assert.equal(pool.calls.at(-1).sql, "COMMIT");
  assert.equal(pool.released, true);
});

test("rejects invalid project input before database access", async () => {
  const pool = fakePool();
  await assert.rejects(() => createProject(pool, { tenantId, slug: "Bad Slug", displayName: "X" }), /slug/);
  assert.equal(pool.calls.length, 0);
});

test("lists projects in tenant scope and hides archived by default", async () => {
  const pool = fakePool({ rows: [{ id: projectId, tenant_id: tenantId, slug: "river-api", status: "active" }] });
  const result = await listProjects(pool, { tenantId });
  assert.equal(result.length, 1);
  assert.deepEqual(pool.calls[2].params, [tenantId, false]);
});

test("updates status and returns null for a project outside the visible tenant", async () => {
  const pool = fakePool();
  const result = await setProjectStatus(pool, { tenantId, projectId, status: "suspended" });
  assert.equal(result, null);
  assert.deepEqual(pool.calls[2].params, [tenantId, projectId, "suspended"]);
  await assert.rejects(() => setProjectStatus(pool, { tenantId, projectId, status: "deleted" }), /status/);
});
