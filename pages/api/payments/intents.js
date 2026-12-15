import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";

const allowedMethods = new Set(["card", "prepaid", "sepa_credit_transfer", "sepa_instant", "open_banking", "wallet"]);

function reply(res, status, body) {
  return res.status(status).setHeader("Cache-Control", "no-store").json(body);
}

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) return reply(res, 405, { error: "Metodo non consentito." });
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return reply(res, 401, { error: "Sessione RiverSpend richiesta." });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return reply(res, 503, { error: "Configurazione RiverPay server incompleta." });

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await db.auth.getUser(token);
  const user = authData?.user;
  if (authError || !user) return reply(res, 401, { error: "Sessione RiverSpend non valida." });

  if (req.method === "GET") {
    const { data, error } = await db.schema("river_finance").from("payment_intents")
      .select("id,order_reference,purpose,provider,method,amount,currency,status,created_at,updated_at")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(25);
    if (error) return reply(res, 503, { error: "Registro RiverPay non ancora disponibile. Verifica prima la migrazione RiverFinance." });
    return reply(res, 200, { intents: data || [] });
  }

  const orderId = typeof req.body?.orderId === "string" ? req.body.orderId.trim() : "";
  const method = typeof req.body?.method === "string" ? req.body.method : "";
  if (!orderId || !allowedMethods.has(method)) return reply(res, 400, { error: "Ordine o metodo di pagamento non valido." });

  const { data: order, error: orderError } = await db.from("orders")
    .select("id,total,currency,buyer_id,payment_status,status")
    .eq("id", orderId).eq("buyer_id", user.id).maybeSingle();
  if (orderError || !order) return reply(res, 404, { error: "Ordine non trovato per questo account." });
  if (order.payment_status === "paid") return reply(res, 409, { error: "Questo ordine risulta già pagato." });
  if (!["pending_shipping_quote", "pending", "confirmed"].includes(order.status)) return reply(res, 409, { error: "Ordine non disponibile per una richiesta di pagamento." });

  const amount = Number(order.total);
  if (!Number.isFinite(amount) || amount <= 0) return reply(res, 400, { error: "Totale ordine non valido." });
  const key = "riverpay-" + user.id + "-" + order.id + "-" + method;
  const { data: intent, error: insertError } = await db.schema("river_finance").from("payment_intents")
    .upsert({
      user_id: user.id,
      order_reference: String(order.id),
      purpose: "shop_order",
      provider: "unselected",
      method,
      amount,
      currency: order.currency || "EUR",
      status: "created",
      idempotency_key: key,
      metadata: { provider_setup_required: true, no_funds_moved: true }
    }, { onConflict: "idempotency_key" })
    .select("id,order_reference,method,amount,currency,status,created_at")
    .single();

  if (insertError || !intent) return reply(res, 503, { error: "Impossibile registrare la richiesta nel registro RiverPay. Verifica la migrazione." });
  return reply(res, 201, {
    intent,
    paid: false,
    message: "Richiesta registrata come non pagata. Il collegamento al provider autorizzato per questo metodo non è ancora attivo: nessun denaro è stato trasferito."
  });
}
