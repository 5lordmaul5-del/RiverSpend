import { createClient } from "@supabase/supabase-js";

const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_PARTS = 1000;
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);

function reply(res, status, payload) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(status).json(payload);
}
function plain(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
function validKey(value, ownerId) {
  return typeof value === "string" && value.length <= 1024 &&
    value.startsWith(`users/${ownerId}/videos/`) && !value.includes("..") &&
    !value.includes("\\") && !/[\u0000-\u001f]/.test(value);
}
function validUploadId(value) {
  return typeof value === "string" && value.length <= 512 && /^[A-Za-z0-9._~+/=-]+$/.test(value);
}
function validHttpsUrl(value) {
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; }
  catch { return false; }
}

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return reply(res, 405, { error: "Method not allowed" }); }
  if (!plain(req.body) || !plain(req.body.payload)) return reply(res, 400, { error: "Richiesta non valida." });

  const authorization = req.headers.authorization || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken || accessToken.length > 8192) return reply(res, 401, { error: "Sessione SpaceSignals richiesta." });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return reply(res, 503, { error: "Autenticazione non configurata." });
  const auth = createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } }
  });
  const { data: authData, error: authError } = await auth.auth.getUser(accessToken);
  const userId = authData?.user?.id;
  if (authError || !userId) return reply(res, 401, { error: "Sessione SpaceSignals non valida." });

  const base = process.env.RIVERCLOUD_API_URL;
  const token = process.env.RIVERCLOUD_API_TOKEN;
  if (!base || !token || token.length < 32) return reply(res, 503, { error: "RiverCloud non è ancora collegato a questo ambiente." });
  let baseUrl;
  try { baseUrl = new URL(base); } catch { return reply(res, 503, { error: "Configurazione RiverCloud non valida." }); }
  if (baseUrl.protocol !== "https:" && !(baseUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(baseUrl.hostname))) {
    return reply(res, 503, { error: "Configurazione RiverCloud non sicura." });
  }

  const action = req.body.action;
  const input = req.body.payload;
  const paths = { create: "/v1/uploads", "part-url": "/v1/uploads/part-url", complete: "/v1/uploads/complete", abort: "/v1/uploads/abort", "read-url": "/v1/uploads/read-url", "compress-create": "/v1/compress/jobs", "compress-status": "/v1/compress/jobs/status" };
  if (!Object.hasOwn(paths, action)) return reply(res, 400, { error: "Operazione RiverCloud non valida." });

  let payload = { ownerId: userId };
  if (action === "create") {
    if (typeof input.fileName !== "string" || !input.fileName.trim() || input.fileName.length > 255 ||
        /[\/\\\u0000-\u001f]/.test(input.fileName) || !VIDEO_TYPES.has(input.contentType) ||
        !Number.isSafeInteger(input.size) || input.size < 1 || input.size > MAX_VIDEO_BYTES) {
      return reply(res, 400, { error: "Video non valido o oltre il limite di 2 GiB." });
    }
    payload = { ...payload, fileName: input.fileName.trim(), contentType: input.contentType, size: input.size };
  } else if (action === "compress-create") {
    if (!validKey(input.sourceKey, userId) || !["high", "balanced", "data_saver"].includes(input.profile)) return reply(res, 400, { error: "Richiesta di compressione non valida." });
    payload = { ownerId: userId, sourceKey: input.sourceKey, profile: input.profile };
  } else if (action === "compress-status") {
    if (typeof input.jobId !== "string" || !/^[0-9]+$/.test(input.jobId)) return reply(res, 400, { error: "Lavorazione non valida." });
    payload = { ownerId: userId, jobId: input.jobId };
  } else if (action === "read-url") {
    const messageId = String(input.messageId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(messageId)) {
      return reply(res, 400, { error: "Messaggio non valido." });
    }
    const { data: message, error } = await auth.from("rs_chat_messages")
      .select("id,sender_id,message_type,attachment_path").eq("id", messageId).maybeSingle();
    if (error || !message || message.message_type !== "video" || !validKey(message.attachment_path, message.sender_id)) {
      return reply(res, 404, { error: "Video privato non disponibile." });
    }
    payload = { ownerId: message.sender_id, key: message.attachment_path };
  } else {
    if (!validKey(input.key, userId) || !validUploadId(input.uploadId)) return reply(res, 400, { error: "Sessione di caricamento non valida." });
    payload = { ...payload, key: input.key, uploadId: input.uploadId };
    if (action === "part-url") {
      if (!Number.isSafeInteger(input.partNumber) || input.partNumber < 1 || input.partNumber > MAX_PARTS) return reply(res, 400, { error: "Numero del blocco non valido." });
      payload.partNumber = input.partNumber;
    }
    if (action === "complete") {
      if (!Array.isArray(input.parts) || input.parts.length < 1 || input.parts.length > MAX_PARTS) return reply(res, 400, { error: "Elenco dei blocchi non valido." });
      const seen = new Set();
      for (const part of input.parts) {
        if (!plain(part) || !Number.isSafeInteger(part.partNumber) || part.partNumber < 1 || part.partNumber > MAX_PARTS ||
            typeof part.etag !== "string" || !part.etag.length || part.etag.length > 256 || seen.has(part.partNumber)) {
          return reply(res, 400, { error: "Conferma dei blocchi non valida." });
        }
        seen.add(part.partNumber);
      }
      payload.parts = input.parts;
    }
  }

  try {
    const response = await fetch(new URL(paths[action], baseUrl), {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(20000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return reply(res, response.status, { error: "Operazione RiverCloud non riuscita." });
    if (action === "create" && (!validKey(result.key, userId) || !validUploadId(result.uploadId) ||
        !Number.isSafeInteger(result.partCount) || result.partCount < 1 || result.partCount > MAX_PARTS ||
        !Number.isSafeInteger(result.partSize) || result.partSize < 1)) {
      return reply(res, 502, { error: "RiverCloud ha restituito una sessione non valida." });
    }
    if (action === "part-url" && !validHttpsUrl(result.url)) return reply(res, 502, { error: "Indirizzo di caricamento non sicuro." });
    if (action === "read-url" && !validHttpsUrl(result.url)) return reply(res, 502, { error: "Indirizzo video non sicuro." });
    return reply(res, response.status, result);
  } catch {
    return reply(res, 503, { error: "RiverCloud non raggiungibile. Il video non è stato inviato." });
  }
}
