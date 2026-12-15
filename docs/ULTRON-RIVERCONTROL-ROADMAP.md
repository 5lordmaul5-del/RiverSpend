# ULTRON / RiverControl — governance and execution design

## Operating model
- RiverSSAI becomes **Ultron**, the conversational command interface.
- RiverControl is the execution and audit plane. Ultron interprets a request, creates a typed action plan, checks permissions, runs the relevant app connector, verifies the result, and reports what actually happened.
- The owner is the single top-level commander. Only the owner can appoint or revoke delegated administrators and choose their scopes.
- A delegated person (family member, manager, employee) is never an owner and cannot appoint another owner. Delegation is limited to explicit scopes and can be revoked by the owner.

## Command examples
1. “Ultron, crea una promozione scarpe su RiverSpendShop.”
   - Draft promotion title, description, dates, discount, eligible products and visual assets.
   - Show a preview and ask for confirmation of commercial details.
   - Publish only after owner approval (or a specifically delegated content-publish scope).
2. “Ultron, aggiungi una nuova opzione a ScrollChat.”
   - Identify the requested option and affected UI/API/data areas.
   - Create a code change in an isolated work branch, run tests and show a preview.
   - Production deployment requires owner approval unless the owner explicitly delegates that exact scope.

## Permission scopes
- `draft`: create drafts and proposals.
- `content_publish`: publish marketing content and promotions.
- `code_change`: prepare and test code changes.
- `production_deploy`: publish approved app releases.
- `security_admin`: manage security configuration, never retrieve plaintext secrets.
- `user_admin`: manage users and delegated access, excluding owner transfer.

## Governance database
Migration `20261215112000_ultron_governance.sql` introduces:
- one singleton governance record for the owner binding;
- delegated command grants with explicit scopes;
- an approval/audit record for sensitive operations.

The owner identity is intentionally not guessed or hard-coded. Initial owner binding must be a one-time server-side bootstrap after verifying the owner's account. Until then, the governance state is `owner_not_bound`.

## Independence roadmap (no destructive cutover)
1. **RiverCode**: Git-compatible repository service and version history (self-hosted Forgejo/Gitea-compatible design); migrate projects with verified backups.
2. **RiverDatabase**: PostgreSQL with backups, migrations, monitoring and restore drills.
3. **RiverCloud**: object storage with resumable multipart uploads, quotas and lifecycle policies; 4 GB video support is a target requiring capacity tests.
4. **RiverDeploy**: isolated build runners, artifact registry, staged deploy, health checks and rollback.
5. **RiverSecurity**: owner bootstrap, delegated roles, scoped service identities, secret vault and audit.
6. **RiverMonitor**: logs, uptime, queue health, storage and cost/usage alerts.
7. **Ultron runtime**: intent parser, action registry, permission check, approval gate, executor, verification and audit.

## Non-negotiable safeguards
- Never put provider keys or passwords in browser code, source control, or ordinary database rows.
- Never expose the executor as a public unauthenticated endpoint.
- Never silently publish discounts, alter prices, send campaigns, delete data, or deploy production code.
- Make backups before migrations or destructive edits; stage and test before production.
- Keep existing GitHub, Supabase and Vercel projects running until the replacement has passed migration, restore, security and end-to-end tests. No premature shutdown.
