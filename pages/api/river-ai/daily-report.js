import { createClient } from "@supabase/supabase-js";
import { RIVERSPEND_OWNER_USER_ID } from "../../../lib/river-ai-owner";

// Fase 2 piano agenti: lavoro programmato quotidiano di RiveR1one.
// Vercel Cron chiama questo endpoint ogni mattina; il report viene salvato
// nella memoria del proprietario e RiveR1one lo richiama in chat.
// Protezione: header Authorization Bearer <CRON_SECRET> (impostato da Vercel
// Cron automaticamente se la variabile esiste). Senza CRON_SECRET, l'endpoint
// resta chiuso salvo richiesta con ?manual=1 e sessione proprietario: per
// semplicita' operativa, senza segreto risponde 503.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return res.status(503).json({ ok: false, error: "CRON_SECRET non configurato su Vercel." });
  }
  if ((req.headers.authorization || "") !== "Bearer " + cronSecret) {
    return res.status(401).json({ ok: false, error: "Non autorizzato." });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({ ok: false, error: "Configurazione server incompleta." });
  }
  const db = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const count = async (table, filter) => {
    try {
      let q = db.from(table).select("*", { count: "exact", head: true });
      if (filter) q = filter(q);
      const { count: c, error } = await q;
      return error ? null : c;
    } catch {
      return null;
    }
  };

  const services = [
    ["RiverSSAI", "https://www.riverspend.com/api/river-ai/ready"],
    ["RiverSpend", "https://www.riverspend.com/"],
    ["SpaceSignals", "https://signals.riverspend.com/riverspace-signals"],
    ["ScrollChat", "https://scrollchat.riverspend.com/"]
  ];
  const serviceLines = [];
  for (const [label, url] of services) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      serviceLines.push(label + " HTTP " + r.status);
    } catch {
      serviceLines.push(label + " non raggiungibile");
    }
  }

  const [products, posts, orders, profiles, conversations, messages] = await Promise.all([
    count("products", (q) => q.in("status", ["published", "sold"])),
    count("rs_scrollchat_posts"),
    count("orders"),
    count("profiles"),
    count("rs_chat_conversations"),
    count("rs_chat_messages")
  ]);

  const today = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome", dateStyle: "full"
  }).format(new Date());

  const report = [
    "Report quotidiano RiverSpend — " + today,
    "Servizi: " + serviceLines.join("; ") + ".",
    "Prodotti pubblicati/venduti: " + (products ?? "n/d") + ".",
    "Post ScrollChat: " + (posts ?? "n/d") + ".",
    "Ordini totali: " + (orders ?? "n/d") + ".",
    "Utenti/profili: " + (profiles ?? "n/d") + ".",
    "SpaceSignals: " + (conversations ?? "n/d") + " conversazioni, " + (messages ?? "n/d") + " messaggi (solo conteggi)."
  ].join("\n");

  const { error } = await db.from("river_ai_memories").insert({
    user_id: RIVERSPEND_OWNER_USER_ID,
    title: "Report quotidiano " + today,
    content: report,
    category: "daily-report",
    source: "river-ai-cron",
    importance: 5
  });
  if (error) {
    return res.status(502).json({ ok: false, error: "Salvataggio report fallito: " + error.message });
  }
  return res.status(200).json({ ok: true, report });
}
