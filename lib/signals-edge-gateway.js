const FUNCTION_NAME = "signals-gateway";

export async function callSignalsGateway(req, action, payload = {}) {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apiKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !apiKey) {
    return { status: 503, body: { error: "Configurazione Supabase pubblica non disponibile." } };
  }
  const headers = { apikey: apiKey, "Content-Type": "application/json" };
  const authorization = req?.headers?.authorization || "";
  if (authorization.startsWith("Bearer ")) headers.Authorization = authorization;
  try {
    const response = await fetch(baseUrl.replace(/\/$/, "") + "/functions/v1/" + FUNCTION_NAME, {
      method: "POST", headers, body: JSON.stringify({ action, ...payload }),
    });
    const body = await response.json().catch(() => ({}));
    return { status: response.status, body };
  } catch (error) {
    console.error("Signals Edge gateway request failed:", error?.message || error);
    return { status: 503, body: { error: "Servizio Signals temporaneamente non raggiungibile." } };
  }
}
