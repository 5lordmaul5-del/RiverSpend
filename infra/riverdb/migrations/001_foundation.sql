-- RiverDB foundation: local/development database only.
-- No production data and no Supabase changes.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA IF NOT EXISTS riverdb;
CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS signals;
CREATE SCHEMA IF NOT EXISTS market;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE TABLE IF NOT EXISTS riverdb.schema_migrations (version text PRIMARY KEY, description text NOT NULL, checksum text, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS riverdb.service_registry (service_key text PRIMARY KEY, display_name text NOT NULL, status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','degraded','disabled')), metadata jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS audit.events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid, service_key text NOT NULL, event_type text NOT NULL, resource_type text, resource_id text, details jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS audit_events_created_at_idx ON audit.events (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_service_event_idx ON audit.events (service_key, event_type, created_at DESC);
INSERT INTO riverdb.schema_migrations (version, description) VALUES ('001', 'RiverDB initial schemas, service registry and audit ledger') ON CONFLICT (version) DO NOTHING;
INSERT INTO riverdb.service_registry (service_key, display_name, status) VALUES ('riverdb','RiverDB','active'), ('signals','SpaceSignals','planned'), ('rivercommander','RiverCommander','planned'), ('riverfortress','RiverFortress','planned') ON CONFLICT (service_key) DO NOTHING;
COMMIT;
