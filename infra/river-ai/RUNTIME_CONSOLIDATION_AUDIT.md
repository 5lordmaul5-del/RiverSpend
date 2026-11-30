# RiverSSAI runtime consolidation audit

## Verified by source inspection (development branch)
- Root launcher delegates to the canonical infra launcher.
- Canonical launcher checks Python 3.11+, refreshes a local-only synthetic identity/config, checks local model endpoint/model, runs Nova Doctor, then starts the local runtime.
- Bootstrap creates a 32-byte ephemeral JWT key and synthetic local identities, writes the env file with restrictive mode 0600, and makes no network calls.
- Runtime launcher validates required JWT config, key length and loopback binding, checks for an occupied port, compiles selected runtime components and starts runtime.
- Nova Doctor validates loopback-only model/runtime URLs and reports safe diagnostics without printing credentials.
- Termux preflight is read-only and probes local endpoints.
- Brain-memory owner-scoped tests and memory lifecycle batch are now in the workflow.

## Not verified
- Actual end-to-end startup on a clean Android/Termux device.
- A real local model inference request and response.
- CI execution of the latest development-branch workflow commit.
- Runtime health after start and stop/restart recovery.

## Consolidated next actions
1. Trigger/observe a complete CI run of the branch's bootstrap workflow.
2. Fix any test failures in a grouped correction, not per-test micro-RCs.
3. Produce a single Android/Termux smoke test that exercises bootstrap -> doctor -> runtime health -> one local inference -> restart -> memory recall.
4. Only then mark the local-runtime and memory phase closed. No deploy, main, merge, external provisioning, credentials or spend.
