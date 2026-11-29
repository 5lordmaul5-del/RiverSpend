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
