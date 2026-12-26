import test from "node:test";
import assert from "node:assert/strict";
import { listMembers, addMember, updateMember } from "../server/rivercloud-members.mjs";

const tenantId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";

function fakePool({ member = null, ownerCount = 1, insertRows = [], listRows = [] } = {}) {
  const calls = [];
  let released = false;
  return {
    calls,
    get released() { return released; },
    async connect() {
      return {
        async query(sql, params) {
          const q = sql.trim().replace(/\s+/g, " ");
          calls.push({ sql: q, params });
          if (q.startsWith("SELECT user_id, role, status FROM")) return { rows: member ? [member] : [] };
          if (q.startsWith("SELECT count(*)::int")) return { rows: [{ total: ownerCount }] };
          if (q.startsWith("INSERT INTO rivercloud_memberships")) return { rows: insertRows };
          if (q.startsWith("SELECT user_id, role, status, created_at")) return { rows: listRows };
          if (q.startsWith("UPDATE rivercloud_memberships")) return { rows: [{ user_id: userId, role: params[2], status: params[3], created_at: "now" }] };
          return { rows: [] };
        },
        release() { released = true; }
      };
    }
  };
}

test("lists tenant members in a tenant-scoped transaction", async () => {
  const pool = fakePool({ listRows: [{ user_id: userId, role: "admin", status: "active" }] });
  const result = await listMembers(pool, { tenantId });
  assert.equal(result[0].role, "admin");
  assert.equal(pool.calls[1].params[0], tenantId);
});

test("adds a verified UUID subject with the least-privilege default role", async () => {
  const pool = fakePool({ insertRows: [{ user_id: userId, role: "viewer", status: "active" }] });
  const result = await addMember(pool, { tenantId, userId });
  assert.equal(result.role, "viewer");
  assert.deepEqual(pool.calls[2].params, [tenantId, userId, "viewer"]);
});

test("rejects malformed IDs and unknown roles before database access", async () => {
  const pool = fakePool();
  await assert.rejects(() => addMember(pool, { tenantId, userId: "bad", role: "viewer" }), /UUID/);
  await assert.rejects(() => addMember(pool, { tenantId, userId, role: "superadmin" }), /role/);
  assert.equal(pool.calls.length, 0);
});

test("prevents demotion or suspension of the last active owner", async () => {
  const pool = fakePool({ member: { user_id: userId, role: "owner", status: "active" }, ownerCount: 1 });
  await assert.rejects(() => updateMember(pool, { tenantId, userId, role: "admin" }), /last active tenant owner/);
  assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
  assert.equal(pool.released, true);
});

test("allows owner change when another active owner remains", async () => {
  const pool = fakePool({ member: { user_id: userId, role: "owner", status: "active" }, ownerCount: 2 });
  const result = await updateMember(pool, { tenantId, userId, status: "suspended" });
  assert.equal(result.status, "suspended");
  assert.equal(pool.calls.at(-1).sql, "COMMIT");
});

test("returns null when the requested member is not in this tenant", async () => {
  const pool = fakePool({ member: null });
  assert.equal(await updateMember(pool, { tenantId, userId, status: "suspended" }), null);
});
