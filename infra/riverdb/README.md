# RiverDB — foundation

RiverDB is the planned independent data layer for the RiverSpend ecosystem. This first increment establishes a local, isolated PostgreSQL 17 development runtime. It does not replace the current Supabase project and does not connect to production.

## Safety boundaries
- PostgreSQL is published only on loopback (127.0.0.1, default port 55432).
- Data is stored in the named Docker volume riverdb_data.
- No production credentials, Supabase keys, user records, or payment data belong here.
- This Compose file does not deploy anything or create a cloud database.
- Do not point production applications at this instance.
- Never commit the real .env; use .env.example as a template.

## First architecture slice
- riverdb: platform metadata and migration ledger.
- identity: reserved for identity mapping; authentication remains with the existing provider until a separately reviewed migration.
- signals: reserved for SpaceSignals domain data.
- market: reserved for RiverSpend Market domain data.
- audit: append-oriented operational event ledger.
- riverdb.service_registry: initial registry of ecosystem services.

The first migration deliberately avoids copying or altering existing Supabase tables. Domain schemas will be introduced incrementally with explicit ownership, retention, indexes, constraints, and tests.

## Local startup
1. Copy .env.example to .env.
2. Replace RIVERDB_PASSWORD with a unique, long random local password.
3. From this directory run docker compose up -d.
4. Verify readiness with docker compose ps and docker compose logs postgres.

The database is reachable locally at 127.0.0.1:55432 by default. Keep the port private.

## Backup and reset
Back up the named volume before any destructive operation. Do not run docker compose down -v unless intentionally deleting all local RiverDB data.

## Next increments
1. Add repeatable migration tooling and checksum validation.
2. Add automated PostgreSQL integration tests for schema, constraints, and least-privilege roles.
3. Design the SpaceSignals domain schema against actual application queries.
4. Add a narrow adapter/API so SpaceSignals can be tested against RiverDB without switching production traffic.
5. Define backup/restore drills and operational monitoring before any real data migration.


## SpaceSignals adapter — isolated integration stage

`src/space-signals-store.mjs` is a server-side adapter contract. It accepts a
node-postgres-compatible Pool by dependency injection and never imports database
credentials into browser code. Its operations cover:

- mapping a verified external auth subject to an internal RiverDB identity;
- listing only conversations for which the principal has active membership;
- listing messages only for active members;
- sending a message as the verified principal (the database trigger independently
  checks active membership);
- recording a read receipt only for a non-sender active member.

The caller must validate the Supabase access token on the server and derive the
external subject from the verified auth response. Never accept a user ID, role,
or authenticated flag from request JSON. The browser must never receive a
PostgreSQL connection string or service credential.

### Current boundary

This increment does **not** switch the SpaceSignals UI or production traffic.
The app still uses its existing Supabase client for chat, auth, media, calls,
push and other features. No RiverDB connection pool or login credential is
created by CI. The runtime adapter is intentionally dependency-injected until
the server-only PostgreSQL driver, secret storage, narrowly scoped database
login, and API authorization layer are configured.

Before a controlled preview integration:
1. Add and lock the PostgreSQL driver in the app dependency manifest.
2. Provision a private RiverDB instance and a dedicated login role that is a
   member of `riverdb_app`; keep credentials in server-only environment secrets.
3. Grant only the exact table/function privileges required by the adapter.
4. Add authenticated server API routes; derive identity from verified auth,
   never from request payloads.
5. Test two distinct accounts, unauthorized membership, direct/group chats,
   message pagination and read receipts in an isolated preview database.
6. Only after parity and backup/restore drills, consider a separately approved
   migration/cutover. Keep Supabase as the active source until then.

### Adapter tests

Run the dependency-free contract tests with:

```sh
node --test infra/riverdb/src/space-signals-store.test.mjs
```
