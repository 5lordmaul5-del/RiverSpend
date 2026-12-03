# RiverCloud RC-146 — Closure gate (1 December 2026)

This is a factual closure gate for PR #75. It does not mark unverified deployment or external setup as complete.

## Verified baseline
- Branch: `feat/rivercloud-core-2026-11-25`; PR #75 remains draft and isolated.
- Head previously inspected: `77dc5e06faf6403be30b8cd1887a1d4049389ddc`.
- CI history in the PR records successful tests through RC-145 and an isolated API image smoke (#956).
- API prototype accepts proxy headers only from its configured trusted proxy peer; this is a prototype boundary, not a live OIDC integration.
- Compose contains Caddy, oauth2-proxy, the API prototype, a demo upstream, isolated networks and persistent queue volume. Services have not been provisioned on a real host in this closure campaign.

## Closure gates — status
- [x] Isolated API image and loopback smoke documented as successful in run #45918875694 (#956).
- [x] Node tests, restore safety tests, Compose validation, image build, SBOM and fixed HIGH/CRITICAL scan gate documented through RC-145.
- [ ] Configure and verify real OIDC issuer, client and redirect on a staging host.
- [ ] Wire and verify authenticated identity to API routes; validate issuer, audience, groups/roles and revocation behavior.
- [ ] MFA policy and enforcement verified at the identity provider.
- [ ] Provision isolated staging host; firewall, TLS, updates, monitoring and resource/network limits verified.
- [ ] Executor/worker sandbox implemented and exercised on disposable test workloads; execution remains disabled until safe.
- [ ] Encrypt backups with independently stored key material; test scheduled backup and restore on isolated host.
- [ ] External audit delivery, attribution and retention verified.
- [ ] End-to-end collaudo: authenticated operator, queue/plan, approval boundary, isolated worker, audit, backup/restore and failure recovery.
- [ ] Document operational ownership, incident/recovery procedures, resource/cost envelope and migration/rollback plan.

## External blockers
Real OIDC configuration, host provisioning, external audit sink, off-site backup target and provider credentials/authorization cannot be completed or truthfully verified from repository-only CI. Do not invent credentials, provision resources, incur spending, deploy, or migrate production.

## Next implementation order
1. Add provider-independent OIDC configuration validation and test fixtures (no secrets).
2. Add integration tests for the authenticated route boundary, actor attribution, role mapping and revocation contract.
3. Build a disposable worker sandbox test harness with no production targets and bounded resources/network.
4. Implement backup encryption/key handling and restore tests using test-only keys.
5. Produce host provisioning and collaudo automation only after the above tests pass.

No main, merge, production deployment, real-data/credential changes or spending are authorized.
