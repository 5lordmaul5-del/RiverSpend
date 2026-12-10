# River Universe — core service contracts (RU-002)

**Contract version:** 1.0.0  
**Status:** implementation and automated validation; not a production certification.

Every River service uses the same small, versioned envelopes for health, capabilities and safe errors. These contracts are transport-neutral and can be returned by HTTP APIs, local processes or service adapters.

## Health envelope

Required fields: `contractVersion`, `serviceId`, `status`, `version`, `checkedAt`, `dependencies`.

- Status is one of `healthy`, `degraded`, `unavailable`.
- Timestamps are canonical UTC ISO-8601 strings with millisecond precision.
- Dependencies report service ID and their current status.
- A healthy API must not claim its dependencies are healthy unless it has checked them.

## Capability envelope

Required fields: `contractVersion`, `serviceId`, `capabilities`, `authSchemes`.

- Capability identifiers are stable lowercase tokens, for example `objects.read` or `backup.export`.
- Authentication schemes are explicitly declared: `none`, `bearer`, `session`, `mtls`.
- Capabilities describe supported operations, not user permissions. Authorization is still checked for every request.

## Error envelope

Required fields: `contractVersion` and `error` containing `code`, `message`, `retryable`, `requestId`, `occurredAt`.

- Error codes are stable uppercase identifiers; clients must branch on codes, not message text.
- Messages are short and safe for clients. Do not include credentials, tokens, SQL, stack traces or private data.
- Internal diagnostics belong in access-controlled server logs, correlated by request ID.
- `retryable` is a hint, not a guarantee; callers still apply bounded retries and backoff.

## Compatibility rules

- Additive optional fields require a documented minor contract revision.
- Removing or changing the meaning of a required field requires a new major contract version.
- Unknown contract versions are rejected rather than guessed.
- Contract tests run without Vercel, Supabase or external AI providers.

These contracts are shared foundations for RiverSSAI, RiverCloud, RiverDB, RiverGit and future River services. They do not expose databases, model runtimes or storage administration directly to public clients.
