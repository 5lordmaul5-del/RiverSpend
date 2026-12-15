import { createClient } from "@supabase/supabase-js";

const PROVIDERS = {
  google: { label: "Gemini", env: "ULTRON_MODEL_GEMINI" },
  anthropic: { label: "Claude", env: "ULTRON_MODEL_CLAUDE" },
  openai: { label: "OpenAI", env: "ULTRON_MODEL_OPENAI" },
  groq: { label: "Groq", env: "ULTRON_MODEL_GROQ" },
  qwen: { label: "Qwen", env: "ULTRON_MODEL_QWEN" }
};

const json = (body, status = 200) => ({
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  body: JSON.stringify(body)
});

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Metodo non consentito." });

  const authorization = req.headers.authorization || "";
  if (!authorization.startsWith("Bearer ")) return res.status(401).json({ error: "Sessione RiverSpend richiesta." });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return res.status(503).json({ error: "Configurazione di autenticazione server incompleta." });

  const authClient = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(authorization.slice(7));
  if (authError || !authData?.user) return res.status(401).json({ error: "Sessione RiverSpend non valida." });

  const providerId = typeof req.body?.provider === "string" ? req.body.provider : "";
  const provider = PROVIDERS[providerId];
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!provider || !message || message.length > 8000) return res.status(400).json({ error: "Seleziona un modello e inserisci una richiesta valida (massimo 8000 caratteri)." });

  const gatewayKey = process.env.AI_GATEWAY_API_KEY;
  const gatewayUrl = process.env.AI_GATEWAY_BASE_URL || "https://ai-gateway.vercel.sh/v1/chat/completions";
  const model = process.env[provider.env];
  if (!gatewayKey || !model) {
    return res.status(503).json({ error: "Collegamento non ancora configurato: manca la chiave AI Gateway o il modello server per " + provider.label + ". Nessuna chiave va inserita nell'app o in chat." });
  }

  const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-12) : [];
  const messages = [
    { role: "system", content: "Sei Ultron, assistente strategico di RiverSpend. Rispondi in italiano, in modo concreto. Puoi analizzare richieste, progettare modifiche e preparare piani di lavoro. Non dichiarare di aver modificato repository, database, app o pubblicazioni: senza strumenti autorizzati puoi soltanto proporre e spiegare i passi." },
    ...rawHistory.filter((item) => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string").map((item) => ({ role: item.role, content: item.content.slice(0, 8000) })),
    { role: "user", content: message }
  ];

  try {
    const response = await fetch(gatewayUrl, {
      method: "POST",
      headers: { "Authorization": "Bearer " + gatewayKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: 1800 }),
      signal: AbortSignal.timeout(60000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const safeMessage = response.status === 401 ? "Autenticazione AI Gateway non valida." :
        response.status === 402 ? "Credito o budget AI Gateway insufficiente." :
        response.status === 429 ? "Limite temporaneo del modello raggiunto. Riprova tra poco." :
        "Il provider AI non ha completato la richiesta (HTTP " + response.status + ").";
      return res.status(response.status >= 500 ? 502 : response.status).json({ error: safeMessage });
    }
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) return res.status(502).json({ error: "Il modello non ha restituito una risposta testuale." });
    return res.status(200).json({ answer, provider: provider.label, model: data.model || model });
  } catch (error) {
    return res.status(502).json({ error: error?.name === "TimeoutError" ? "Il modello sta impiegando troppo tempo. Riprova." : "Connessione al servizio AI non riuscita." });
  }
}
