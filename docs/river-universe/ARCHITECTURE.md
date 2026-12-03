# RIVER UNIVERSE — architecture foundation

**Project:** RIVER UNIVERSE  
**Direction:** open digital ecosystem built on shared RiverSpend foundations  
**Status:** architecture baseline and service catalog; not a production platform

## 1. Product definition

RIVER UNIVERSE is an interoperable family of digital services, applications and developer capabilities. It is built over the existing Internet and can use self-hosted River infrastructure. It is not a replacement physical Internet, a traffic-redirection system, or a claim that RiverSpend can control third-party networks. Participation is voluntary and services remain reachable through ordinary standards-based connections.

The platform has two goals:

1. Give people one coherent place to discover and use River services.
2. Let independent developers and organizations publish interoperable services without surrendering ownership of their data or identity.

## 2. Architectural layers

| Layer | Responsibility | First implementation boundary |
|---|---|---|
| River Core | Versioned contracts, configuration, service registry and shared primitives | Static registry and contract tests |
| River Identity | Accounts, sessions, consent and portable identity | Separate service; no shared master session secret |
| River Shield | Authorization policy, abuse controls, audit evidence and security review | Deny-by-default policy interfaces |
| River Network | Authenticated service-to-service communication and future federation | Private network first; federation is a later milestone |
| River Intelligence | RiverSSAI, local model routing, specialist agents and RiverCommander | Reuse existing runtime; do not fork model orchestration |
| River Cloud | Object storage, backup and restore | Local self-hosted prototype; no public exposure by default |
| River Store | Signed app catalog, review, distribution and update metadata | First-party catalog before third-party publishing |
| River Services | Search, browser, mail, maps, video and Signals | Independently deployable services behind versioned APIs |
| River Economy | RiverSpend Shop and payment-provider integrations | No custodial wallet or unlicensed payment processing |

## 3. Shared platform rules

- **One source of truth:** `lib/riverUniverse/serviceRegistry.mjs` is the initial machine-readable catalog. Product pages and future control panels must derive service status from it rather than inventing readiness claims.
- **No false readiness:** `prototype` means code or a lab path exists; it does not mean public, secure, production-ready or independently audited. `planned` means not implemented as a verified service.
- **Independent services:** each service owns its API and data boundary. Cross-service calls use versioned contracts and explicit authorization.
- **Least privilege:** services receive only the credentials and data scopes they need. Secrets never enter the registry, source control or client bundles.
- **Portable data:** export, deletion, retention and migration policies are designed before public onboarding.
- **Local-first, not local-only:** local execution is preferred where practical; external providers are explicit, optional and policy-controlled.
- **Secure distribution:** River Store must verify publisher identity, signed artifacts, permissions, provenance, update channels and revocation before third-party publishing.
- **Open interoperability:** use documented HTTP APIs and established formats. Federation is introduced only after identity, trust, abuse handling and revocation are specified.

## 4. Initial service maturity

The registry currently labels River Core, River Cloud, River Git, River AI, RiverCommander, RiverSpend Shop and River Signals as `prototype`. This is a planning classification, not a production certification. The remaining services are `planned`.

The registry also records exposure intent. `local-only` and `private-network` are not public Internet endpoints. `public-planned` is a future target, not permission to expose a service now.

## 5. Trust and network boundaries

1. Public clients must not connect directly to databases, model runtimes, object-store administration or worker control sockets.
2. Identity, payment and signing secrets stay server-side and are scoped per service.
3. RiverCommander code execution must use an isolated runner with resource, filesystem and network policy; a command allowlist alone is not a sandbox.
4. Third-party apps run under explicit permissions and revocable identities; they do not inherit RiverSpend operator privileges.
5. The initial self-hosted Compose stack remains a local lab. No Internet exposure, production data migration or cutover is implied by this architecture.

## 6. Delivery sequence

### RU-001 — Service registry (this increment)
Create and test the canonical service catalog, dependency graph validation and maturity labels. Acceptance: unique IDs, valid dependencies, no cycles, frozen definitions and deterministic lookup.

### RU-002 — Core contracts
Define versioned health, capability, identity and error envelopes. Add compatibility tests before wiring services together.

### RU-003 — Identity and Shield boundary
Specify account lifecycle, sessions, consent, service scopes, revocation and audit events. Do not expose public onboarding until abuse and recovery paths are tested.

### RU-004 — Developer and app distribution
Build first-party River Store catalog, artifact signing and update metadata. Third-party publishing follows only after sandbox, publisher verification, review and takedown flows.

### RU-005 — User-facing services
Deliver Search, Cloud, Signals, Mail, Maps and Video as separate, testable services, prioritizing user value and operational feasibility.

### RU-006 — Federation
Allow independently operated River nodes to exchange authenticated, scoped requests. Federation requires explicit trust, rate limits, revocation and incident response.

## 7. Non-goals for this foundation

- No replacement for DNS, TCP/IP, mobile carriers or the global Internet.
- No interception or redirection of third-party traffic.
- No promise to reproduce Google, Apple or other global infrastructure immediately.
- No public launch, production deployment, account migration, real payment activation or third-party app execution.

## 8. Acceptance gates

Every service moves from `planned` to `prototype` only with source code and automated tests. It moves beyond `prototype` only after documented runtime tests, security review, backup/restore where stateful, monitoring, privacy and support procedures, and an explicit release decision. A green unit-test workflow alone never certifies production readiness.
