# River Universe — RU-003 Identity & Shield boundary

**Status:** policy primitives and tests implemented; not an authentication provider or production security certification.

## Identity principal

A verified principal contains a stable subject, trusted issuer, bounded scopes and a session validity window. The caller must validate the actual session signature, issuer, audience and revocation state with the configured identity provider before constructing this principal. The helper in this increment does not issue, sign, refresh or authenticate tokens.

## Authorization

River Shield evaluates each service request using four inputs:
1. Verified principal and its scopes.
2. Target service and required capability scope.
3. Explicit service grant for that subject, target and scope.
4. Current time and revocation list.

The result is deny-by-default. A missing grant, expired session, expired grant, revoked subject, malformed principal or missing scope denies access. A scope in a principal alone is not sufficient: the service grant is independently required.

## Revocation

Revocation records identify the subject, time, reason code and authorized actor. Production storage must be append-only or otherwise tamper-evident, access-controlled and replicated. This module validates record shape only; it does not persist revocations.

## Security audit

Audit events carry only event ID, actor, action, target service, outcome, timestamp and request correlation ID. Tokens, credentials, message contents, personal payloads and stack traces are rejected from the event schema. Detailed diagnostics remain in separately protected server logs.

## Production integration gates

- Connect a trusted River ID provider; verify signature, issuer, audience, expiry and key rotation.
- Persist and distribute revocation state with bounded cache lifetime.
- Enforce the policy at every API boundary, not only in the UI.
- Add rate limiting, abuse detection, account recovery and operator break-glass controls.
- Test cross-service authorization, concurrent revocation, replay and clock-skew behavior.
- Complete privacy, threat-model and independent security review before public launch.

No master credential or universal token is introduced. Every service receives narrowly scoped, revocable authorization.
