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
5. From the repository root, run `npm run riverdb:migrate` with `RIVERDB_DATABASE_URL` set to this isolated local database.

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
push and other features. CI creates a short-lived connection pool only against its disposable PostgreSQL
service; it does not create persistent or production database credentials. The runtime adapter remains dependency-injected. The PostgreSQL driver is now
installed and locked, and the API authorization bridge is implemented; secret
storage, a narrowly scoped database login, and a private database are still
required before runtime traffic can use RiverDB.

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


## SpaceSignals server-side API bridge

A fail-closed Next.js API bridge now exists at `pages/api/riverdb/signals/[...action].js`:

- `GET /api/riverdb/signals/conversations` — list the caller's active conversations.
- `GET /api/riverdb/signals/messages?conversationId=<uuid>&limit=50&before=<uuid>` — list messages for an active member.
- `POST /api/riverdb/signals/messages` — send a text message.
- `POST /api/riverdb/signals/read` — mark a received message as read.

Every request requires a Bearer access token. The server verifies it with the existing Supabase Auth admin client, maps the verified Supabase subject to an internal RiverDB identity, and ignores client-supplied user IDs or authentication flags. Responses are not cacheable and database errors are not returned verbatim.

### Runtime prerequisites — not yet provisioned

The API intentionally fails closed until all of these are supplied in a server-only environment:

- `RIVERDB_DATABASE_URL`: private PostgreSQL connection string for a dedicated LOGIN role that is a member of `riverdb_app`.
- `RIVERDB_POOL_MAX` (optional, defaults to 5).
- `RIVERDB_SSL=require` when the private provider requires TLS with certificate verification.
- Existing Supabase server URL and service-role/secret key for token verification.

The Node PostgreSQL driver `pg` is now declared in `package.json` and locked in `package-lock.json`. The API still returns a controlled 503 until a private database connection and its server-only credentials are configured. Do not copy credentials into source code or browser-visible `NEXT_PUBLIC_*` variables.

Migration `005_signals_app_privileges.sql` grants the application group role only the specific read/insert/delete operations required by identity resolution and the initial chat API. It does not create a LOGIN role or password. Apply migrations 001–005 only to an isolated RiverDB development/preview database after its owner has reviewed the target; never apply them to the existing Supabase database.

The current SpaceSignals page is not switched to these endpoints. Supabase remains the active chat store for all users; this bridge is an isolated server-side integration surface pending private DB provisioning, server-only credentials, and two-account preview tests.


## Checksum-aware migration runner

Run pending SQL migrations in filename order with:

```sh
RIVERDB_DATABASE_URL='postgresql://…' npm run riverdb:migrate
```

The runner records a SHA-256 checksum for each applied migration. Re-running it skips an unchanged migration; a changed checksum or an existing legacy ledger row without a checksum stops execution for manual review. The runner requires an explicit `RIVERDB_DATABASE_URL` and does not create a database or credentials. Use only an isolated RiverDB development/preview database; never point it at Supabase or production.

## Conversation lifecycle — migration 006

Migration `006_signals_conversation_lifecycle.sql` adds a normalized unique
pair key for direct conversations and the membership indexes/constraints needed
by the server-side lifecycle adapter. It backfills only legacy direct chats with
exactly two active members; ambiguous historical conversations are left
unclassified rather than guessed.

The adapter now exposes these server-side operations:

- create or reuse a direct conversation for a user pair;
- create a group with one owner and validated active members;
- list active and historical membership records for an active member;
- add members, remove members (soft leave), and change member roles;
- transfer group ownership; a group owner must transfer ownership before leaving;
- leave a direct conversation or a group as a non-owner.

The API bridge exposes corresponding authenticated actions under
`/api/riverdb/signals`: `direct`, `groups`, `members`, `member`,
`ownership`, and `leave`. The caller identity always comes from verified
server authentication, never from request JSON. Group membership mutations
are transactional and require owner/admin authorization; only the owner may
change roles or transfer ownership. Membership history is retained with
`left_at` rather than physically deleting rows.

