# RiverSSAI modular agent engine — verification guide

The virtual billion catalog is a scale of **virtual descriptors**, not one billion running processes.

## Module test runner
From the repository root (Node.js 18+):
```bash
bash infra/river-ai/run-agent-tests.sh
```
The runner uses Node's built-in test runner over module test files.

## Database migration
Operational queue and memory tables are created by the separate SQL migration:
```bash
psql "$DATABASE_URL" -f infra/river-ai/operational-memory.sql
```
Do not run against production data without review and explicit approval.

## Current execution boundary
The planner and orchestration cycle create bounded task plans. The worker requires an injected model callback. No shell/tool execution, payment, deployment, or arbitrary external side effects are enabled. A real PostgreSQL plus local-model acceptance test is still required before claiming end-to-end readiness.
