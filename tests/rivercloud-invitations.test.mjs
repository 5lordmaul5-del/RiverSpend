import test from "node:test";
import assert from "node:assert/strict";
import { createMemberInvitation, acceptMemberInvitation, revokeMemberInvitation, listMemberInvitations } from "../server/rivercloud-invitations.mjs";

const tenantId = "11111111-1111-4111-8111-111111111111";
const inviterId = "22222222-2222-4222-8222-222222222222";
const userId = "33333333-3333-4333-8333-333333333333";
const invitationId = "44444444-4444-4444-8444-444444444444";

function fakePool({ invite = null, insertRows = [], updateRows = [], listRows = [] } = {}) {
  const calls = [];
  return {
    calls,
    async connect() {
      return {
        async query(sql, params) {
          const q = sql.trim().replace(/\s+/g, " ");
          calls.push({ sql: q, params });
          if (q.startsWith("INSERT INTO rivercloud_member_invitations")) return { rows: [{ id: invitationId, tenant_id: tenantId, email: params[1], role: params[2], expires_at: "2099-01-01T00:00:00Z" }] };
          if (q.startsWith("SELECT id, email, role, token_hash")) return { rows: invite ? [invite] : [] };
          if (q.startsWith("INSERT INTO rivercloud_memberships")) return { rows: insertRows };
          if (q.startsWith("UPDATE rivercloud_member_invitations")) return { rows: updateRows };
          if (q.startsWith("SELECT id, email, role, expires_at")) return { rows: listRows };
          return { rows: [] };
        },
        release() {}
      };
    }
  };
}

test("creates a 256-bit invitation token and stores only its SHA-256 hash", async () => {
  const pool = fakePool();
  const result = await createMemberInvitation(pool, { tenantId, invitedBy: inviterId, email: " Team@Example.com " });
  assert.equal(result.invitation.email, "team@example.com");
  assert.match(result.token, /^[A-Za-z0-9_-]{40,60}$/);
  assert.equal(Buffer.isBuffer(pool.calls[2].params[3]), true);
  assert.notEqual(pool.calls[2].params[3].toString("base64url"), result.token);
});

test("rejects owner invitation and invalid expiry before database access", async () => {
  const pool = fakePool();
  await assert.rejects(() => createMemberInvitation(pool, { tenantId, invitedBy: inviterId, email: "a@b.com", role: "owner" }), /role/);
  await assert.rejects(() => createMemberInvitation(pool, { tenantId, invitedBy: inviterId, email: "a@b.com", expiresInHours: 0 }), /expiry/);
  assert.equal(pool.calls.length, 0);
});

test("accepts a matching unexpired invitation for the verified email and consumes it", async () => {
  const { createHash } = await import("node:crypto");
  const token = "A".repeat(43);
  const tokenHash = createHash("sha256").update(token).digest();
  const pool = fakePool({
    invite: { id: invitationId, email: "member@example.com", role: "developer", token_hash: tokenHash, expires_at: "2099-01-01T00:00:00Z", accepted_at: null, revoked_at: null },
    insertRows: [{ user_id: userId, role: "developer", status: "active" }],
    updateRows: [{ id: invitationId, accepted_at: "now" }]
  });
  const result = await acceptMemberInvitation(pool, { tenantId, invitationId, token, userId, verifiedEmail: "MEMBER@example.com" });
  assert.equal(result.membership.role, "developer");
  assert.equal(pool.calls.some(call => call.sql.startsWith("UPDATE rivercloud_member_invitations")), true);
});

test("rejects a token/email mismatch and does not add membership", async () => {
  const { createHash } = await import("node:crypto");
  const token = "B".repeat(43);
  const pool = fakePool({
    invite: { id: invitationId, email: "right@example.com", role: "viewer", token_hash: createHash("sha256").update(token).digest(), expires_at: "2099-01-01T00:00:00Z", accepted_at: null, revoked_at: null }
  });
  await assert.rejects(() => acceptMemberInvitation(pool, { tenantId, invitationId, token, userId, verifiedEmail: "wrong@example.com" }), /invalid, expired, revoked/);
  assert.equal(pool.calls.some(x => x.sql.startsWith("INSERT INTO rivercloud_memberships")), false);
});

test("lists invitations without exposing token hashes", async () => {
  const pool = fakePool({ listRows: [{ id: invitationId, email: "member@example.com", role: "viewer" }] });
  const rows = await listMemberInvitations(pool, { tenantId });
  assert.equal(rows[0].email, "member@example.com");
  assert.equal(pool.calls[2].sql.includes("token_hash"), false);
});

test("revokes only pending invitations", async () => {
  const pool = fakePool({ updateRows: [{ id: invitationId, revoked_at: "now" }] });
  const result = await revokeMemberInvitation(pool, { tenantId, invitationId });
  assert.equal(result.id, invitationId);
  assert.match(pool.calls[2].sql, /accepted_at IS NULL AND revoked_at IS NULL/);
});