This is still an isolated integration surface. The existing SpaceSignals page
continues to use Supabase, and no user traffic has been switched. CI exercises
the lifecycle contracts against mocks and the disposable PostgreSQL service.


## Message lifecycle — migration 007

Migration `007_signals_message_lifecycle.sql` adds a sender-scoped client
message key with a partial unique index. A client retry using the same key
returns the original message rather than creating a duplicate. The server
accepts the key as an idempotency token; it does not trust a browser-supplied
sender identity.

The adapter and authenticated API now provide:
- idempotent text message send, requiring active conversation membership;
- text edit by the original sender while the message is not deleted;
- soft deletion by the original sender, clearing body and attachment references
  while retaining a tombstone for conversation history;
- bulk read receipts for incoming messages in a conversation;
- unread counts grouped by conversation for the authenticated user;
- existing descending cursor pagination, constrained to the same conversation.

The API actions are `PATCH/DELETE /api/riverdb/signals/message`,
`POST /api/riverdb/signals/read-conversation`, and
`GET /api/riverdb/signals/unread`. Existing single-message read receipts remain
available. Attachments are not uploaded or deleted from object storage by this
increment; it only clears references in the isolated database. The SpaceSignals
frontend and production traffic remain on Supabase pending separate integration
and two-account preview validation.


## Current SpaceSignals screen lifecycle controls

The existing SpaceSignals page remains backed by Supabase until RiverDB is
provisioned and the conversation identity/data migration is separately tested.
The screen now exposes sender-owned text edit and soft-delete controls through
the authenticated RPCs in
`20261207120000_signals_message_edit_delete_lifecycle.sql`. The UI displays
edited and deleted states, and keeps ENIGMA ciphertext out of the plaintext
edit path. Existing send retry identity, conversation read marking, unread
refresh and chronological loading remain in the current screen.

This is an intentional staged bridge: the RiverDB message lifecycle API is
implemented and tested independently, but it is not falsely presented as the
active store for existing conversations. A controlled RiverDB screen cutover
still requires private database provisioning, identity/conversation mapping,
and two-account end-to-end validation.


## WebRTC call signaling — migration 008

When the isolated RiverDB feature flag is enabled, SpaceSignals routes call-control
messages through `/api/riverdb/signals/call-signals`. The API authenticates the
Supabase bearer token, resolves the recipient to a RiverDB identity, and permits
signaling only between active members of a direct conversation.

The `signals.call_signals` table stores only short-lived SDP/ICE and call-state
envelopes. Rows expire after two minutes; media remains peer-to-peer through
WebRTC and is never proxied through RiverDB. The recipient polls the authenticated
endpoint and acknowledges each envelope. Group calling is not included in this
increment.

This is an isolated integration change. It does not activate the RiverDB feature
flag, provision a private database, configure TURN credentials, or enable
background push delivery for RiverDB calls. A real two-account/two-device call
test is still required before declaring the feature production-ready.


## RiverDB message attachment metadata

The existing `signals.messages` attachment columns are now wired through the authenticated API and SpaceSignals screen. The browser requests a one-time upload ticket from the authenticated RiverDB API. The server checks active conversation membership and generates an object path under the verified Supabase subject before issuing the signed token. The browser uploads bytes to the existing private `signals-private-media` bucket using that token; RiverDB then stores the object path and validated file metadata. Reads are signed server-side only after membership and message-reference checks. Message deletion tombstones the row and best-effort removes the object.

No new migration is needed because the base message schema already contains the attachment columns. This is a staged integration: object storage remains Supabase, while message metadata is written to RiverDB. It does not yet migrate binary objects to an independent RiverSpend storage service, and ENIGMA encrypted attachment support remains blocked pending the key-exchange work.
