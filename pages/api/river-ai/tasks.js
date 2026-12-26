import { createClient } from "@supabase/supabase-js";
import { createOwnerAuthClient } from "../../../lib/river-ai-owner";

function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Metodo non consentito." });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const header = req.headers.authorization || "";
  const accessToken = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!supabaseUrl || !publishableKey || !serviceKey) return json(res, 503, { error: "Configurazione Supabase non disponibile." });
  if (!accessToken) return json(res, 401, { error: "Accedi per consultare le tue attività." });

  const authClient = createOwnerAuthClient(createClient, supabaseUrl, publishableKey);
  const { data, error: authError } = await authClient.auth.getUser(accessToken).catch(() => ({ data: null, error: true }));
  const user = data?.user;
  if (authError || !user?.id) return json(res, 401, { error: "Sessione non valida." });

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: runs, error: runsError } = await adminClient.from("river_ai_runs")
    .select("id,agent,status,prompt,answer,tools_used,agents_used,error,created_at,finished_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (runsError) return json(res, 503, { error: "Registro attività RiverSSAI non ancora disponibile." });

  const runIds = (runs || []).map((run) => run.id).filter(Boolean);
  let tasks = [];
  if (runIds.length) {
    const { data: taskRows, error: tasksError } = await adminClient.from("river_ai_tasks")
      .select("id,run_id,specialist,task,status,report,error,created_at,finished_at")
      .in("run_id", runIds)
      .order("created_at", { ascending: false })
      .limit(60);
    if (tasksError) return json(res, 503, { error: "Registro dei sotto-agenti non ancora disponibile." });
    tasks = taskRows || [];
  }
  return json(res, 200, { runs: runs || [], tasks });
}
