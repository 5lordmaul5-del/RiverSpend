import { useState } from "react";

const providers = [
  ["google", "Gemini", "Analisi, ragionamento e multimodale"],
  ["anthropic", "Claude", "Analisi approfondita e scrittura"],
  ["openai", "OpenAI", "Assistente generalista e strumenti"],
  ["groq", "Groq", "Risposte rapide tramite modelli disponibili"],
  ["qwen", "Qwen", "Supporto locale o cloud per codice e analisi"]
];

export default function UltronAiWorkspace({ session }) {
  const [provider, setProvider] = useState("google");
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Seleziona un'intelligenza artificiale e invia una richiesta.");
  const [history, setHistory] = useState([]);

  async function send(event) {
    event.preventDefault();
    if (!session?.access_token || !prompt.trim() || busy) return;
    const userText = prompt.trim();
    setBusy(true);
    setStatus("Ultron sta contattando il modello selezionato...");
    setAnswer("");
    try {
      const response = await fetch("/api/ultron-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ provider, message: userText, history: history.slice(-12) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Collegamento AI non riuscito.");
      setAnswer(data.answer || "Il modello non ha restituito testo.");
      setHistory((items) => [...items, { role: "user", content: userText }, { role: "assistant", content: data.answer || "" }]);
      setPrompt("");
      setStatus("Risposta ricevuta da " + data.provider + " · " + data.model);
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ background: "rgba(5,30,43,.9)", border: "1px solid #286273", borderRadius: 16, padding: 16 }}>
      <p style={{ color: "#b7d1dc", marginTop: 0, lineHeight: 1.5 }}>Un'unica cabina per lavorare con modelli diversi. Le richieste vengono inviate al server; le chiavi non passano mai dal browser.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 9, marginBottom: 14 }}>
        {providers.map(([id, name, desc]) => (
          <button key={id} type="button" onClick={() => setProvider(id)} aria-pressed={provider === id}
            style={{ textAlign: "left", padding: 12, borderRadius: 11, border: "1px solid " + (provider === id ? "#69e4d0" : "#397183"), background: provider === id ? "rgba(25,105,104,.5)" : "#071e2b", color: "#e8fbff", cursor: "pointer" }}>
            <strong>{name}</strong><div style={{ color: "#a9c5cf", fontSize: 11, marginTop: 5 }}>{desc}</div>
            <div style={{ color: provider === id ? "#75e0cc" : "#eabf56", fontSize: 11, marginTop: 7 }}>{provider === id ? "Selezionata" : "Scegli"}</div>
          </button>
        ))}
      </div>
      <form onSubmit={send}>
        <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} maxLength={8000}
          placeholder="Scrivi a Ultron: analizza ScrollChat, proponi una modifica, confronta le risposte delle AI..."
          disabled={!session || busy}
          style={{ width: "100%", boxSizing: "border-box", padding: 12, borderRadius: 10, border: "1px solid #397183", background: "#041923", color: "#e8fbff", resize: "vertical" }} />
        <button type="submit" disabled={!session || busy || !prompt.trim()}
          style={{ marginTop: 10, padding: "12px 18px", border: 0, borderRadius: 10, background: "#42cbb9", color: "#04232b", fontWeight: 800, opacity: !session || busy || !prompt.trim() ? .5 : 1 }}>
          {busy ? "Elaborazione..." : "Invia a " + (providers.find((item) => item[0] === provider)?.[1] || "AI")}
        </button>
      </form>
      <p role="status" aria-live="polite" style={{ color: "#eabf56", fontSize: 12, lineHeight: 1.5 }}>{status}</p>
      {answer && <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, padding: 14, borderRadius: 10, background: "#092d3b", color: "#e8fbff" }}>{answer}</div>}
      {!session && <p style={{ color: "#eabf56", fontSize: 12 }}>Serve la sessione RiverSpend autorizzata già presente.</p>}
    </div>
  );
}
