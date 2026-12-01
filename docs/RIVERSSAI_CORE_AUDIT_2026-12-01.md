# RiverSSAI Core audit — 2026-12-01

## Scope and evidence
Inspection of source files at commit 9a6a2e1c9b1bd312bb5648dcc2be5d57ef3ed83b:
- pages/api/river-ai/chat.js
- pages/river-ai.js
- docs/RIVERSSAI_ULTRA_20_SPEC.md
- package.json

This is a source-inspection audit, not a runtime test, deployment verification, or security certification.

## Executive conclusion
RiverSSAI 10.0 is a functional-looking chat frontend and server API scaffold using Supabase authentication/memory and a Groq-compatible chat-completions provider. It is not yet a self-contained autonomous AI system or tool-using agent. The Ultra 20 specification explicitly lists several capabilities as future phases.

## Verified implemented in inspected source
- Frontend chat, login via Supabase OTP, session access token, local conversation persistence and install prompt/PWA elements.
- API accepts POST only and validates bearer session via Supabase auth.getUser.
- Owner access is gated by a row in river_ai_owner_access with tier nova_ultra_power_mega.
- Model call to Groq OpenAI-compatible endpoint, configurable model and timeout.
- Bounded team mode: selected specialist prompts, up to three concurrent calls, then Nova synthesis; configured group size is limited to 2/4/8/10/20/30 (MAX_AGENTS registry is 30).
- Read and write of user-scoped memory rows in river_ai_memories.
- Error responses for missing configuration, auth, provider rate limit, timeout and provider failures.

## Critical gaps / defects / risks
1. **No real tool execution:** specialist prompts are role descriptions. No GitHub/Vercel/DB/browser/tool adapter is called from the chat endpoint.
2. **No durable job lifecycle:** requests are synchronous. No job queue, resumable task, cancellation, progress events, or retry/backoff system.
3. **Memory is not semantic or curated:** latest 12 rows are fetched, capped text is injected into context; every chat stores both user and assistant messages. No retention, deduplication, deletion UI, relevance ranking, or provenance validation shown here.
4. **Team selection is heuristic:** keyword scoring only. Ties use registry order; prompt matching can select irrelevant specialists. Team reports are small token-limited summaries and synthesis.
5. **Provider dependency:** endpoint requires Groq key and Supabase URL/service-role key. Missing config returns 503; no provider fallback or independent runtime.
6. **Security verification incomplete:** source confirms owner-tier check and auth flow, but this audit did not inspect database policies/schema, secrets configuration, rate limiting, abuse controls, browser runtime, or penetration tests. The service-role key is server-side in the inspected handler; deployment exposure cannot be verified from source alone.
7. **Request validation limited:** messages are filtered to role/content and truncated; broader validation of request size, teamSize/agent and rate limits needs testing/implementation.
8. **Operational observability absent from this endpoint:** no durable task trace, per-call usage/cost telemetry, structured audit record, or user-facing job status shown.
9. **Tests not evidenced:** package scripts show build only; no test/lint script in the inspected package.json. Runtime and security tests were not run.

## Status matrix
- Chat UI: source present; runtime unverified.
- Auth/owner gate: source present; database behavior/runtime unverified.
- Provider inference: source present; credentials/provider runtime unverified.
- Specialist registry: present (30 profiles); not independent agent processes.
- Team orchestration: bounded sequential synthesis with concurrent specialist calls; runtime unverified.
- Memory: simple DB read/write; not tested for isolation or retention.
- External tools: NOT IMPLEMENTED in inspected chat route.
- Durable autonomous tasks: NOT IMPLEMENTED.
- Canva integration: NOT IMPLEMENTED in inspected evidence.
- Independent operation without Supabase/provider: NOT IMPLEMENTED.
- CI/build/test status: NOT VERIFIED.

## Closure order (minimum practical path)
A. Add test harness and validate API/auth/input/provider behavior; ensure dependency lockfile and test scripts.
B. Add rate limiting, request bounds, and structured server-only diagnostics.
C. Implement a versioned tool registry with safe read-only adapters and per-tool permissions; start with GitHub and project-file retrieval.
D. Add explicit approval gate and audit trail for write-capable actions.
E. Implement durable task records/queue, progress, retries/backoff and cancellation.
F. Improve memory retrieval, controls, retention and isolation tests.
G. Canva: use a supported OAuth/API integration or approved connector workflow; document scope, tokens, and achievable design actions. Do not claim Canva integration until tested.
H. Runtime validation, acceptance tests, and a deployment handoff; deployment remains owner-approved.

## Verdict
The audit is CLOSED as a source-inspection deliverable with findings recorded. The engineering work to turn this baseline into a verified, tool-capable Core remains OPEN. No main branch, merge, deployment, live data, credentials, or billing changes were made.
