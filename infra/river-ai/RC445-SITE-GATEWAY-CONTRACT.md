# RC445 — Site Gateway Contract (first implementation boundary)

Status: contract scaffold only; no production routing is changed by this file.

## Purpose
Decouple the RiverSSAI web client from hosted AI/database vendors. The client must target a River API gateway, never a local model endpoint or vendor SDK directly.

## Proposed gateway contract
- POST /api/river/v1/ask
- JSON request: { "message": string, "conversation_id"?: string }
- JSON response: { "answer": string, "conversation_id": string, "request_id": string }
- GET /api/river/v1/health (no sensitive diagnostics)
- POST /api/river/v1/memory/export and /delete are future authenticated endpoints, not implemented here.

## Required controls before exposing gateway
1. Authentication via RiverFortress (not synthetic development JWT).
2. Authorization and per-user memory isolation at the server boundary.
3. TLS termination, rate limits, request/response size limits and abuse controls.
4. No secrets in browser code; model access server-side only.
5. Explicit timeouts, safe errors, request IDs, redacted logs.
6. Adapter configuration for local model backends; no mandatory Groq/OpenAI/Supabase.
7. Test with provider credentials absent and with gateway unavailable.
8. Do not expose loopback-only runtime to the public Internet.

## Current site blockers observed in source
- pages/river-ai.js imports Supabase client, uses hosted auth and access checks, and calls /api/river-ai/chat.
- pages/api/river-ai/chat.js requires Supabase service credentials and GROQ_API_KEY; owner access and memory are vendor-backed.
- lib/supabase.js initializes the browser client from environment variables.

## Safe migration sequence
A. Build vendor-neutral gateway server adapter and tests.
B. Define RiverFortress authentication adapter (production implementation requires review).
C. Implement user-scoped RiverMemory storage adapter and isolation tests.
D. Introduce client API abstraction and feature flag; preserve current route as fallback during development only.
E. Run offline and runtime tests, then remove hosted provider coupling only after verification.

## Acceptance evidence
This scaffold is not an implementation of authentication, inference, memory, or public routing. RC445 is not closed until those components are implemented and tested.