import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';
import { migrationChecksum } from './migrate.mjs';

const { Pool } = pg;
const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.resolve(here, '../migrations');

export function auditMigrationLedger({ migrations, ledgerRows }) {
  const rows = new Map(ledgerRows.map((row) => [row.version, row]));
  const expected = new Set(migrations.map((migration) => migration.version));
  const report = migrations.map((migration) => {
    const row = rows.get(migration.version);
    const repositoryChecksum = migrationChecksum(migration.sql);
    if (!row) {
      return { version: migration.version, status: 'pending', repositoryChecksum };
    }
    if (!row.checksum) {
      return {
        version: migration.version,
        status: 'applied_without_checksum_requires_evidence',
        repositoryChecksum
      };
    }
    if (row.checksum !== repositoryChecksum) {
      return {
        version: migration.version,
        status: 'checksum_mismatch_stop',
        repositoryChecksum,
        ledgerChecksum: row.checksum
      };
    }
    return { version: migration.version, status: 'verified_applied', repositoryChecksum };
  });

  for (const row of ledgerRows) {
    if (!expected.has(row.version)) {
      report.push({ version: row.version, status: 'ledger_entry_without_repository_file' });
    }
  }
  return report;
}

async function main() {
  const connectionString = process.env.RIVERDB_DATABASE_URL;
  if (!connectionString) throw new Error('RIVERDB_DATABASE_URL is required; no connection attempted.');

  const files = (await readdir(migrationsDirectory))
    .filter((file) => /^\d{3}_[a-z0-9_-]+\.sql$/.test(file))
    .sort();
  const migrations = await Promise.all(files.map(async (file) => ({
    file,
    version: file.slice(0, 3),
    sql: await readFile(path.join(migrationsDirectory, file), 'utf8')
  })));

  const pool = new Pool({
    connectionString,
    max: 1,
    ...(process.env.RIVERDB_SSL === 'require'
      ? { ssl: { rejectUnauthorized: true } }
      : {})
  });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN READ ONLY');
      const exists = await client.query("SELECT to_regclass('riverdb.schema_migrations') AS ledger");
      if (!exists.rows[0]?.ledger) {
        process.stdout.write(JSON.stringify({ ledger: 'missing', migrations: migrations.map((m) => ({ version: m.version, status: 'unknown_no_ledger' })) }, null, 2) + '\n');
        process.exitCode = 2;
        return;
      }
      const result = await client.query('SELECT version, checksum FROM riverdb.schema_migrations ORDER BY version');
      const report = auditMigrationLedger({ migrations, ledgerRows: result.rows });
      process.stdout.write(JSON.stringify({ ledger: 'read_only_audit', migrations: report }, null, 2) + '\n');
      if (report.some((item) => item.status === 'checksum_mismatch_stop' || item.status === 'ledger_entry_without_repository_file')) {
        process.exitCode = 2;
      } else if (report.some((item) => item.status === 'applied_without_checksum_requires_evidence')) {
        process.exitCode = 3;
      }
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(`RiverDB migration audit failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
