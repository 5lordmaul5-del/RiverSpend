-- Restrict RiverControl metadata and operation queues to trusted server-side code.
alter table river_control.apps enable row level security;
alter table river_control.operations enable row level security;
alter table river_control.deployments enable row level security;
alter table river_control.api_key_metadata enable row level security;

revoke all on schema river_control from public, anon, authenticated;
grant usage on schema river_control to service_role;

revoke all on all tables in schema river_control from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema river_control to service_role;

alter default privileges in schema river_control revoke all on tables from public, anon, authenticated;
alter default privileges in schema river_control grant select, insert, update, delete on tables to service_role;

revoke all on all sequences in schema river_control from public, anon, authenticated;
grant usage, select on all sequences in schema river_control to service_role;
alter default privileges in schema river_control revoke all on sequences from public, anon, authenticated;
alter default privileges in schema river_control grant usage, select on sequences to service_role;
