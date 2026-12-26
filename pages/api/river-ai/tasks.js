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
  const accessHeader = req.headers.authorization || "";
  const accessToken = accessHeader.startsWith("Bearer ") ? accessHeader.slice(7) : "";
  if (!supabaseUrl || !publishableKey || !serviceKey) {
    return json(res, 503, { error: "Configurazione Supabase non disponibile." });
  }
  if (!accessToken) return json(res, 401, { error: "Accedi per consultare i tuoi compiti." });

  const authClient = createOwnerAuthClient(createClient, supabaseUrl, publishableKey);
  const { data, error: authError } = await authClient.auth.getUser(accessToken).catch(() => ({ data: null, error: true }));
  const user = data?.user;
  if (authError || !user?.id) return json(res, 401, { error: "Sessione non valida." });

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const [tasksResult, runsResult] = await Promise.all([
    adminClient.from("river_ai_tasks")
      .select("id,agent_key,title,status,result,error_message,created_at,started_at,completed_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30),
    adminClient.from("river_ai_runs")
      .select("id,task_id,agent_key,model,status,input_summary,output_summary,tool_calls,error_message,created_at,started_at,finished_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50)
  ]);
  if (tasksResult.error || runsResult.error) {
    return json(res, 503, { error: "Registro dei compiti non ancora disponibile. La migrazione RiverSSAI deve essere applicata." });
  }
  return json(res, 200, { tasks: tasksResult.data || [], runs: runsResult.data || [] });
}
