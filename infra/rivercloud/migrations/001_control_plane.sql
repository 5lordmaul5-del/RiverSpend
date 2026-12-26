-- RiverCloud control-plane schema foundation.
-- Runtime connections must use a non-owner role; table owners can bypass RLS.
BEGIN;

CREATE TABLE IF NOT EXISTS rivercloud_tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 120),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rivercloud_memberships (
  tenant_id uuid NOT NULL REFERENCES rivercloud_tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'developer', 'billing', 'viewer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, user_id)
);

CREATE TABLE IF NOT EXISTS rivercloud_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES rivercloud_tenants(id) ON DELETE CASCADE,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 120),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, slug),
  UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS rivercloud_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  label text NOT NULL CHECK (length(trim(label)) BETWEEN 2 AND 80),
  key_prefix text NOT NULL CHECK (length(key_prefix) BETWEEN 6 AND 20),
  key_hash bytea NOT NULL UNIQUE,
  scopes text[] NOT NULL DEFAULT ARRAY[]::text[],
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, project_id)
    REFERENCES rivercloud_projects(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS rivercloud_usage_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES rivercloud_tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  service text NOT NULL CHECK (service IN ('riverapi', 'rivercode', 'rivercowork', 'riverssai', 'storage')),
  metric text NOT NULL CHECK (metric IN ('request', 'input_token', 'output_token', 'byte_stored', 'byte_egress', 'compute_ms')),
  quantity bigint NOT NULL CHECK (quantity >= 0),
  request_id text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, project_id)
    REFERENCES rivercloud_projects(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS rivercloud_audit_events (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES rivercloud_tenants(id) ON DELETE CASCADE,
  actor_user_id uuid,
  action text NOT NULL CHECK (length(action) BETWEEN 2 AND 120),
  resource_type text NOT NULL CHECK (length(resource_type) BETWEEN 2 AND 80),
  resource_id text,
  outcome text NOT NULL CHECK (outcome IN ('success', 'denied', 'failure')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rivercloud_memberships_user_idx
  ON rivercloud_memberships(user_id, tenant_id);
CREATE INDEX IF NOT EXISTS rivercloud_projects_tenant_status_idx
  ON rivercloud_projects(tenant_id, status);
CREATE INDEX IF NOT EXISTS rivercloud_api_keys_tenant_project_idx
  ON rivercloud_api_keys(tenant_id, project_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS rivercloud_usage_tenant_time_idx
  ON rivercloud_usage_events(tenant_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS rivercloud_audit_tenant_time_idx
  ON rivercloud_audit_events(tenant_id, occurred_at DESC);

ALTER TABLE rivercloud_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE rivercloud_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE rivercloud_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE rivercloud_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE rivercloud_usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE rivercloud_audit_events ENABLE ROW LEVEL SECURITY;

-- Tenant context must be set by trusted server code after authenticating the user.
-- Missing context returns no tenant rows. Never trust a tenant ID sent by the browser.
CREATE POLICY tenant_isolation_tenants ON rivercloud_tenants
  USING (id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid)
  WITH CHECK (id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid);

CREATE POLICY tenant_isolation_memberships ON rivercloud_memberships
  USING (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid);

CREATE POLICY tenant_isolation_projects ON rivercloud_projects
  USING (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid);

CREATE POLICY tenant_isolation_api_keys ON rivercloud_api_keys
  USING (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid);

CREATE POLICY tenant_isolation_usage ON rivercloud_usage_events
  USING (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid);

CREATE POLICY tenant_isolation_audit ON rivercloud_audit_events
  USING (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('rivercloud.tenant_id', true), '')::uuid);

COMMIT;
