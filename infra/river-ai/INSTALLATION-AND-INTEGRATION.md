# RiverSSAI — First independent installation

This is a **first-run operator guide**, not a production certification. Keep this service private until the gateway/authentication review and live tests are complete.

## Prerequisites
- Linux host or VPS with Docker Engine + Docker Compose plugin.
- RAM and disk sized for the chosen Ollama model (7B models commonly need several GB of RAM; quantization and context length affect this).
- Host firewall: expose only a secured gateway/HTTPS endpoint to clients. Do not expose PostgreSQL or Ollama publicly.
- A unique admin token (at least 32 characters). Do not commit secrets.

## Install
1. Copy `.env.example` to `.env`.
2. Replace both example secrets with generated values and choose a model that fits the host.
3. Start: `docker compose -f infra/river-ai/docker-compose.yml up -d --build`.
4. Download the configured model into Ollama, from the host: `docker exec -it <ollama-container> ollama pull qwen2.5:7b` (container name may vary; inspect `docker compose ps`).
5. Check status: `docker compose -f infra/river-ai/docker-compose.yml ps` and `curl http://127.0.0.1:8787/health`. `/ready` requires the model to be installed and accessible.
6. Never publish the admin token in browser/mobile code. Site and app should call a server-side gateway which stores the token and performs authorization.

## API smoke tests (local host only)
Set `TOKEN` from your local .env without printing it in logs.
- `GET /health` — liveness + DB
- `GET /ready` — DB + model readiness
- `GET /v1/agents` with `Authorization: Bearer $TOKEN`
- `POST /v1/chat` with JSON `{"messages":[{"role":"user","content":"Ciao, sono RiverSSAI"}],"agent":"nova"}`
- `POST /v1/memories` with `{"title":"Test","content":"Test di memoria","category":"test"}`
- `POST /v1/supreme` with `{"brief":"Descrivi un piano di verifica del servizio","taskType":"review","scope":"smoke-test"}`; this **queues** work only. The separate durable worker execution must be installed and verified before claiming queued tasks are being executed.

All protected endpoints use the bearer token. The API is bound to loopback on the host by the compose configuration. Use a reverse proxy/gateway with HTTPS, user/session authentication, origin restrictions, rate limits, request logging without secrets, and authorization before opening it to clients.

## Eight delivery blocks / acceptance
1. Runtime tests: execute `npm run test:river-ssai` in a Node 22 environment; record actual result.
2. PostgreSQL: disposable integration test of schema, enqueue, claim, lock contention, retry, lease recovery, memory persistence.
3. Model: verify Ollama model installation, API compatibility, timeout and error cases.
4. Startup/restart: Docker health, restart policy, graceful shutdown and reboot recovery verified.
5. Operator UI: provide authenticated chat, health status and task list; admin token remains server-side.
6. Website: use server-side River API/gateway route, never direct browser bearer-token access.
7. App: use the same gateway/API contract, store user session securely, never embed admin token.
8. Security/backup: HTTPS, private networking, secrets rotation, database backup/restore drill, access logs and abuse controls.

Blocks are not marked complete until test evidence is recorded. This guide alone does not mean any live deployment or verification has occurred.
