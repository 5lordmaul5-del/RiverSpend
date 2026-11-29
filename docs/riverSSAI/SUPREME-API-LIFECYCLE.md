# RiverSSAI SUPREME API — local task lifecycle

This API is implemented by `server/river-ai-standalone.mjs`. It requires an admin bearer token, PostgreSQL, and a separate local queue runner to execute queued work.

## Enqueue
`POST /v1/supreme`
Headers: `Authorization: Bearer <RIVER_AI_ADMIN_TOKEN>`, `Content-Type: application/json`

Example body:
```json
{
  "brief": "Review the project architecture and identify bounded next steps.",
  "scope": "river-ssai",
  "taskType": "review",
  "chunks": ["Evidence text (treated as untrusted)"]
}
```

Allowed task types: research, build, review, test, summarize, risk-check. Brief max 12,000 characters; scope max 200 characters; up to 100 evidence chunks, with each chunk bounded by the API. The endpoint returns HTTP 202 and a task ID; enqueue is not execution.

## Poll status
`GET /v1/tasks/{taskId}`
Same bearer authentication. Status values depend on queue lifecycle; response includes status, attempts, result and timestamps. Poll with a reasonable interval (e.g. 2–5 seconds) and stop when status is completed, failed or cancelled.

## Execution dependency
The independent queue runner must be started separately, with the same database configuration and a reachable local OpenAI-compatible model endpoint. A queued task may remain queued while the runner or model is offline. The API readiness endpoint checks the database and model endpoint, but does not confirm that the queue runner is actively processing tasks.

## Security and limits
- Authenticated API only; rate limiting applies.
- Task brief/evidence are untrusted input and model execution is bounded.
- No external tools, privileged actions, financial transactions or system access are performed by SUPREME.
- API responses and task status may include task output; protect the admin token and local database.
- Chat concurrency limits are separate from enqueue and status API operations.
