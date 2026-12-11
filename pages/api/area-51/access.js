import { createClient } from "@supabase/supabase-js";
import { createOwnerAuthClient, verifyRiverSpendOwner } from "../../../lib/river-ai-owner";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Metodo non consentito." });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !publishableKey) return res.status(503).json({ error: "Verifica accesso non configurata." });
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Accesso richiesto." });
  const authClient = createOwnerAuthClient(createClient, supabaseUrl, publishableKey);
  const { user, error } = await verifyRiverSpendOwner(authClient, token);
  if (error || !user) return res.status(error?.message === "Not the RiverSpend owner" ? 403 : 401).json({ error: error?.message === "Not the RiverSpend owner" ? "Questo account non corrisponde al proprietario RiverSpend." : "Sessione non valida. Accedi nuovamente con l'account CEO." });
  return res.status(200).json({ allowed: true, area: "RIVERSPEND AREA 51", tier: "nova_ultra_power_mega", owner: true });
}
