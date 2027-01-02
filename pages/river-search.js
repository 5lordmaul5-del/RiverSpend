import Head from "next/head";
import { useState } from "react";

export default function RiverSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [ask, setAsk] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);

  async function search(event) {
    event?.preventDefault();
    const q = query.trim();
    if (q.length < 2 || busy) return;
    setBusy(true); setError(""); setAnswer(""); setSearched(true);
    try {
      const response = await fetch("/api/river-search?q=" + encodeURIComponent(q), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Ricerca non riuscita.");
      setResults(Array.isArray(data.results) ? data.results : []);
    } catch (e) { setResults([]); setError(e.message || "Errore di rete."); }
    finally { setBusy(false); }
  }

  async function askNova() {
    const question = ask.trim() || query.trim();
    if (!question || asking) return;
    setAsking(true); setError(""); setAnswer("");
    const context = results.slice(0, 8).map((r, i) => (i + 1) + ". " + r.title + "\n" + r.url + "\n" + r.description).join("\n\n");
    try {
      const response = await fetch("/api/river-ai/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: "nova", language: "it", messages: [{ role: "user", content:
          "Sei Nova, integrata nel motore di ricerca RiveЯ. Rispondi alla domanda usando i risultati Web forniti. Distingui ciò che è supportato dalle fonti da ciò che non è verificato. Non inventare. Inserisci i link delle fonti quando pertinenti.\nDOMANDA: " + question + "\n\nRISULTATI WEB:\n" + (context || "Nessun risultato Web disponibile.") }] })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "RiverSSAI non disponibile.");
      setAnswer(data.answer || "Nova non ha restituito una risposta.");
    } catch (e) { setError(e.message || "RiverSSAI non disponibile."); }
    finally { setAsking(false); }
  }

  return <>
    <Head><title>RiveЯ — Ricerca Web RiverSpend</title><meta name="description" content="RiveЯ, il motore di ricerca RiverSpend con RiverSSAI e Nova."/><meta name="viewport" content="width=device-width, initial-scale=1"/></Head>
    <main className="river-search">
      <header><a className="brand" href="/river-search" aria-label="RiveЯ home">Rive<span>Я</span></a><span className="tag">YOUR WORLD · YOUR SEARCH</span></header>
      <section className="hero">
        <div className="orb">R<span>Я</span></div>
        <h1>La conoscenza scorre.</h1>
        <p>Esplora il Web. Poi chiedi a RiverSSAI di capire, confrontare e spiegare.</p>
        <form onSubmit={search} className="searchbox">
          <span aria-hidden="true">⌕</span>
          <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cosa vuoi cercare?" aria-label="Cerca nel Web" maxLength={180}/>
          <button disabled={busy || query.trim().length<2}>{busy ? "Cerco…" : "Cerca"}</button>
        </form>
        <div className="hint">Ricerca Web · Risultati con fonte · Assistente RiverSSAI</div>
      </section>
      {error && <div className="notice" role="alert">{error}</div>}
      {searched && !busy && !error && results.length===0 && <div className="notice">Nessun risultato trovato.</div>}
      {results.length>0 && <section className="results">
        <div className="resulthead"><h2>Risultati Web</h2><span>{results.length} risultati</span></div>
        {results.map((r,i)=><article className="result" key={r.url || i}>
          <div className="domain">{r.domain || (()=>{try{return new URL(r.url).hostname}catch{return "Web"}})()}</div>
          <h3><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></h3>
          <p>{r.description}</p><a className="url" href={r.url} target="_blank" rel="noopener noreferrer">{r.url}</a>
        </article>)}
        <section className="nova">
          <div className="nova-title"><span className="nova-mark">N</span><div><h2>Chiedi a RiverSSAI</h2><p>Nova analizza i risultati qui sopra.</p></div></div>
          <textarea value={ask} onChange={e=>setAsk(e.target.value)} placeholder={"Vuoi un riassunto, un confronto o una spiegazione? (facoltativo)"} rows={2}/>
          <button onClick={askNova} disabled={asking}>{asking ? "Nova sta analizzando…" : "Chiedi a Nova"}</button>
          {answer && <div className="answer"><h3>Risposta di Nova</h3><p>{answer}</p></div>}
        </section>
      </section>}
      <footer>RiveЯ · Un progetto RiverSpend <span>La ricerca cresce, un risultato alla volta.</span></footer>
    </main>
    <style jsx>{`
      .river-search{min-height:100vh;background:radial-gradient(ellipse at 50% 20%,#124c59 0,#092c3b 42%,#061a28 100%);color:#eafaff;font-family:Arial,sans-serif;padding:0 22px 34px}
      header{height:76px;max-width:980px;margin:auto;display:flex;align-items:center;justify-content:space-between}
      .brand{font-size:30px;font-weight:900;letter-spacing:-2px;color:#eaffff;text-decoration:none}.brand span{color:#40d6cb}
      .tag,.hint,footer{font-size:11px;letter-spacing:1.5px;color:#9bbdc5}
      .hero{max-width:760px;margin:9vh auto 55px;text-align:center}.orb{margin:0 auto 22px;width:66px;height:66px;border-radius:22px;display:grid;place-items:center;background:linear-gradient(145deg,#1d8d91,#0c4053);box-shadow:0 12px 45px #25c6c044;font-size:30px;font-weight:900;color:#e9ffff}.orb span{color:#63eee0}
      h1{font-size:clamp(32px,6vw,54px);letter-spacing:-2px;margin:0 0 12px} .hero>p{color:#a9c8ce;font-size:16px;margin:0 0 30px}
      .searchbox{height:62px;background:#f5fbfc;border-radius:18px;padding:7px 8px 7px 19px;display:flex;align-items:center;gap:12px;box-shadow:0 15px 50px #0005}.searchbox>span{font-size:30px;color:#1b7180}.searchbox input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:#102e3a;font-size:16px}.searchbox button,.nova>button{border:0;border-radius:13px;background:#16a99f;color:#032a32;font-weight:800;padding:14px 22px;cursor:pointer}.searchbox button:disabled,.nova>button:disabled{opacity:.55}
      .hint{margin-top:17px;letter-spacing:.5px}.notice{max-width:760px;margin:20px auto;background:#392c22;color:#ffe0b6;border:1px solid #79552f;padding:15px;border-radius:12px}
      .results{max-width:760px;margin:0 auto}.resulthead{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ffffff20;padding-bottom:10px}.resulthead h2{font-size:19px}.resulthead span,.domain{color:#91b5bd;font-size:12px}.result{padding:18px 0;border-bottom:1px solid #ffffff18}.result h3{margin:7px 0;font-size:19px}.result h3 a{color:#8ce5e1;text-decoration:none}.result h3 a:hover{text-decoration:underline}.result p{color:#d0e0e3;line-height:1.55;margin:6px 0}.url{font-size:12px;color:#85b9a9;overflow-wrap:anywhere}
      .nova{margin-top:30px;padding:22px;border:1px solid #2a7880;border-radius:20px;background:#0b3441}.nova-title{display:flex;gap:12px;align-items:center}.nova-mark{width:38px;height:38px;display:grid;place-items:center;background:#b8fff0;color:#07515a;border-radius:13px;font-weight:900}.nova h2{margin:0;font-size:19px}.nova-title p{margin:4px 0;color:#9fc5c9;font-size:13px}.nova textarea{width:100%;margin:18px 0 10px;box-sizing:border-box;border:1px solid #39717a;border-radius:12px;background:#092733;color:#fff;padding:13px;font:inherit;resize:vertical}.nova>button{width:100%}.answer{margin-top:18px;padding:16px;background:#082a35;border-radius:12px;line-height:1.6}.answer h3{margin-top:0;color:#8ce5e1}.answer p{white-space:pre-wrap}
      footer{max-width:760px;margin:60px auto 0;display:flex;justify-content:space-between;gap:12px;letter-spacing:.5px}
      @media(max-width:560px){.river-search{padding:0 15px 28px}.tag{font-size:9px}.hero{margin-top:7vh}.searchbox{height:56px;padding-left:13px;gap:7px}.searchbox button{padding:13px 15px}.nova{padding:16px}footer{flex-direction:column;text-align:center}}
    `}</style>
  </>;
}