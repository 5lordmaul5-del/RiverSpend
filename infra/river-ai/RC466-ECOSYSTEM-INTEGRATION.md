# RiverSpend Ecosystem Integration — RC466

Status: integration blueprint and test gates (development branch only). This document does not claim live integrations are complete.

## Integration target
One RiverSSAI core exposed through River API and consumed by RiverSpend modules through explicit contracts, permissions, and adapter boundaries. Modules must not access model credentials or internal worker endpoints directly.

## Module map
- RiverSpendShop: product discovery, seller/buyer assistance, listing quality suggestions; never autonomously publish or execute checkout.
- RiverSignals / RiverSpaceSignals: messaging UI and encryption/device-key flows remain client/security boundaries; AI assistance is opt-in, plaintext is not ingested without consent, and encrypted payloads are not treated as readable.
- RiverSpend App: mobile client adapter, authenticated API requests, user-visible consent and error states.
- RiverPay: payment status/help only; no payment credentials or payment execution delegated to model.
- RiverShield: policy/risk explanations and human-review workflow; deterministic security controls remain outside model.
- RiverBox / VIVA Delivery: shipment tracking and workflow assistance via limited adapters.
- RiverFidelity / RSP: points explanation and read-only balances initially; transactional writes remain service-controlled.
- RiverSpace, River Video/Streaming/TV: discovery and content assistance, respecting content and user permissions.
- RiverPark, Games: game/content assistance; rewards and purchases remain server-validated.
- RiverCloud, RiverDB, RiverAutoma, RiverCommander, RiverFortress: infrastructure, data, automation and security operations; model outputs cannot directly bypass authorization, audit, or approvals.

## Shared contract
1. Authenticate caller and authorize module + user scope.
2. Validate request size, schema, rate limit and intent.
3. Apply consent, privacy and safety policy before orchestration.
4. Route to specialist/worker with least privilege.
5. Return structured result, status, and correlation ID; never expose secrets.
6. Log metadata only where appropriate; avoid storing message contents by default.
7. Keep side effects behind deterministic services, approvals and idempotency controls.

## Phased completion gates
- G0 Inventory: locate each module, endpoints, auth and tests.
- G1 Contracts: shared request/response/error schema and compatibility tests.
- G2 Adapters: module-specific adapters and mocked contract tests.
- G3 Runtime: local composition test across API, core, worker and module adapter.
- G4 Security: consent, access scope, rate limits, secrets, prompt injection and side-effect review.
- G5 Device/browser acceptance: actual user environment verification; CI alone does not certify this.

## Immediate scope
Start with RiverSignals and Shop adapters, then mobile app and remaining ecosystem modules. Signal encryption and user consent are explicit boundaries; no plaintext extraction or weakening of encryption to enable AI features.

## Verification status
Blueprint only. Live end-to-end integration and device acceptance are not yet verified.
