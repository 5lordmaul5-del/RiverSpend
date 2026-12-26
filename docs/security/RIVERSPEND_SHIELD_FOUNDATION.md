# RiverSpend Shield — Security Foundation

## Purpose

RiverSpend Shield is the shared defensive layer for RiverSpend applications and infrastructure. This document defines the first safe implementation boundary; it is not a claim that an antivirus or a complete security operations centre already exists.

## Operating principles

1. **Protect without interrupting delivery.** Initial scans run as advisory checks. They report findings and do not block existing application builds or deployments.
2. **Least privilege.** Every integration receives only the permissions it needs. No universal administrator token and no secrets in browser code, logs, issues, or reports.
3. **Human approval for sensitive actions.** Quarantine, account suspension, database changes, payment actions, credential rotation, DNS changes, and production deployment require explicit authorization and an audit record.
4. **Fail safely.** A scanner outage must not silently mark a system clean. Show `unknown / scan unavailable`, not `safe`.
5. **Privacy by design.** Collect the minimum telemetry needed; do not inspect private user content unless necessary, lawful, disclosed, and explicitly authorized.
6. **Defense in depth.** Combine signatures, reputation, static analysis, dependency intelligence, behavior detection, access controls, backups, and incident response. AI is an assistant, not the sole security decision-maker.

## Initial modules

| Module | Responsibility | First implementation boundary |
|---|---|---|
| Shield Core | Policy, findings, risk scoring, audit events | Read-only aggregation first |
| Shield Antivirus | File reputation, signatures, malware scanning | Quarantine workflow only after validation |
| Shield Watch | Infrastructure, DNS, deployment and access monitoring | Read-only inventory and alerts |
| Shield Identity | Session, account and permission anomalies | Integrate with existing auth; do not replace it yet |
| Shield Anti-Fraud | Transaction and marketplace abuse signals | Risk flags; human review before adverse action |
| Shield Web | Web/API abuse, bot and vulnerability signals | Existing provider controls plus app-level checks |
| Shield Data | RLS, backup, access and exfiltration signals | Read-only policy review and restore tests |
| Shield Intelligence | Threat feeds, CVEs, signatures and model-assisted triage | Verify and sign updates before distribution |

## First delivery in this pull request

- Add an advisory GitHub Actions workflow for secret-pattern and filesystem vulnerability/misconfiguration scans.
- Run on pull requests, pushes to `main`, a weekly schedule, and manual dispatch.
- Keep this first scan non-blocking so existing RiverSpend development and deployment are not stopped by scanner findings or outages.
- Treat results as signals requiring review. Do not upload secrets or full private user data as artifacts.

## Next implementation stages

### Stage 1 — Inventory and baseline
- Inventory GitHub repositories, collaborators, branch rules, Actions permissions, Vercel projects/domains/protection, Supabase projects/RLS/storage policies.
- Detect exposed credentials without printing their values.
- Establish alert ownership and severity levels.
- Add a documented incident contact and recovery procedure.

### Stage 2 — Detection
- Add dependency and container scanning where those assets exist.
- Add secret scanning and push protection at repository level after checking current workflows and false positives.
- Add web security headers, API rate limits, authentication abuse detection, and audit trails.
- Add signed, versioned threat-intelligence updates with rollback.

### Stage 3 — Response
- Alert first; contain only low-risk, reversible events automatically.
- Require approval for account bans, file quarantine, credential rotation, DNS changes, database writes, payment actions, and production deployments.
- Test backup restoration and incident recovery.

### Stage 4 — Endpoint protection
- Evaluate a maintained malware engine (for example ClamAV) as one component, not a complete antivirus product.
- Build a signed update channel, isolated scanning service, safe file handling, false-positive review, and cross-platform clients only after a threat model and privacy review.
- Never claim complete protection or continuous coverage where an agent is not installed and reporting.

## Severity and response

- **Critical:** credible active compromise, exposed production credential, unauthorized admin access, confirmed data exfiltration. Notify immediately; contain with approval unless a previously approved emergency policy applies.
- **High:** exploitable vulnerability on an exposed service, suspicious privileged activity, malware confirmed. Prompt human review.
- **Medium:** suspicious pattern or vulnerable dependency without confirmed exploitation. Track and remediate.
- **Low / Informational:** hygiene recommendations and hardening opportunities.

## Non-goals and safety boundaries

- No changes to production DNS, registrar settings, Supabase migrations, authentication/SMTP, secrets, payment configuration, or live deployments from this foundation.
- No automatic blocking of legitimate users based only on an AI score.
- No claim that scanning a repository protects a user's phone or computer.
- No custom antivirus engine written from scratch before defining update security, detection quality, false-positive handling, and independent testing.

## Acceptance criteria

- Existing application workflows remain unchanged.
- The advisory security workflow runs independently and does not gate deployment.
- Findings are clearly marked as findings, not proof of compromise.
- A scanner failure is visible and is never represented as a clean scan.
- No secret values are printed in logs.
