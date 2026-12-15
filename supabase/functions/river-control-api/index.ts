import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "Metodo non consentito" }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Accesso richiesto" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Configurazione server incompleta" }, 503);

  const token = authorization.slice(7);
  const auth = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: authData, error: authError } = await auth.auth.getUser();
  if (authError || !authData.user) return json({ error: "Sessione non valida" }, 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (req.method === "GET") {
    const { data: apps, error: appsError } = await admin.schema("river_control").from("apps")
      .select("id,slug,display_name,status,repository,vercel_project").order("display_name");
    if (appsError) return json({ error: "Impossibile leggere le applicazioni" }, 500);
    const { data: operations, error: operationsError } = await admin.schema("river_control").from("operations")
      .select("id,instruction,operation_type,status,created_at,finished_at,result")
      .eq("requested_by", authData.user.id).order("created_at", { ascending: false }).limit(30);
    if (operationsError) return json({ error: "Impossibile leggere le operazioni" }, 500);
    return json({ apps, operations });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "JSON non valido" }, 400); }
  const instruction = typeof body.instruction === "string" ? body.instruction.trim() : "";
  const type = typeof body.operation_type === "string" ? body.operation_type : "change_request";
  const allowed = new Set(["change_request", "create_app", "create_site", "edit_code", "change_media", "configure_domain", "add_language", "upload_media"]);
  if (!instruction || instruction.length > 4000) return json({ error: "Inserisci una richiesta da 1 a 4000 caratteri" }, 400);
  if (!allowed.has(type)) return json({ error: "Tipo di operazione non riconosciuto" }, 400);
  const appId = typeof body.app_id === "string" ? body.app_id : null;
  if (appId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(appId)) {
    return json({ error: "Applicazione non valida" }, 400);
  }
  const { data, error } = await admin.schema("river_control").from("operations").insert({
    app_id: appId, requested_by: authData.user.id, instruction, operation_type: type,
    status: "pending", plan: { source: "river-control-api", requires_review: true },
  }).select("id,instruction,operation_type,status,created_at").single();
  if (error) return json({ error: "Impossibile registrare la richiesta" }, 500);
  return json({ accepted: true, execution: "not_started", message: "Richiesta registrata: l'esecuzione richiede ancora il motore operativo e l'autorizzazione.", operation: data }, 202);
});
