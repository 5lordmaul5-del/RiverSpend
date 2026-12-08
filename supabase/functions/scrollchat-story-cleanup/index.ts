import { createClient } from "npm:@supabase/supabase-js@2";

const BUCKET = "scrollchat-stories";
const BATCH_SIZE = 100;

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json({ error: "Cleanup service is not configured" }, { status: 503 });
  }

  // Supabase Edge Functions verify the caller JWT before this handler runs.
  // The service-role key is used only server-side and is never returned.
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const now = new Date().toISOString();
  const { data: expired, error: readError } = await admin
    .from("rs_scrollchat_stories")
    .select("id, media_path")
    .lte("expires_at", now)
    .order("expires_at", { ascending: true })
    .limit(BATCH_SIZE);

  if (readError) {
    return Response.json({ error: "Could not read expired stories" }, { status: 500 });
  }

  if (!expired?.length) {
    return Response.json({ deleted: 0, remainingMayExist: false });
  }

  const paths = expired.map((story) => story.media_path);
  const { error: storageError } = await admin.storage.from(BUCKET).remove(paths);
  if (storageError) {
    // Keep database rows for retry; never report media as cleaned when Storage failed.
    return Response.json({ error: "Could not delete expired story media", retryable: true }, { status: 502 });
  }

  const ids = expired.map((story) => story.id);
  const { error: deleteError, count } = await admin
    .from("rs_scrollchat_stories")
    .delete({ count: "exact" })
    .in("id", ids)
    .lte("expires_at", now);

  if (deleteError) {
    // Storage is already clean. Remaining rows are expired and invisible; a later run
    // safely retries the idempotent Storage removal before deleting their records.
    return Response.json({ error: "Media removed but story records need retry", retryable: true }, { status: 500 });
  }

  return Response.json({
    deleted: count ?? ids.length,
    remainingMayExist: expired.length === BATCH_SIZE,
  });
});
