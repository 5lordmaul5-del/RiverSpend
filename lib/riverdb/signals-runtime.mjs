import { createRequire } from 'node:module';
import { createClient } from '@supabase/supabase-js';
import { createRiverDbSignalsStore } from '../../infra/riverdb/src/space-signals-store.mjs';
import { createRiverDbSignalsCallStore } from '../../infra/riverdb/src/space-signals-call-store.mjs';

const require = createRequire(`${process.cwd()}/package.json`);
let poolPromise;

function getPool() {
  if (!process.env.RIVERDB_DATABASE_URL) {
    const error = new Error('riverdb_not_configured');
    error.code = 'riverdb_not_configured';
    throw error;
  }
  if (!poolPromise) {
    poolPromise = Promise.resolve().then(() => {
      let pg;
      try {
        pg = require('pg');
      } catch {
        const error = new Error('riverdb_driver_missing');
        error.code = 'riverdb_driver_missing';
        throw error;
      }
      const pool = new pg.Pool({
        connectionString: process.env.RIVERDB_DATABASE_URL,
        max: Number.parseInt(process.env.RIVERDB_POOL_MAX || '5', 10),
        connectionTimeoutMillis: 5000,
        idleTimeoutMillis: 10000,
        statement_timeout: 10000,
        application_name: 'riverspend-spacesignals-api',
        ...(process.env.RIVERDB_SSL === 'require'
          ? { ssl: { rejectUnauthorized: true } }
          : {})
      });
      pool.on('error', (error) => {
        console.error('RiverDB idle pool error:', error?.code || 'unknown');
      });
      return pool;
    });
  }
  return poolPromise;
}

export async function authenticateSignalsRequest(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return { user: null, error: 'Sessione RiverSignals mancante.' };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceKey) return { user: null, error: 'Autenticazione server non configurata.' };

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.id) return { user: null, error: 'Sessione RiverSignals non valida.' };
  return { user: data.user, error: null };
}

export async function getSignalsRiverDbStore() {
  const pool = await getPool();
  return Object.freeze({
    ...createRiverDbSignalsStore({ pool }),
    ...createRiverDbSignalsCallStore({ pool })
  });
}

export function getSignalsStorageAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceKey) {
    const error = new Error('signals_storage_admin_not_configured');
    error.code = 'signals_storage_admin_not_configured';
    throw error;
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export async function resolveVerifiedSignalsContact({ subject }) {
  if (typeof subject !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(subject)) {
    const error = new Error('invalid_contact_subject');
    error.code = 'invalid_contact_subject';
    throw error;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceKey) {
    const error = new Error('signals_identity_verifier_not_configured');
    error.code = 'signals_identity_verifier_not_configured';
    throw error;
  }
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data, error } = await admin.auth.admin.getUserById(subject);
  if (error || !data?.user?.id) return null;
  const store = await getSignalsRiverDbStore();
  const identity = await store.resolveIdentity({ provider: 'supabase', subject: data.user.id });
  return identity.userId;
}

export function mapRiverDbError(error) {
  if (['unauthenticated', 'invalid_principal', 'invalid_conversation_id',
    'invalid_message_id', 'invalid_cursor', 'invalid_limit', 'invalid_call_id',
    'invalid_recipient_id', 'invalid_signal_id', 'invalid_call_event', 'invalid_call_payload',
    'invalid_message_body', 'invalid_message_type', 'invalid_message_metadata',
    'invalid_attachment_path', 'invalid_attachment_name', 'invalid_attachment_mime',
    'invalid_attachment_size', 'invalid_attachment_type_or_size', 'invalid_attachment_metadata'].includes(error?.code)) {
    return { status: 400, message: 'Richiesta non valida.' };
  }
  if (error?.code === 'signals_storage_admin_not_configured') return { status: 503, message: 'Archivio allegati non configurato.' };
  if (error?.code === 'riverdb_not_configured' || error?.code === 'riverdb_driver_missing') {
    return { status: 503, message: 'RiverDB non è ancora collegato a questo ambiente.' };
  }
  if (error?.code === '42501') return { status: 403, message: 'Non hai accesso a questa conversazione.' };
  if (error?.code === '23503') return { status: 404, message: 'Conversazione o membro non trovato.' };
  if (error?.code === '23514') return { status: 409, message: 'Operazione non consentita nello stato attuale.' };
  if (error?.code === 'ECONNREFUSED' || error?.code === 'ETIMEDOUT' || error?.code === 'ENOTFOUND') {
    return { status: 503, message: 'RiverDB non è al momento raggiungibile.' };
  }
  return { status: 503, message: 'Servizio RiverDB temporaneamente non disponibile.' };
}
