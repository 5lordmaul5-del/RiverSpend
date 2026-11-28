# Nova / RiverSSAI local acceptance status

Branch: `feat/river-ssai-v1-seven-milestones-startup-2026-11-28`

## Repository evidence (readback verified)
- Standalone HTTP service and PostgreSQL persistence are defined in the local infrastructure.
- API exposure is loopback-only in Compose; Ollama is not published externally.
- Separate liveness (`/health`) and readiness (`/ready`) checks exist.
- Readiness checks database connectivity and the configured Ollama model tag.
- Startup waits for readiness; Compose healthcheck targets readiness.
- Request body/type limits, bounded model timeout, token comparison, chat concurrency guard, transactional memory/audit writes, and bounded configuration are implemented.
- Static audit script checks these configuration and source-code assertions.

## Required owner-environment verification (not yet executed here)
1. Install Docker Compose and ensure sufficient disk space and memory.
2. Copy `.env.example` to `.env` and set a unique admin token (32+ characters) and database password. Never commit `.env`.
3. Run `infra/river-ai/audit-riverssai-config.sh`.
4. Start the local stack using the documented startup script; it may download model weights and require network access.
5. Confirm Compose services are healthy and `/ready` returns HTTP 200.
6. Run `infra/river-ai/test-riverssai-v1.sh` and capture the full output.
7. Verify authenticated chat, memory persistence across restart, unauthorized rejection, rate limiting, and recovery tests.
8. Record machine specifications, model tag, test results, and any failures before considering activation.

## Release/activation gate
Do not claim Nova is running or operational until owner-environment acceptance tests pass. Do not merge, deploy, cut over, spend funds, change live credentials/data, or perform irreversible actions without explicit authorization.
