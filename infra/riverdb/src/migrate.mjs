import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.resolve(here, '../migrations');

export function migrationChecksum(sql) {
  return createHash('sha256').update(sql, 'utf8').digest('hex');
}

export function classifyMigration(applied, checksum) {
  if (!applied) return 'pending';
  if (!applied.checksum) {
    throw new Error('Migration exists without a checksum; manual review is required before continuing.');
  }
  if (applied.checksum !== checksum) {
    throw new Error('Applied migration checksum differs from the repository file; refusing to continue.');
  }
  return 'applied';
}

export async function runMigrations({ client, migrations }) {
  const ordered = [...migrations].sort((a, b) => a.version.localeCompare(b.version));
  const results = [];

  for (const migration of ordered) {
    if (!/^\d{3}_[a-z0-9_-]+\.sql$/.test(migration.file)) {
      throw new Error(`Invalid migration filename: ${migration.file}`);
    }
    const checksum = migrationChecksum(migration.sql);
    const ledgerExists = await client.query("SELECT to_regclass('riverdb.schema_migrations') AS ledger");
    let applied = null;

    if (ledgerExists.rows[0]?.ledger) {
      const result = await client.query(
        'SELECT checksum FROM riverdb.schema_migrations WHERE version = $1',
        [migration.version]
      );
      applied = result.rows[0] ?? null;
    } else if (migration.version !== '001') {
      throw new Error('RiverDB migration ledger is missing before the foundation migration.');
    }

    const state = classifyMigration(applied, checksum);
    if (state === 'applied') {
      results.push({ version: migration.version, state });
      continue;
    }

    await client.query(migration.sql);
    const ledgerAfter = await client.query("SELECT to_regclass('riverdb.schema_migrations') AS ledger");
    if (!ledgerAfter.rows[0]?.ledger) {
      throw new Error(`Migration ${migration.version} did not create the migration ledger.`);
    }
    await client.query(
      'UPDATE riverdb.schema_migrations SET checksum = $1 WHERE version = $2',
      [checksum, migration.version]
    );
    results.push({ version: migration.version, state: 'applied' });
  }

  return results;
}

async function main() {
  const connectionString = process.env.RIVERDB_DATABASE_URL;
  if (!connectionString) {
    throw new Error('RIVERDB_DATABASE_URL is required; no database connection was attempted.');
  }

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
    max: Number.parseInt(process.env.RIVERDB_POOL_MAX || '2', 10),
    ...(process.env.RIVERDB_SSL === 'require'
      ? { ssl: { rejectUnauthorized: true } }
      : {})
  });

  try {
    const client = await pool.connect();
    try {
      const results = await runMigrations({ client, migrations });
      for (const result of results) {
        process.stdout.write(`RiverDB migration ${result.version}: ${result.state}\n`);
      }
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(`RiverDB migration failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
