-- Defense in depth: private finance tables are server-only and RLS protected.
alter table river_finance.payment_intents enable row level security;
alter table river_finance.ledger_accounts enable row level security;
alter table river_finance.ledger_journals enable row level security;
alter table river_finance.ledger_entries enable row level security;
alter table river_finance.provider_events enable row level security;

revoke all on schema river_finance from public, anon, authenticated;
grant usage on schema river_finance to service_role;
revoke all on all tables in schema river_finance from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema river_finance to service_role;
alter default privileges in schema river_finance revoke all on tables from public, anon, authenticated;
alter default privileges in schema river_finance grant select, insert, update, delete on tables to service_role;
