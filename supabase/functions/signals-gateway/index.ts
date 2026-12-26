import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createHmac } from "node:crypto";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://signals.riverspend.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

function validSubscription(value: any) {
  if (!value || typeof value.endpoint !== "string" ||
      typeof value.keys?.p256dh !== "string" || value.keys.p256dh.length < 20 ||
      typeof value.keys?.auth !== "string" || value.keys.auth.length < 10) return false;
  try {
    const url = new URL(value.endpoint);
    const host = url.hostname.toLowerCase();
    const allowed = host === "fcm.googleapis.com" || host === "fcmregistrations.googleapis.com" ||
      host === "updates.push.services.mozilla.com" || host.endsWith(".push.services.mozilla.com") ||
      host === "web.push.apple.com" || host.endsWith(".push.apple.com") ||
      host.endsWith(".notify.windows.com");
    return url.protocol === "https:" && allowed;
  } catch { return false; }
}

function getClientKeys() {
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (anon) return anon;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    return keys.default || Object.values(keys)[0] || "";
  } catch { return ""; }
}

async function notifyUsers(admin: any, userIds: string[], payload: any, eventKind: string, eventId: string) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (!uniqueIds.length) return { sent: 0, removed: 0 };
  const { data: rows, error } = await admin.from("rs_signals_push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth").in("user_id", uniqueIds);
  if (error) throw error;
  let sent = 0, removed = 0;
  await Promise.all((rows || []).map(async (row: any) => {
    const { error: claimError } = await admin.from("rs_signals_push_dispatches").insert({
      event_kind: eventKind, event_id: eventId, subscription_id: row.id,
    });
    if (claimError?.code === "23505") return;
    if (claimError) {
      console.warn("Signals push dedupe claim failed:", claimError.message);
      return;
    }
    try {
      await webpush.sendNotification({
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
      }, JSON.stringify(payload), { TTL: 90, urgency: payload.kind?.startsWith("signals-") ? "high" : "normal" });
      sent++;
    } catch (error: any) {
      if (error?.statusCode === 404 || error?.statusCode === 410) {
        const { error: deleteError } = await admin.from("rs_signals_push_subscriptions").delete().eq("id", row.id);
        if (!deleteError) removed++;
      } else {
        await admin.from("rs_signals_push_dispatches").delete()
          .eq("event_kind", eventKind).eq("event_id", eventId).eq("subscription_id", row.id);
        console.warn("Signals Web Push delivery failed:", error?.statusCode || error?.message || error);
      }
    }
  }));
  return { sent, removed };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method === "GET") {
    return json({
      ok: true,
      configured: {
        supabaseUrl: Boolean(Deno.env.get("SUPABASE_URL")),
        serviceRole: Boolean(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")),
        webPushPublic: Boolean(Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY")),
        webPushPrivate: Boolean(Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY")),
      },
    });
  }
  if (req.method !== "POST") return json({ error: "Metodo non consentito." }, 405);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "JSON non valido." }, 400); }
  const action = typeof body?.action === "string" ? body.action : "";


  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = getClientKeys();
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Configurazione server Signals incompleta." }, 503);

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Sessione RiverSpend mancante." }, 401);
  const token = authHeader.slice(7).trim();
  const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData?.user) return json({ error: "Sessione RiverSpend non valida." }, 401);
  const user = authData.user;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    if (action === "entitlement") {
      return json({
        ok: true, configured: true, unlocked: true, isTester: false, testingMode: true,
        purchasedAt: null, priceCents: 0, currency: "EUR", paymentsAvailable: false,
        paymentMessage: "Modalità collaudo aperta: tutte le funzioni sono abilitate e i pagamenti sono disattivati.",
      });
    }

    if (action === "turn-credentials") {
      const iceServers: any[] = [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ];
      const urls = String(Deno.env.get("SIGNALS_TURN_URLS") || "").split(",").map((v) => v.trim()).filter(Boolean);
      const secret = Deno.env.get("SIGNALS_TURN_SHARED_SECRET");
      if (urls.length && secret) {
        const ttl = Math.max(60, Math.min(86400, Number(Deno.env.get("SIGNALS_TURN_TTL_SECONDS")) || 3600));
        const username = String(Math.floor(Date.now() / 1000) + ttl) + ":" + user.id;
        const credential = createHmac("sha1", secret).update(username).digest("base64");
        iceServers.push({ urls, username, credential });
      }
      return json({ iceServers, turnAvailable: iceServers.length > 2 });
    }

    if (action === "push-subscribe") {
      const method = body.method;
      if (method === "POST") {
        const subscription = body.subscription;
        if (!validSubscription(subscription)) return json({ error: "Sottoscrizione Web Push non valida." }, 400);
        const { error } = await admin.from("rs_signals_push_subscriptions").upsert({
          user_id: user.id, endpoint: subscription.endpoint,
          p256dh: subscription.keys.p256dh, auth: subscription.keys.auth,
          expiration_time: subscription.expirationTime || null, updated_at: new Date().toISOString(),
        }, { onConflict: "endpoint" });
        if (error) throw error;
        return json({ ok: true });
      }
      if (method === "DELETE") {
        const endpoint = body.endpoint;
        if (typeof endpoint !== "string" || !endpoint.startsWith("https://")) return json({ error: "Endpoint non valido." }, 400);
        const { error } = await admin.from("rs_signals_push_subscriptions").delete()
          .eq("user_id", user.id).eq("endpoint", endpoint);
        if (error) throw error;
        return json({ ok: true });
      }
      return json({ error: "Metodo non consentito." }, 405);
    }

    if (action === "push-dispatch") {
      const { kind, id } = body;
      let recipients: string[] = [];
      let payload: any;
      let eventKind: string;
      let eventId: string;

      if (kind === "message" && typeof id === "string") {
        const { data: message, error: messageError } = await admin.from("rs_chat_messages")
          .select("id,conversation_id,sender_id,message_type").eq("id", id).maybeSingle();
        if (messageError) throw messageError;
        if (!message || message.sender_id !== user.id) return json({ error: "Messaggio non trovato." }, 404);
        const { data: conversation, error: conversationError } = await admin.from("rs_chat_conversations")
          .select("participant_one,participant_two,conversation_type,group_name").eq("id", message.conversation_id).maybeSingle();
        if (conversationError) throw conversationError;
        if (!conversation) return json({ error: "Conversazione non trovata." }, 404);
        if (conversation.conversation_type === "group") {
          const { data: members, error } = await admin.from("rs_chat_conversation_members")
            .select("user_id").eq("conversation_id", message.conversation_id).is("left_at", null).neq("user_id", user.id);
          if (error) throw error;
          recipients = (members || []).map((row: any) => row.user_id);
        } else {
          recipients = [conversation.participant_one, conversation.participant_two].filter((value: string) => value && value !== user.id);
        }
        payload = {
          kind: "signals-message", title: "RiverSignals",
          body: message.message_type === "image" ? "Hai ricevuto una foto." : message.message_type === "video" ? "Hai ricevuto un video." : "Hai ricevuto un nuovo messaggio.",
          url: "/riverspace-signals", tag: "signals-message-" + message.conversation_id,
        };
        eventKind = "message";
        eventId = message.id;
      } else if (kind === "call" && typeof id === "string") {
        const { data: signal, error } = await admin.from("rs_chat_call_signals")
          .select("id,conversation_id,call_id,sender_id,recipient_id,event_type,payload").eq("id", id).maybeSingle();
        if (error) throw error;
        if (!signal || signal.sender_id !== user.id || signal.event_type !== "invite") return json({ error: "Invito chiamata non trovato." }, 404);
        const video = signal.payload?.kind === "video";
        recipients = [signal.recipient_id].filter(Boolean);
        payload = {
          kind: "signals-call", title: video ? "Videochiamata RiverSignals" : "Chiamata RiverSignals",
          body: video ? "Hai una videochiamata in arrivo." : "Hai una chiamata audio in arrivo.",
          url: "/riverspace-signals", tag: "signals-call-" + signal.call_id,
          callId: signal.call_id, actions: [{ action: "open", title: "Apri Signals" }],
        };
        eventKind = "call";
        eventId = signal.id;
      } else {
        return json({ error: "Tipo di notifica non valido." }, 400);
      }

      const uniqueIds = [...new Set(recipients.filter(Boolean))];
      if (!uniqueIds.length) return json({ ok: true, payload, deliveries: [] });
      const { data: rows, error: rowsError } = await admin.from("rs_signals_push_subscriptions")
        .select("id,user_id,endpoint,p256dh,auth").in("user_id", uniqueIds);
      if (rowsError) throw rowsError;
      const deliveries: any[] = [];
      for (const row of rows || []) {
        const { error: claimError } = await admin.from("rs_signals_push_dispatches").insert({
          event_kind: eventKind, event_id: eventId, subscription_id: row.id,
        });
        if (claimError?.code === "23505") continue;
        if (claimError) {
          console.warn("Signals push dedupe claim failed:", claimError.message);
          continue;
        }
        deliveries.push({
          subscriptionId: row.id, endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
          eventKind, eventId,
        });
      }
      return json({ ok: true, payload, deliveries });
    }

    if (action === "push-cleanup") {
      const { mode, subscriptionId, eventKind, eventId } = body;
      if (typeof subscriptionId !== "string" || typeof eventKind !== "string" || typeof eventId !== "string") {
        return json({ error: "Dati di pulizia non validi." }, 400);
      }
      if (mode === "expired") {
        const { error } = await admin.from("rs_signals_push_subscriptions").delete().eq("id", subscriptionId);
        if (error) throw error;
        return json({ ok: true });
      }
      if (mode === "retry") {
        const { error } = await admin.from("rs_signals_push_dispatches").delete()
          .eq("event_kind", eventKind).eq("event_id", eventId).eq("subscription_id", subscriptionId);
        if (error) throw error;
        return json({ ok: true });
      }
      return json({ error: "Modalità di pulizia non valida." }, 400);
    }

    return json({ error: "Azione non riconosciuta." }, 400);
  } catch (error: any) {
    console.error("Signals gateway:", error?.message || error);
    return json({ error: "Operazione Signals non disponibile." }, 503);
  }
});
