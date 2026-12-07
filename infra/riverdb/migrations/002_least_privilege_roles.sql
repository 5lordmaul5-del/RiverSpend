-- RiverDB least-privilege role baseline.
-- Roles are NOLOGIN group roles. Application credentials are intentionally not created here.
BEGIN;
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'riverdb_owner') THEN
    CREATE ROLE riverdb_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'riverdb_app') THEN
    CREATE ROLE riverdb_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END
$roles$;
REVOKE ALL ON DATABASE riverdb FROM PUBLIC;
GRANT CONNECT ON DATABASE riverdb TO riverdb_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA riverdb, identity, signals, market, audit FROM PUBLIC;
ALTER SCHEMA riverdb OWNER TO riverdb_owner;
ALTER SCHEMA identity OWNER TO riverdb_owner;
ALTER SCHEMA signals OWNER TO riverdb_owner;
ALTER SCHEMA market OWNER TO riverdb_owner;
ALTER SCHEMA audit OWNER TO riverdb_owner;
GRANT USAGE ON SCHEMA riverdb, identity, signals, market, audit TO riverdb_app;
-- No table privileges are granted yet. Each domain adapter must receive only the
-- exact table/function privileges it needs, after its authorization model is tested.
INSERT INTO riverdb.schema_migrations (version, description)
VALUES ('002', 'Least-privilege NOLOGIN roles and schema boundaries')
ON CONFLICT (version) DO NOTHING;
COMMIT;
