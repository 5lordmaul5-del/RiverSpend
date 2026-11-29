# RiverSSAI modular architecture — RC423 foundation

This is the implementation contract and incremental delivery plan for RiverNova. A module is operational only when its runtime adapter, tests and integration are verified; registry entries alone are not implementations.

## Modules and contracts

| Module | Responsibility | Contract / initial boundary |
|---|---|---|
| River Brain | model routing, prompt orchestration, inference | request/response; model adapters; explicit timeouts; no tool execution from model text |
| River Vision | image intake and analysis | typed image input; bounded size; MIME verification; no image model claimed until wired |
| River Video | video processing | bounded upload; frame sampling; audio extraction as optional pipeline; jobs and status |
| River Voice | speech recognition and synthesis | audio input/output; explicit language; optional streaming |
| River Memory | durable recall | user-scoped storage; retention/export/delete; retrieval abstraction |
| River Tools | operational capabilities | allowlist, schemas, approval policies, audit, timeouts and isolated workers |
| River API | application boundary | versioned endpoints, auth, request validation, rate/size limits |
| RiverCloud | deployment/storage/worker infrastructure | independently deployable services, observability, backups, recovery |
| River Fortress | identity, permissions, safety and security | least privilege, isolation, secrets handling, audit and abuse controls |

## Integration sequence

1. RC423: publish this contract and a machine-readable module registry; test completeness and dependency edges.
2. RC424: make the Brain adapter robust for local llama.cpp/Ollama; timeout and error handling.
3. RC425: user-scoped Memory, API contract, CRUD and deletion/export tests.
4. RC426: Fortress authorization policy shared by endpoints and workers.
5. RC427: typed Tool registry with schema validation and approval gates.
6. RC428: River Vision adapter interface, upload validation and tests; model adapter only after model/runtime availability is verified.
7. RC429: River Voice adapter interface and bounded audio contracts.
8. RC430: River Video asynchronous jobs and sampling contract, followed by adapter integration.
9. RC431+: Cloud deployment and app/site integration, integration tests, monitoring and documented recovery.

## Verified status snapshot

- The local harness includes a local model adapter, SQLite keyword memory, authenticated ask/memory routes and synthetic task execution.
- The harness is local development infrastructure, not a public production API.
- Image/video/audio handling, semantic memory, real tool orchestration, multi-user production isolation and deployment are not yet verified as implemented.
- No claim of a running Android inference is made by CI alone; device execution must be independently tested.

## RC443 — Independence target: no mandatory Vercel, GitHub, or Supabase runtime

The architecture must make these services optional conveniences, not runtime dependencies. GitHub may remain a code-hosting mirror and CI source during transition, but RiverNova must be capable of running and being updated from an independently controlled repository and build system.

### Replacement boundaries

| Current dependency or service | Independent replacement target | Required proof before closure |
|---|---|---|
| Vercel hosting/serverless | RiverCloud self-hosted web/API deployment on a user-controlled host; containerized build; reverse proxy; health checks | reproducible build, deploy/rollback procedure and smoke test without Vercel |
| Supabase database/auth/storage | RiverDB (PostgreSQL), RiverFortress identity/session service, local object storage with a documented backup/restore | migrations, auth tests, backup restore, no Supabase client/service keys required by core |
| GitHub repository/actions | Git mirror under user control (e.g. self-hosted Forgejo/Gitea) and self-hosted CI runner; GitHub remains optional mirror | clean clone, build/test and update from independent source |
| Paid/external AI API | local model adapter (llama.cpp/Ollama), optional provider adapter behind the same contract | successful inference with provider credentials absent; clear model/resource diagnostics |
| Hosted AI memory | RiverMemory on local/owned DB and local files, user-scoped | persistence/restart, export, delete and isolation tests |

### Mandatory architectural rules

1. Keep provider/hosting/database adapters behind narrow interfaces; app UI must not directly depend on provider-specific SDKs.
2. Never require external API credentials to boot the local core or run its offline synthetic test suite.
3. Secrets stay outside Git and logs; local identity/bootstrap must be clearly marked development-only and not accepted as production identity.
4. Production public access is not enabled by exposing a local loopback service; it requires a reviewed auth boundary, TLS, rate limiting, and operational monitoring.
5. Do not migrate live data, alter production credentials, create cloud resources, deploy, or spend as part of this branch work without explicit authorization.
6. Independence is considered achieved only after a documented cold-start test on a user-controlled environment with Vercel, Supabase and GitHub unavailable.

### Closure milestones

- RC443: independence architecture and dependency inventory (this section).
- RC444: adapter boundaries and offline test contract.
- RC445: local/site API gateway and runtime integration.
- RC446: memory persistence, isolation and restart verification.
- RC447: web and mobile client integration using the shared gateway contract.
- RC448: RiverCloud/RiverDB/RiverFortress self-hosted package and recovery docs.
- RC449: independent-source build, cold-start and end-to-end closure checklist.

This roadmap is a testable goal, not a claim that the replacements are already running.

## RC444 — Closure audit: evidence gates and current blockers

This audit is intentionally closure-oriented. It distinguishes automated checks from runtime claims.

### Confirmed source-level facts
- `start-nova.sh` bootstraps a synthetic local-development JWT bundle when absent, restricts the runtime host to loopback, preflights the selected model endpoint and refuses to download models automatically.
- `river_ssai_runtime.py` assembles authenticated synthetic task intake/worker, local AI adapter and SQLite memory.
- `rc421_live_smoke.py` exercises health, a model response, memory save and a subsequent recall request in the same runtime process.

### Evidence gaps (must not be represented as passed)
- The smoke script does not stop and restart the runtime process between memory save and recall; persistence-across-restart is therefore not proven by this script.
- The local runtime still uses synthetic development identity; it is not production identity/authentication.
- The site chat API and frontend have previously been identified as Supabase/provider-dependent. A real independent site-to-local-runtime gateway has not been proven.
- CI success is not evidence of inference on the user's Android device or of a self-hosted cold-start without external services.

### RC444 acceptance gates
1. Offline synthetic tests pass without external provider credentials or network dependency (except tests explicitly exercising a local model endpoint).
2. The live smoke test reports each distinct stage separately: health, inference, memory write, memory recall; never label same-process recall as restart durability.
3. A separate restart test procedure must write a unique memory marker, stop the runtime, start it again against the same database path, and verify exact recall; report the test as device/runtime dependent if CI cannot orchestrate it.
4. Public/site integration remains blocked until an explicit authenticated gateway, TLS, rate limiting, and exposure review are implemented; do not expose loopback directly.
5. RC444 is considered complete only when its tests and evidence are run and recorded, not merely when this audit document exists.

This audit is a source/documentation change and does not claim that the gates have passed.
