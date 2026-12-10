# RiverSSAI — RU-004 Agent & Tool Registry

**Status:** metadata registry and authorization tests implemented; no tool execution adapter or production integration.

## Purpose

RU-004 introduces a controlled inventory of RiverSSAI agents and tools. Each agent has an explicit tool allowlist. Each tool declares its target service, required scope, enabled state and permitted input keys.

## Invocation boundary

Before an adapter can execute a tool, the caller must:
1. Resolve the agent and tool from the registry.
2. Confirm both are enabled and the tool is allowlisted for that agent.
3. Reject arguments outside the tool's declared input-key allowlist.
4. Pass the verified principal through River Shield, including session validity, revocation and an explicit unexpired grant for the target service and scope.

The helper returns an authorization decision and a frozen invocation descriptor. It never imports, evaluates, launches or executes tool code.

## Security guarantees and limitations

- Unknown agents/tools, disabled entries, malformed arguments and unapproved keys are denied.
- A principal scope alone is insufficient; River Shield also requires an explicit grant.
- No shell, filesystem, network, payment, database-write or credential-management capability is enabled by this increment.
- Argument keys are constrained, but adapters must still validate value types, lengths, schemas and resource limits.
- Registry metadata is in-memory and code-defined here; dynamic registration, persistence, signed manifests, rate limits and audit persistence are not implemented.
- The API caller must authenticate the session and verify issuer, audience, signature and revocation state before constructing a principal.
- A successful authorization is not proof that a tool ran or that its result is trustworthy.

## Next integration gates

Add typed per-tool input schemas, a server-side adapter interface with timeouts and output limits, audit emission, rate limiting, and isolated execution. Require explicit human approval for destructive, financial, external-publication, credential or real-data actions.
