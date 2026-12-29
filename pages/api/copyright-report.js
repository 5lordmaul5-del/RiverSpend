import { createClient } from "@supabase/supabase-js";

// Segnalazione diritti d'autore: salva davvero in rs_copyright_reports.
// Solo river-spend (service role lato server, mai esposta al client).
// SpaceSignals resta isolata: il suo menu rimanda a questa pagina su www.
const AREAS = ["scrollchat", "spacesignals", "shop", "socialnetwork", "river", "altro"];
const clean = (v, max) => String(v || "").trim().slice(0, max);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo non consentito." });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !service) return res.status(503).json({ error: "Segnalazioni temporaneamente non disponibili. Riprova più tardi." });

  const b = req.body || {};
  const reporter_name = clean(b.reporter_name, 120);
  const reporter_email = clean(b.reporter_email, 200).toLowerCase();
  const content_url = clean(b.content_url, 1000);
  const work_description = clean(b.work_description, 2000);
  const details = clean(b.details, 3000) || null;
  const app_area = AREAS.includes(b.app_area) ? b.app_area : "altro";
  if (reporter_name.length < 2) return res.status(400).json({ error: "Scrivi il tuo nome." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporter_email)) return res.status(400).json({ error: "Scrivi un'email valida per ricontattarti." });
  if (content_url.length < 4) return res.status(400).json({ error: "Incolla il link o descrivi dove si trova il contenuto segnalato." });
  if (work_description.length < 10) return res.status(400).json({ error: "Descrivi l'opera tua o che rappresenti (almeno 10 caratteri)." });
  if (b.good_faith !== true) return res.status(400).json({ error: "Conferma la dichiarazione in buona fede per inviare la segnalazione." });

  let reporter_user_id = null;
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (token && publishable) {
    try {
      const auth = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data } = await auth.auth.getUser(token);
      if (data?.user?.id) reporter_user_id = data.user.id;
    } catch { /* segnalazione anche senza account */ }
  }

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.from("rs_copyright_reports").insert({
    reporter_user_id, reporter_name, reporter_email, app_area,
    content_url, work_description, details, good_faith: true, status: "pending",
  }).select("id, created_at").single();
  if (error) return res.status(502).json({ error: "Segnalazione non salvata. Riprova tra poco." });
  return res.status(201).json({ ok: true, id: data.id, created_at: data.created_at, message: "Segnalazione ricevuta. La verifichiamo e ti ricontattiamo all'email indicata." });
}
