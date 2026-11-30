# RiverSSAI Completion Track — Consolidated Delivery

Purpose: stop fragmenting delivery into endless RC micro-increments. RC labels remain internal test markers; they are not a project-length estimate.

## Closure phases (5)

1. **Local runtime and bootstrap — CLOSED only when** clean-machine setup, config validation, one-command startup, stop/restart, diagnostics, and recovery are exercised together in an isolated test.
2. **Core services — CLOSED only when** API contracts, worker/orchestrator, task queue, error handling, and persistence operate as one local runtime.
3. **Memory — CLOSED only when** persistent restart, owner isolation, CRUD/export, retention, validation, and Brain integration tests pass together.
4. **Safety and resilience — CLOSED only when** privacy boundaries, loopback restrictions, safe defaults, recovery, logging/redaction, and fail-closed behavior are covered.
5. **Release candidate — CLOSED only when** consolidated suite is green, install/start instructions are usable by a non-programmer, known limitations are documented, and a final read-only status audit is completed.

## Delivery rule
- Work in consolidated batches, not separate RCs for every small test.
- Each phase gets one concise report, one integrated test run, and one closure decision.
- Reopen a closed phase only for a verified defect or a change that invalidates its evidence.
- Keep changes on the development branch. No main, merge, deploy, credentials, real data, external provisioning, or spending.

## Current status
- Memory owner-scoped SQLite implementation and Brain integration exist in the branch; RC483/RC484 tests have been added and wired into the local-bootstrap workflow.
- CI for the latest commit has not yet been verified.
- Therefore Memory is **in progress**, not closed. Next work should batch the memory checks and then advance to the next phase; avoid further micro-RC numbering.


## Consolidated gate update (development branch)
- The consolidated local gate now includes a loopback HTTP boundary hardening batch covering duplicate JSON keys, non-finite JSON constants, invalid identity, transfer-encoding rejection, oversized task payload rejection, loopback binding restrictions, and worker-slot limits.
- These are authored tests, not evidence of execution. Phase closure still requires the gate to run successfully and the Android/local model smoke to be exercised on a real device or host.


## Consolidated gate repair (latest)
- The validation shell script was rewritten with proper line breaks after source inspection found a literal `\\n` sequence that would have prevented the intended final security-test commands from being parsed as separate shell lines.
- Workflow now includes `bash -n` syntax validation before executing the consolidated gate.
- This repair is committed but still awaits CI execution evidence; no phase is marked closed based on source inspection alone.


## Memory search boundary refinement
- Memory search HTTP endpoint now rejects duplicate `q` parameters and unexpected query parameters rather than accepting ambiguous input.
- Regression checks were added to the hardening batch. Execution remains pending verified CI/runtime evidence.


## Fail-closed backend handling
- Identity-verifier exceptions now fail as invalid identity instead of escaping the HTTP handler.
- Memory search/save backend failures return generic service-unavailable responses; diagnostic logs contain exception class only.
- Regression checks cover generic 503 responses without backend detail leakage. Test execution is still pending.


## Integrated memory and local AI alignment (review batch)
- Updated the local AI integration test to use the current owner-scoped RiverMemory/RiverBrain contract and verify authenticated owner isolation through HTTP routes.\n- RiverMemory now explicitly closes SQLite connections after each operation rather than relying on garbage collection.\n- These are code-review and committed changes only; consolidated tests remain unexecuted in this environment.\n

## Memory file-permission hardening
- RiverMemory now explicitly restricts POSIX database file permissions to 0600, including an existing database before it is opened; chmod failures are surfaced rather than silently ignored.
- Regression coverage includes tightening permissions on a pre-existing database file. This is source-level evidence only; test execution remains pending.


## HTTP boundary response and media-type hardening
- JSON body endpoints now require a single `Content-Type: application/json` header (charset parameters are permitted) and response headers include anti-sniffing, frame denial, and referrer-policy protections.
- Added regression tests for media-type rejection and defensive response headers. Test execution is still pending.


## Launcher configuration integrity
- The canonical Nova launcher checks that the local config is a regular file, owned by the current user, and has restrictive POSIX permissions before shell-sourcing it. This prevents accidental exposure and avoids sourcing broadly writable config files.
- Source change committed; launcher execution remains unverified here.


## Worker diagnostics refinement
- Local worker-loop exceptions are now surfaced by exception class only, avoiding token or payload disclosure while preventing silent failure. This is committed source code; runtime execution and consolidated tests remain pending.


## Startup diagnostics usability
- Nova Doctor now treats an unavailable runtime health endpoint before runtime startup as an informational state, rather than a misleading diagnostic failure. Source committed; execution is pending.
