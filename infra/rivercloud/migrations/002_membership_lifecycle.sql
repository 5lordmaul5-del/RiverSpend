-- Membership lifecycle fields. Existing rows remain active.
BEGIN;
ALTER TABLE rivercloud_memberships
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
  CHECK (status IN ('active', 'suspended'));
CREATE INDEX IF NOT EXISTS rivercloud_memberships_tenant_status_idx
  ON rivercloud_memberships(tenant_id, status, role);
COMMIT;
