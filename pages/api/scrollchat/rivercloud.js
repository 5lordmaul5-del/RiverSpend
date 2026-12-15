import { createClient } from "@supabase/supabase-js";

function reply(res, status, payload) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(payload);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(res, 405, { error: "Method not allowed" });
  }
  const authorization = req.headers.authorization || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken) return reply(res, 401, { error: "Sessione SpaceSignals richiesta." });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return reply(res, 503, { error: "Autenticazione non configurata." });
  const auth = createClient(supabaseUrl, supabaseKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await auth.auth.getUser(accessToken);
  if (error || !data?.user?.id) return reply(res, 401, { error: "Sessione SpaceSignals non valida." });

  const base = process.env.RIVERCLOUD_API_URL;
  const token = process.env.RIVERCLOUD_API_TOKEN;
  if (!base || !token || token.length < 32) return reply(res, 503, { error: "RiverCloud non è ancora collegato a questo ambiente." });

  const action = String(req.body?.action || "");
  const allowed = new Set(["create", "part-url", "complete", "abort"]);
  if (!allowed.has(action)) return reply(res, 400, { error: "Operazione RiverCloud non valida." });
  const input = req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};
  const ownerId = data.user.id;
  const path = action === "create" ? "/v1/uploads" :
    action === "part-url" ? "/v1/uploads/part-url" :
    action === "complete" ? "/v1/uploads/complete" : "/v1/uploads/abort";

  try {
    const response = await fetch(new URL(path, base), {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(action === "create" ? { ...input, ownerId } : { ...input, ownerId }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return reply(res, response.status, { error: result.error || "Operazione RiverCloud non riuscita." });
    return reply(res, response.status, result);
  } catch {
    return reply(res, 503, { error: "RiverCloud non raggiungibile. Il file non è stato pubblicato." });
  }
}
