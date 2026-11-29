# RiverSSAI Mega-Agent architecture (1,000,000,000 virtual agents)

## Intent and honest scale
RiverSSAI is designed to represent a pool of up to 1,000,000,000 agent identities/roles as virtual, on-demand tasks. These are not ten million simultaneously running model instances. Work is dispatched in bounded batches through a finite worker pool, so resource consumption remains limited by configured concurrency, budget, model capacity and timeout.

## Components
- Registry/catalog: agent IDs, descriptions, skills, safety policies, task schemas, versioning.
- Orchestrator: decomposes goals into tasks, selects agents by skills, deduplicates, schedules and aggregates.
- Worker pool: finite workers invoking the selected local/remote model provider; default concurrency is small.
- Memory: explicit task context and opt-in persistent records, with retention controls.
- Budget governor: max task count, tokens, wall time, concurrency and retries; rejects oversized fan-out.
- Audit: records execution status and resource use, not secrets.
- Human approval gates: external actions, financial transactions, publication, destructive changes and live infrastructure changes.

## Initial defaults
- Catalog ceiling: 1,000,000,000 virtual agent profiles (configurable).
- Agents are sharded into hierarchical catalogs (domain, squad, skill, profile); identity registration is lazy and does not allocate a process or model.
- Avoid storing a billion full prompt copies; profile metadata and templates are compact, with prompts composed at task-time.
- Per-run fan-out: 30 specialists (existing limit); batch tasks to a bounded pool.
- Parallel model calls: 1 by default on mobile; configurable up to 2.
- Timeouts, retries and token ceilings per task.
- Registry entries are profiles, not separate processes.

## API design roadmap
1. `GET /v1/agents`: expose catalog counts and capability metadata.
2. `POST /v1/orchestrations`: authenticated goal request; bounded fan-out, returns orchestration ID.
3. `GET /v1/orchestrations/:id`: progress/status.
4. `POST /v1/orchestrations/:id/cancel`: cooperative cancel.
5. Store run/task records and results in PostgreSQL.
6. Add tests for caps, timeouts, cancellation, prompt injection boundaries, auth, audit, and provider failures.

## Safety and reliability
- Never pretend profiles are live autonomous processes.
- Never run unbounded recursive agent creation.
- Agent outputs are untrusted; coordinator validates and synthesizes.
- No agent may independently initiate external irreversible actions.
- Avoid logging admin tokens, secrets, raw personal data.
