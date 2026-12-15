import { createClient } from "@supabase/supabase-js";
function reply(res, status, payload) { res.setHeader("Cache-Control", "no-store"); return res.status(status).json(payload); }
export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return reply(res, 405, { error: "Method not allowed" }); }
  const authorization = req.headers.authorization || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken) return reply(res, 401, { error: "Sessione SpaceSignals richiesta." });
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return reply(res, 503, { error: "Autenticazione non configurata." });
  const auth = createClient(supabaseUrl, supabaseKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { headers: { Authorization: `Bearer ${accessToken}` } } });
  const { data, error } = await auth.auth.getUser(accessToken);
  if (error || !data?.user?.id) return reply(res, 401, { error: "Sessione SpaceSignals non valida." });
  const base = process.env.RIVERCLOUD_API_URL, token = process.env.RIVERCLOUD_API_TOKEN;
  if (!base || !token || token.length < 32) return reply(res, 503, { error: "RiverCloud non è ancora collegato a questo ambiente." });
  const action = String(req.body?.action || "");
  const allowed = new Set(["create", "part-url", "complete", "read-url", "abort"]);
  if (!allowed.has(action)) return reply(res, 400, { error: "Operazione RiverCloud non valida." });
  const input = req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};
  let ownerId = data.user.id;
  if (action === "read-url") {
    const postId = String(input.postId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(postId)) return reply(res, 400, { error: "Post non valido." });
    const { data: post, error: postError } = await auth.from("rs_scrollchat_posts").select("id,user_id,media_path,media_type").eq("id", postId).maybeSingle();
    if (postError || !post || post.media_type !== "video" || typeof post.media_path !== "string") return reply(res, 404, { error: "Video non disponibile." });
    ownerId = post.user_id;
    if (!post.media_path.startsWith(`users/${ownerId}/videos/`)) return reply(res, 400, { error: "Il contenuto non appartiene a RiverCloud." });
    input.key = post.media_path;
  }
  const paths = { create: "/v1/uploads", "part-url": "/v1/uploads/part-url", complete: "/v1/uploads/complete", "read-url": "/v1/uploads/read-url", abort: "/v1/uploads/abort" };
  try {
    const response = await fetch(new URL(paths[action], base), { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ ...input, ownerId }), cache: "no-store", signal: AbortSignal.timeout(20000) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return reply(res, response.status, { error: result.error || "Operazione RiverCloud non riuscita." });
    return reply(res, response.status, result);
  } catch { return reply(res, 503, { error: "RiverCloud non raggiungibile. Il file non è stato pubblicato." }); }
}