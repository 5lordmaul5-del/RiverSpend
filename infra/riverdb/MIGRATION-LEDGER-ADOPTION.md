# RiverDB legacy migration ledger adoption

## Safe audit first

Run `npm run riverdb:audit-migrations` with `RIVERDB_DATABASE_URL` pointing only to the isolated preview database. The command opens a read-only transaction and never writes to the ledger. Exit codes:

- `0`: no mismatch/orphan; review statuses in the JSON report.
- `2`: checksum mismatch or ledger version without a repository migration; stop.
- `3`: applied rows have no checksum; exact applied SQL evidence is required.
- `1`: connection or execution error.

## Why the current preview cannot be auto-adopted

The preview ledger contains versions 001–009 with NULL checksums. The runner correctly refuses to treat these as verified. In particular, migration 002 was applied as a Supabase-specific adaptation: schema ownership changes requiring SET ROLE were omitted. Its executed SQL is therefore not byte-identical to the repository migration.

Do not calculate a checksum from the current repository file and write it into a row merely because the version exists. That would falsely attest that different SQL was executed. Do not populate checksums for 001 or 003–009 until the exact executed SQL bytes (or an independently reviewed, reproducible execution record) are available.

## Approved reconciliation path

1. Keep the existing migration runner fail-closed.
2. Obtain an authoritative SQL execution record for each applied version, including the exact Supabase-adapted 002 statement set. Preserve it as a reviewed artifact with SHA-256 and provenance.
3. Compare each execution artifact with the repository migration. Exact matches may be checksum-adopted only after review. A deliberately adapted migration must be represented explicitly as an approved platform variant; never label it as the unmodified repository SQL.
4. Implement and test a versioned adoption manifest/runner contract before any ledger writes. It must bind database identity, migration version, exact applied-SQL digest, repository digest (where applicable), platform variant, reviewer and timestamp, and reject unknown variants.
5. Take a verified backup and obtain explicit approval before applying any ledger reconciliation to the isolated database. Production is out of scope.

The audit utility is diagnostic only. It does not repair, adopt, alter roles, enable RLS, or change credentials.


## Isolated runtime login role

A guarded provisioner is available as `npm run riverdb:provision-runtime-role`. It accepts only the direct database host for the isolated preview project, requires explicit confirmation, TLS certificate verification, and a 32+ character runtime password supplied through the process environment. It creates `riverdb_runtime` with LOGIN/INHERIT, no elevated role attributes, a connection limit of 10, and membership in `riverdb_app`. It refuses to modify an existing role with unexpected privileges and never rotates an existing password. The operation is transactional and verifies the final role state.

The provisioner has not been run against the cloud database: the isolated project's admin database connection secret and a new runtime password are not available in the execution environment. After execution, the runtime connection must be stored as server-only `RIVERDB_DATABASE_URL` in the Preview environment. Do not expose it through `NEXT_PUBLIC_*` or commit it.
