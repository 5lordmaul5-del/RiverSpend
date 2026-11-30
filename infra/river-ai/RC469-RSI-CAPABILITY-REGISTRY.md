# RC469 — RSI capability registry

RC469 adds a machine-readable registry for bounded RSI analysis capabilities. Each entry declares an owner, allowed capability set, input scope, output type and side-effect policy.

**Execution boundary:** this registry is descriptive and not an executor. It grants no access, permissions, feeds, credentials or real-world authority. Every future adapter must separately enforce authorization, data minimization, human review and policy checks.

**Excluded:** targeting, lethal actions, offensive operations, covert surveillance of individuals and autonomous weapon control.

**Verification:** offline unit tests validate registry structure and guardrails. Runtime integration remains unverified.
