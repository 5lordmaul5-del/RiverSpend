import { createClient } from "@supabase/supabase-js";

const MAX_VIDEO_BYTES = 1 * 1024 * 1024 * 1024;
const MAX_PARTS = 512;
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);

function reply(res, status, payload) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(status).json(payload);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validUploadId(value) {
  return typeof value === "string" && value.length <= 512 &&
    /^[A-Za-z0-9._~+/=-]+$/.test(value);
}

function validVideoKey(value, userId) {
  return typeof value === "string" && value.length <= 1024 &&
    value.startsWith(`users/${userId}/videos/`) &&
    !value.includes("..") && !value.includes("\\\\") &&
    !/[\\u0000-\\u001f]/.test(value);
}

function validHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(res, 405, { error: "Method not allowed" });
  }

  if (!isPlainObject(req.body) || !isPlainObject(req.body.payload)) {
    return reply(res, 400, { error: "Richiesta non valida." });
  }

  const authorization = req.headers.authorization || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken || accessToken.length > 8192) {
    return reply(res, 401, { error: "Sessione SpaceSignals richiesta." });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return reply(res, 503, { error: "Autenticazione non configurata." });
  }

  const auth = createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } }
  });
  const { data, error } = await auth.auth.getUser(accessToken);
  if (error || !data?.user?.id) {
    return reply(res, 401, { error: "Sessione SpaceSignals non valida." });
  }

  const base = process.env.RIVERCLOUD_API_URL;
  const token = process.env.RIVERCLOUD_API_TOKEN;
  if (!base || !token || token.length < 32) {
    return reply(res, 503, { error: "RiverCloud non è ancora collegato a questo ambiente." });
  }

  let baseUrl;
  try {
    baseUrl = new URL(base);
  } catch {
    return reply(res, 503, { error: "Configurazione RiverCloud non valida." });
  }
  if (baseUrl.protocol !== "https:" &&
      !(baseUrl.protocol === "http:" && ["localhost", "127.0.0.1"].includes(baseUrl.hostname))) {
    return reply(res, 503, { error: "Configurazione RiverCloud non sicura." });
  }

  const action = req.body.action;
  const input = req.body.payload;
  const paths = {
    create: "/v1/uploads",
    "part-url": "/v1/uploads/part-url",
    complete: "/v1/uploads/complete",
    "read-url": "/v1/uploads/read-url",
    abort: "/v1/uploads/abort",
    "compress-create": "/v1/compress/jobs",
    "compress-status": "/v1/compress/jobs/status"
  };
  if (!Object.hasOwn(paths, action)) {
    return reply(res, 400, { error: "Operazione RiverCloud non valida." });
  }

  const ownerId = data.user.id;
  const payload = { ownerId };

  if (action === "create") {
    const { fileName, contentType, size } = input;
    if (typeof fileName !== "string" || !fileName.trim() || fileName.length > 255 ||
        /[\\/\\u0000-\\u001f]/.test(fileName) ||
        !VIDEO_TYPES.has(contentType) ||
        !Number.isSafeInteger(size) || size < 1 || size > MAX_VIDEO_BYTES) {
      return reply(res, 400, { error: "File video non valido o oltre il limite di 1 GiB." });
    }
    Object.assign(payload, { fileName: fileName.trim(), contentType, size });
  } else if (action === "compress-create") {
    if (!validVideoKey(input.sourceKey, ownerId) || !["high", "balanced", "data_saver"].includes(input.profile)) {
      return reply(res, 400, { error: "Richiesta di compressione non valida." });
    }
    Object.assign(payload, { sourceKey: input.sourceKey, profile: input.profile });
  } else if (action === "compress-status") {
    if (typeof input.jobId !== "string" || !/^[0-9]+$/.test(input.jobId)) {
      return reply(res, 400, { error: "Lavorazione non valida." });
    }
    payload.jobId = input.jobId;
  } else if (action === "read-url") {
    const postId = String(input.postId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(postId)) {
      return reply(res, 400, { error: "Post non valido." });
    }
    const { data: post, error: postError } = await auth
      .from("rs_scrollchat_posts")
      .select("id,user_id,media_path,media_type")
      .eq("id", postId)
      .maybeSingle();
    if (postError || !post || post.media_type !== "video" ||
        !validVideoKey(post.media_path, post.user_id)) {
      return reply(res, 404, { error: "Video non disponibile." });
    }
    payload.key = post.media_path;
    payload.ownerId = post.user_id;
  } else {
    if (!validVideoKey(input.key, ownerId) || !validUploadId(input.uploadId)) {
      return reply(res, 400, { error: "Sessione di caricamento non valida." });
    }
    Object.assign(payload, { key: input.key, uploadId: input.uploadId });

    if (action === "part-url") {
      if (!Number.isSafeInteger(input.partNumber) || input.partNumber < 1 || input.partNumber > MAX_PARTS) {
        return reply(res, 400, { error: "Numero del blocco non valido." });
      }
      payload.partNumber = input.partNumber;
    }

    if (action === "complete") {
      if (!Array.isArray(input.parts) || input.parts.length < 1 || input.parts.length > MAX_PARTS) {
        return reply(res, 400, { error: "Elenco dei blocchi non valido." });
      }
      const seen = new Set();
      for (const part of input.parts) {
        if (!isPlainObject(part) || !Number.isSafeInteger(part.partNumber) ||
            part.partNumber < 1 || part.partNumber > MAX_PARTS ||
            typeof part.etag !== "string" || !part.etag.length || part.etag.length > 256 ||
            seen.has(part.partNumber)) {
          return reply(res, 400, { error: "Conferma dei blocchi non valida." });
        }
        seen.add(part.partNumber);
      }
      payload.parts = input.parts;
    }
  }

  try {
    const response = await fetch(new URL(paths[action], baseUrl), {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(20000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return reply(res, response.status, { error: "Operazione RiverCloud non riuscita." });
    }

    if (action === "create" &&
        (!validVideoKey(result.key, ownerId) || !validUploadId(result.uploadId) ||
         !Number.isSafeInteger(result.partCount) || result.partCount < 1 || result.partCount > MAX_PARTS ||
         !Number.isSafeInteger(result.partSize) || result.partSize < 1)) {
      return reply(res, 502, { error: "RiverCloud ha restituito una sessione di caricamento non valida." });
    }
    if (action === "part-url" && !validHttpsUrl(result.url)) {
      return reply(res, 502, { error: "RiverCloud ha restituito un indirizzo di caricamento non sicuro." });
    }
    if (action === "read-url" && !validHttpsUrl(result.url)) {
      return reply(res, 502, { error: "RiverCloud ha restituito un indirizzo video non sicuro." });
    }
    return reply(res, response.status, result);
  } catch {
    return reply(res, 503, { error: "RiverCloud non raggiungibile. Il file non è stato pubblicato." });
  }
}
