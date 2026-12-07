-- Narrow grants required by the SpaceSignals server adapter.
-- The runtime login must be a separate LOGIN role and a member of riverdb_app.
-- No credentials or LOGIN roles are created by this migration.
BEGIN;
GRANT SELECT, INSERT, DELETE ON identity.users TO riverdb_app;
GRANT SELECT, INSERT ON identity.external_identities TO riverdb_app;
GRANT SELECT ON signals.conversations, signals.conversation_members TO riverdb_app;
GRANT SELECT, INSERT ON signals.messages TO riverdb_app;
GRANT SELECT, INSERT ON signals.message_reads TO riverdb_app;
INSERT INTO riverdb.schema_migrations (version, description)
VALUES ('005', 'Narrow SpaceSignals adapter table privileges')
ON CONFLICT (version) DO NOTHING;
COMMIT;
