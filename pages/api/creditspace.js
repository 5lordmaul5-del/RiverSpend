import { createClient } from '@supabase/supabase-js';

const getDb = () => createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !publicKey || !secret) return res.status(503).json({ error: 'CreditSpace non configurato sul server.' });
  const token = (req.headers.authorization || '').startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Accedi a RiverSpend per aprire CreditSpace.' });

  const auth = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user) return res.status(401).json({ error: 'Sessione non valida.' });

  const db = getDb();
  if (req.method === 'GET') {
    const [account, ledger] = await Promise.all([
      db.from('rs_creditspace_accounts').select('balance,updated_at').eq('user_id', user.id).maybeSingle(),
      db.from('rs_creditspace_ledger').select('id,entry_type,amount,balance_after,description,created_at,reference').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30)
    ]);
    if (account.error || ledger.error) return res.status(503).json({ error: 'Registro CreditSpace non disponibile: applicazione migrazione richiesta.' });
    return res.status(200).json({ ok: true, unit: 'CS', balance: account.data?.balance || 0, entries: ledger.data || [], mode: 'closed_loop_virtual_credits' });
  }

  if (process.env.RS_CREDITSPACE_SANDBOX_ENABLED !== 'true') {
    return res.status(403).json({ error: 'Le operazioni di prova CreditSpace non sono abilitate.' });
  }
  const body = req.body || {};
  const amount = Number(body.amount);
  const action = body.action;
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100000) return res.status(400).json({ error: 'Importo CS non valido.' });
  if (!['sandbox_grant', 'spend'].includes(action)) return res.status(400).json({ error: 'Operazione non supportata.' });
  const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '';
  if (!/^[a-zA-Z0-9:_-]{8,180}$/.test(idempotencyKey)) return res.status(400).json({ error: 'Chiave operazione non valida.' });
  const { data, error } = await db.rpc('rs_creditspace_post', {
    p_user_id: user.id,
    p_entry_type: action,
    p_amount: amount,
    p_idempotency_key: idempotencyKey,
    p_description: action === 'sandbox_grant' ? 'Accredito dimostrativo CreditSpace' : 'Spesa dimostrativa CreditSpace',
    p_reference: 'CREDITSPACE-SANDBOX',
    p_metadata: { test_only: true, simulated: true }
  });
  if (error) {
    const message = error.message || '';
    if (message.includes('insufficient_creditspace_balance')) return res.status(409).json({ error: 'Saldo CreditSpace insufficiente.' });
    if (message.includes('idempotency_key_conflict')) return res.status(409).json({ error: 'Chiave già usata per un’altra operazione.' });
    return res.status(503).json({ error: 'Operazione non registrata. Verifica che la migrazione CreditSpace sia applicata.' });
  }
  return res.status(201).json({ ok: true, testOnly: true, result: data?.[0], message: 'Solo crediti virtuali di prova: nessun denaro reale movimentato.' });
}
