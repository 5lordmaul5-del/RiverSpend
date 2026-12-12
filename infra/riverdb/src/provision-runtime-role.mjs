import { pathToFileURL } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
export const RUNTIME_ROLE = 'riverdb_runtime';
export const EXPECTED_PROJECT_REF = 'ymwmjmzspsdjvulkyuyw';
const EXPECTED_HOST = `db.${EXPECTED_PROJECT_REF}.supabase.co`;

export function validateProvisionTarget({ connectionString, confirmation, password }) {
  if (confirmation !== 'spacesignals-preview-isolated') {
    throw new Error('Explicit isolated-preview confirmation is required.');
  }
  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('RIVERDB_ADMIN_DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('Only a PostgreSQL connection URL is accepted.');
  }
  if (url.hostname !== EXPECTED_HOST || url.pathname !== '/postgres') {
    throw new Error('Refusing to provision: database URL does not target the isolated SpaceSignals preview project.');
  }
  if (typeof password !== 'string' || password.length < 32 || /[\r\n\0]/.test(password)) {
    throw new Error('RIVERDB_RUNTIME_PASSWORD must contain at least 32 characters and no control characters.');
  }
  return true;
}

export async function provisionRuntimeRole({ client, password }) {
  if (!client || typeof client.query !== 'function') throw new TypeError('database_client_required');
  if (typeof password !== 'string' || password.length < 32 || /[\r\n\0]/.test(password)) {
    throw new Error('RIVERDB_RUNTIME_PASSWORD must contain at least 32 characters and no control characters.');
  }

  const context = await client.query(`
    SELECT current_database() AS database_name, current_user AS current_role,
           r.rolsuper, r.rolcreaterole
      FROM pg_roles r
     WHERE r.rolname = current_user
  `);
  const actor = context.rows[0];
  if (!actor || actor.database_name !== 'postgres' || (!actor.rolsuper && !actor.rolcreaterole)) {
    throw new Error('Connected database role cannot safely provision roles on the expected database.');
  }

  const existing = await client.query(
    `SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication,
            rolinherit, rolconnlimit
       FROM pg_roles WHERE rolname = $1`,
    [RUNTIME_ROLE]
  );

  if (existing.rows[0]) {
    const role = existing.rows[0];
    const valid = role.rolcanlogin === true && role.rolsuper === false &&
      role.rolcreatedb === false && role.rolcreaterole === false &&
      role.rolreplication === false && role.rolinherit === true &&
      role.rolconnlimit === 10;
    if (!valid) throw new Error('Existing riverdb_runtime role has unexpected privileges; manual review required.');
  } else {
    const statement = await client.query(
      `SELECT format(
        'CREATE ROLE riverdb_runtime LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 10 PASSWORD %L',
        $1
      ) AS sql`,
      [password]
    );
    await client.query(statement.rows[0].sql);
  }

  const membership = await client.query(
    `SELECT pg_has_role($1, 'riverdb_app', 'MEMBER') AS is_member`,
    [RUNTIME_ROLE]
  );
  if (!membership.rows[0]?.is_member) {
    await client.query('GRANT riverdb_app TO riverdb_runtime');
  }

  const verify = await client.query(
    `SELECT r.rolcanlogin, r.rolsuper, r.rolcreatedb, r.rolcreaterole,
            r.rolreplication, r.rolinherit, r.rolconnlimit,
            pg_has_role(r.oid, 'riverdb_app', 'MEMBER') AS is_app_member
       FROM pg_roles r WHERE r.rolname = $1`,
    [RUNTIME_ROLE]
  );
  const role = verify.rows[0];
  if (!role || role.rolcanlogin !== true || role.rolsuper !== false ||
      role.rolcreatedb !== false || role.rolcreaterole !== false ||
      role.rolreplication !== false || role.rolinherit !== true ||
      role.rolconnlimit !== 10 || role.is_app_member !== true) {
    throw new Error('Runtime role verification failed; transaction must be rolled back.');
  }

  return { role: RUNTIME_ROLE, created: existing.rows.length === 0, memberOf: 'riverdb_app', connectionLimit: 10 };
}

async function main() {
  const connectionString = process.env.RIVERDB_ADMIN_DATABASE_URL;
  const password = process.env.RIVERDB_RUNTIME_PASSWORD;
  validateProvisionTarget({
    connectionString,
    confirmation: process.env.RIVERDB_PROVISION_CONFIRM,
    password
  });

  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5000,
    ssl: { rejectUnauthorized: true },
    application_name: 'riverspend-riverdb-runtime-role-provisioner'
  });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await provisionRuntimeRole({ client, password });
      await client.query('COMMIT');
      process.stdout.write(JSON.stringify(result) + '\\n');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`RiverDB runtime role provisioning failed: ${error.message}\\n`);
    process.exitCode = 1;
  });
}
