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

## Current verified status snapshot

- Local inference has been demonstrated by the user on Android with llama.cpp/Qwen through its HTTP API, separately from repository CI.
- Current repository local harness includes a local model adapter, SQLite keyword memory, authenticated ask/memory routes and synthetic task execution.
- The existing harness is local development infrastructure, not a public production API.
- Image/video/audio handling, semantic memory, real tool orchestration, multi-user production isolation and deployment are not yet verified as implemented.

No production credentials, production data, external services, spending, deployment or main branch changes are authorized by this plan.
