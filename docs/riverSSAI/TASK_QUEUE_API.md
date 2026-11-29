# RiverSSAI Mission Queue API

Authenticated endpoint on the standalone core. Requires `Authorization: Bearer <RIVER_AI_ADMIN_TOKEN>`.

## Enqueue
`POST /v1/tasks` with `Content-Type: application/json`

```json
{"taskType":"research","brief":"A concise task description","scope":"RiverSpend","agentId":"nova"}
```

Allowed task types: research, build, review, test, summarize, risk-check.
Brief is required and capped at 4000 characters. Scope and agentId are bounded.
Response is HTTP 202: this means accepted into the PostgreSQL queue, not completed.
The queue is not yet automatically drained by the standalone HTTP server; a worker runner integration and local model acceptance test are the remaining operational gate.

## Status
Queue table: `river_ssai_task_queue`. Administrative DB inspection is currently required to inspect status/result.

## Runner process
Start a separate runner from the repository root after installing dependencies and configuring DATABASE_URL and local model settings:

`node infra/river-ai/queue-runner.mjs`

The runner polls the queue, invokes the configured local OpenAI-compatible model, records results and uses scheduled retry delays. It runs one task at a time per runner process. Running multiple runner instances is supported by row-locking claims, though concurrency and crash recovery remain separate operational hardening items. The runner is not started by the HTTP server.

## Lease-based recovery
Claims assign a lease (default two minutes). Before each claim, the queue helper recovers expired running leases: tasks with attempts remaining are returned to the queue; exhausted tasks are marked failed. Completion and retry transitions clear the lease. Lease recovery is implemented in the helper and SQL migration but needs PostgreSQL integration testing.
