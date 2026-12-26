import { createClient } from '@supabase/supabase-js';

function reply(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(body);
}

function isAdmin(user) {
  const app = user?.app_metadata || {};
  const roles = Array.isArray(app.roles) ? app.roles : [];
  return app.role === 'admin' || app.role === 'super_admin' || roles.includes('admin') || roles.includes('super_admin');
}

export default async function handler(req, res) {
  if (!['GET', 'PATCH'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PATCH');
    return reply(res, 405, { error: 'Metodo non consentito.' });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.RIVERSPEND_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publicKey || !serviceKey) {
    return reply(res, 503, { error: 'Pannello aziende non configurato: manca la chiave server RiverSpend.' });
  }

  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return reply(res, 401, { error: 'Accesso richiesto.' });

  const authClient = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData?.user) return reply(res, 401, { error: 'Sessione non valida.' });
  if (!isAdmin(authData.user)) return reply(res, 403, { error: 'Non hai i permessi di amministrazione.' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (req.method === 'GET') {
    const { data, error } = await admin.from('rivercloud_companies')
      .select('id, display_name, legal_name, slug, company_type, country_code, vat_number, status, created_at, created_by')
      .eq('status', 'pending').order('created_at', { ascending: true }).limit(100);
    if (error) return reply(res, 500, { error: 'Impossibile leggere le richieste aziendali.' });
    return reply(res, 200, { companies: data || [] });
  }

  const { company_id: companyId, status } = req.body || {};
  if (typeof companyId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(companyId)) {
    return reply(res, 400, { error: 'Identificativo azienda non valido.' });
  }
  if (!['active', 'rejected', 'suspended'].includes(status)) {
    return reply(res, 400, { error: 'Stato aziendale non consentito.' });
  }

  const { data, error } = await admin.from('rivercloud_companies')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', companyId).eq('status', 'pending')
    .select('id, display_name, slug, status').maybeSingle();
  if (error) return reply(res, 500, { error: 'Aggiornamento azienda non riuscito.' });
  if (!data) return reply(res, 409, { error: 'Richiesta non trovata o già gestita.' });
  return reply(res, 200, { company: data });
}
