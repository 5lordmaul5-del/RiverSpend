import test from "node:test";
import assert from "node:assert/strict";
import { inTenantTransaction, findActiveMembership } from "../server/rivercloud-tenant-store.mjs";

const tenantId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";

function fakePool({ rows = [], failAt = null } = {}) {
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
          if (failAt && normalized.startsWith(failAt)) throw new Error("database failure");
          if (normalized.startsWith("SELECT m.role")) return { rows };
          return { rows: [] };
        },
        release() { released = true; }
      };
    }
  };
}

test("tenant transaction scopes RLS context and commits/releases", async () => {
  const pool = fakePool();
  const result = await inTenantTransaction(pool, tenantId, async (client) => {
    await client.query("SELECT 1");
    return "ok";
  });
  assert.equal(result, "ok");
  assert.equal(pool.calls[0].sql, "BEGIN");
  assert.match(pool.calls[1].sql, /set_config\('rivercloud.tenant_id', \$1, true\)/);
  assert.deepEqual(pool.calls[1].params, [tenantId]);
  assert.equal(pool.calls.at(-1).sql, "COMMIT");
  assert.equal(pool.released, true);
});

test("rolls back on failure and always releases the client", async () => {
  const pool = fakePool({ failAt: "SELECT 1" });
  await assert.rejects(() => inTenantTransaction(pool, tenantId, (client) => client.query("SELECT 1")), /database failure/);
  assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
  assert.equal(pool.released, true);
});

test("rejects malformed tenant IDs before opening a connection", async () => {
  const pool = fakePool();
  await assert.rejects(() => inTenantTransaction(pool, "not-a-uuid", async () => {}), /tenant UUID/);
  assert.equal(pool.calls.length, 0);
});

test("returns only active membership in an active tenant", async () => {
  const pool = fakePool({ rows: [{ role: "admin", membership_status: "active", tenant_status: "active" }] });
  const result = await findActiveMembership(pool, { tenantId, userId });
  assert.deepEqual(result, { role: "admin", status: "active" });
  const membershipQuery = pool.calls.find(call => call.sql.startsWith("SELECT m.role"));
  assert.deepEqual(membershipQuery.params, [tenantId, userId]);
});

test("denies suspended or missing memberships and invalid users", async () => {
  const suspended = fakePool({ rows: [{ role: "owner", membership_status: "suspended", tenant_status: "active" }] });
  assert.equal(await findActiveMembership(suspended, { tenantId, userId }), null);
  const closedTenant = fakePool({ rows: [{ role: "owner", membership_status: "active", tenant_status: "closed" }] });
  assert.equal(await findActiveMembership(closedTenant, { tenantId, userId }), null);
  const invalid = fakePool();
  assert.equal(await findActiveMembership(invalid, { tenantId, userId: "invalid" }), null);
  assert.equal(invalid.calls.length, 0);
});
