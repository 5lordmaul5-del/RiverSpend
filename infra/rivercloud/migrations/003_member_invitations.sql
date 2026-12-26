-- One-time, tenant-scoped invitations. Only token hashes are persisted.
BEGIN;

CREATE TABLE IF NOT EXISTS rivercloud_member_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES rivercloud_tenants(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (length(trim(email)) BETWEEN 3 AND 320),
  role text NOT NULL CHECK (role IN ('admin', 'developer', 'billing', 'viewer')),
  token_hash bytea NOT NULL UNIQUE,
  invited_by uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at),
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);

CREATE INDEX IF NOT EXISTS rivercloud_invites_tenant_time_idx
  ON rivercloud_member_invitations(tenant_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS rivercloud_invites_one_pending_email_idx
  ON rivercloud_member_invitations(tenant_id, lower(email))
  WHERE accepted_at IS NULL AND revoked_at IS NULL;

ALTER TABLE rivercloud_member_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_invitations ON rivercloud_member_invitations
  USING (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid);

COMMIT;
