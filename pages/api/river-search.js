// RiveЯ Web Search API — server-side provider adapter.
const MAX_QUERY = 180;
function json(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Metodo non consentito." });
  }
  const query = String(req.query.q || "").trim().slice(0, MAX_QUERY);
  if (query.length < 2) return json(res, 400, { error: "Inserisci almeno due caratteri." });
  const key = process.env.RIVER_SEARCH_API_KEY;
  if (!key) return json(res, 503, {
    error: "Ricerca Web non ancora collegata: manca la chiave del provider RiveЯ.",
    code: "SEARCH_PROVIDER_NOT_CONFIGURED"
  });
  try {
    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", "10");
    url.searchParams.set("country", "IT");
    url.searchParams.set("search_lang", "it");
    const upstream = await fetch(url, {
      headers: { "Accept": "application/json", "X-Subscription-Token": key },
      signal: AbortSignal.timeout(12000),
      cache: "no-store"
    });
    if (!upstream.ok) {
      console.error("RiveR provider HTTP", upstream.status);
      return json(res, upstream.status === 429 ? 429 : 502, {
        error: upstream.status === 429 ? "Troppe ricerche in poco tempo. Riprova tra poco." : "Il servizio di ricerca Web non risponde correttamente."
      });
    }
    const payload = await upstream.json();
    const results = (payload.web?.results || []).slice(0, 10).map((item) => ({
      title: String(item.title || "Risultato senza titolo").slice(0, 240),
      url: String(item.url || ""),
      description: String(item.description || "").slice(0, 700),
      domain: String(item.profile?.long_name || item.meta_url?.hostname || "").slice(0, 120)
    })).filter((item) => {
      try { const u = new URL(item.url); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
    });
    return json(res, 200, { query, results, count: results.length, provider: "RiveЯ Web Index Gateway" });
  } catch (error) {
    console.error("RiveR search failed:", error?.message);
    return json(res, 504, { error: "Ricerca temporaneamente non disponibile. Riprova." });
  }
}