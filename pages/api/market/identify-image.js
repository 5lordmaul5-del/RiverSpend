export const config = { api: { bodyParser: { sizeLimit: "9mb" } } };

const MAX_IMAGE_CHARS = 8 * 1024 * 1024;
const VISION_MODEL = process.env.GROQ_VISION_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Metodo non consentito." });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return res.status(503).json({ error: "Il servizio di riconoscimento immagini non è configurato." });

  const image = typeof req.body?.image === "string" ? req.body.image : "";
  const match = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match || image.length > MAX_IMAGE_CHARS) {
    return res.status(400).json({ error: "Foto non valida o troppo grande. Usa JPG, PNG o WebP fino a 6 MB." });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let response;
    try {
      response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: VISION_MODEL,
          temperature: 0.1,
          max_tokens: 420,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: "Sei il motore di ricerca visiva di RiverSpendShop. Analizza l'oggetto principale come esperto di catalogazione e-commerce. Restituisci SOLO JSON valido con le chiavi query, brand, model, category, product_type, visual_terms, search_terms, confidence. query è il nome probabile del prodotto in italiano. brand e model solo se riconoscibili; product_type è la tipologia generica. visual_terms contiene fino a 6 caratteristiche visibili utili (colore, forma, materiale, stile, uso, dettagli distintivi). search_terms contiene 5-12 parole brevi e sinonimi, includendo categoria, tipologia e prodotti alternativi simili. Non usare parole generiche come prodotto/oggetto. Non inventare marca, modello o caratteristiche non visibili. Se non riconosci neppure la tipologia, query vuota e confidence 0. Non identificare persone."
            },
            {
              role: "user",
              content: [
                { type: "text", text: "Identifica il prodotto principale da cercare nel catalogo marketplace." },
                { type: "image_url", image_url: { url: image } }
              ]
            }
          ]
        }),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Market image identification provider error:", response.status, payload?.error?.message || "provider error");
      return res.status(502).json({ error: "Il riconoscimento immagini non è momentaneamente disponibile. Riprova tra poco." });
    }

    const raw = payload?.choices?.[0]?.message?.content;
    let parsed;
    try {
      parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      parsed = null;
    }
    const query = typeof parsed?.query === "string" ? parsed.query.trim().replace(/\s+/g, " ").slice(0, 100) : "";
    if (!query) return res.status(422).json({ error: "Non ho riconosciuto con sufficiente certezza il prodotto. Prova con una foto più nitida e centrata sull'oggetto." });

    return res.status(200).json({
      query,
      brand: typeof parsed.brand === "string" ? parsed.brand.slice(0, 60) : "",
      model: typeof parsed.model === "string" ? parsed.model.slice(0, 80) : "",
      category: typeof parsed.category === "string" ? parsed.category.slice(0, 60) : "",
      productType: typeof parsed.product_type === "string" ? parsed.product_type.slice(0, 60) : "",
      visualTerms: Array.isArray(parsed.visual_terms) ? parsed.visual_terms.filter((term) => typeof term === "string").slice(0, 6).map((term) => term.slice(0, 40)) : [],
      searchTerms: Array.isArray(parsed.search_terms) ? parsed.search_terms.filter((term) => typeof term === "string").slice(0, 12).map((term) => term.trim().slice(0, 40)).filter(Boolean) : [],
      confidence: Number.isFinite(Number(parsed.confidence)) ? Math.max(0, Math.min(1, Number(parsed.confidence))) : null
    });
  } catch (error) {
    console.error("Market image identification failed:", error?.name || "Error");
    return res.status(500).json({ error: error?.name === "AbortError" ? "Il riconoscimento sta impiegando troppo tempo. Riprova." : "Errore durante il riconoscimento della foto." });
  }
}
