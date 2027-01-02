import Head from "next/head";
import { useState } from "react";

const translations = {
  it: { tag:"IL TUO MONDO · LA TUA RICERCA", account:"Crea profilo / Accedi", name:"OceanS by RiverSpend", title:"La conoscenza scorre.", intro:"Esplora il Web. Poi chiedi a RiverSSAI di capire, confrontare e spiegare.", placeholder:"Cerca nel Web con OceanS…", search:"Cerca", searching:"Cerco…", hint:"Ricerca Web · Risultati con fonte · Assistente RiverSSAI", ad:"PUBBLICITÀ RIVERSPEND", adTitle:"Fai conoscere la tua attività su OceanS", adText:"Promuovi prodotti, servizi e iniziative con RSSpons. Gli annunci sono sempre riconoscibili come contenuti sponsorizzati.", campaign:"Crea una campagna RSSpons", none:"Nessun risultato trovato.", results:"Risultati", ask:"Chiedi a RiverSSAI", askHint:"Nova analizza i risultati qui sopra.", askPlaceholder:"Vuoi un riassunto, un confronto o una spiegazione? (facoltativo)", asking:"Nova sta analizzando…", askButton:"Chiedi a Nova", answer:"Risposta di Nova", footer:"Un progetto RiverSpend · La ricerca cresce, un risultato alla volta.", error:"Ricerca non riuscita." },
  en: { tag:"YOUR WORLD · YOUR SEARCH", account:"Create profile / Sign in", name:"OceanS by RiverSpend", title:"Knowledge flows.", intro:"Explore the web. Then ask RiverSSAI to understand, compare and explain.", placeholder:"Search the web with OceanS…", search:"Search", searching:"Searching…", hint:"Web search · Sourced results · RiverSSAI assistant", ad:"RIVERSPEND ADVERTISING", adTitle:"Promote your business on OceanS", adText:"Promote products, services and initiatives with RSSpons. Sponsored content is always clearly labelled.", campaign:"Create an RSSpons campaign", none:"No results found.", results:"Results", ask:"Ask RiverSSAI", askHint:"Nova analyses the results above.", askPlaceholder:"Would you like a summary, comparison or explanation? (optional)", asking:"Nova is analysing…", askButton:"Ask Nova", answer:"Nova’s answer", footer:"A RiverSpend project · Search grows, one result at a time.", error:"Search failed." },
  es: { tag:"TU MUNDO · TU BÚSQUEDA", account:"Crear perfil / Entrar", name:"OceanS by RiverSpend", title:"El conocimiento fluye.", intro:"Explora la Web. Después pide a RiverSSAI que comprenda, compare y explique.", placeholder:"Busca en la Web con OceanS…", search:"Buscar", searching:"Buscando…", hint:"Búsqueda web · Resultados con fuentes · Asistente RiverSSAI", ad:"PUBLICIDAD RIVERSPEND", adTitle:"Da a conocer tu actividad en OceanS", adText:"Promociona productos, servicios e iniciativas con RSSpons. Los anuncios patrocinados siempre están identificados.", campaign:"Crear campaña RSSpons", none:"No se encontraron resultados.", results:"Resultados", ask:"Pregunta a RiverSSAI", askHint:"Nova analiza los resultados anteriores.", askPlaceholder:"¿Quieres un resumen, una comparación o una explicación? (opcional)", asking:"Nova está analizando…", askButton:"Preguntar a Nova", answer:"Respuesta de Nova", footer:"Un proyecto RiverSpend · La búsqueda crece, resultado a resultado.", error:"La búsqueda ha fallado." },
  fr: { tag:"VOTRE MONDE · VOTRE RECHERCHE", account:"Créer un profil / Connexion", name:"OceanS by RiverSpend", title:"Le savoir circule.", intro:"Explorez le Web. Demandez ensuite à RiverSSAI de comprendre, comparer et expliquer.", placeholder:"Rechercher sur le Web avec OceanS…", search:"Rechercher", searching:"Recherche…", hint:"Recherche Web · Résultats sourcés · Assistant RiverSSAI", ad:"PUBLICITÉ RIVERSPEND", adTitle:"Faites connaître votre activité sur OceanS", adText:"Faites la promotion de produits, services et initiatives avec RSSpons. Les contenus sponsorisés sont clairement signalés.", campaign:"Créer une campagne RSSpons", none:"Aucun résultat trouvé.", results:"Résultats", ask:"Demander à RiverSSAI", askHint:"Nova analyse les résultats ci-dessus.", askPlaceholder:"Souhaitez-vous un résumé, une comparaison ou une explication ? (facultatif)", asking:"Nova analyse…", askButton:"Demander à Nova", answer:"Réponse de Nova", footer:"Un projet RiverSpend · La recherche grandit, résultat après résultat.", error:"Échec de la recherche." },
  de: { tag:"DEINE WELT · DEINE SUCHE", account:"Profil erstellen / Anmelden", name:"OceanS by RiverSpend", title:"Wissen kommt in Bewegung.", intro:"Erkunde das Web. Bitte RiverSSAI anschließend um Verständnis, Vergleich und Erklärung.", placeholder:"Mit OceanS im Web suchen…", search:"Suchen", searching:"Suche…", hint:"Websuche · Quellenangaben · RiverSSAI-Assistent", ad:"RIVERSPEND-WERBUNG", adTitle:"Mache dein Unternehmen auf OceanS bekannt", adText:"Bewerbe Produkte, Dienstleistungen und Initiativen mit RSSpons. Gesponserte Inhalte sind klar gekennzeichnet.", campaign:"RSSpons-Kampagne erstellen", none:"Keine Ergebnisse gefunden.", results:"Ergebnisse", ask:"RiverSSAI fragen", askHint:"Nova analysiert die obigen Ergebnisse.", askPlaceholder:"Möchtest du eine Zusammenfassung, einen Vergleich oder eine Erklärung? (optional)", asking:"Nova analysiert…", askButton:"Nova fragen", answer:"Novas Antwort", footer:"Ein RiverSpend-Projekt · Die Suche wächst, Ergebnis für Ergebnis.", error:"Suche fehlgeschlagen." }
};

export default function RiverSearch() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("web");
  const [bottomTab, setBottomTab] = useState("search");
  const [profileOpen, setProfileOpen] = useState(false);
  const [language, setLanguage] = useState("it");
  const t = translations[language] || translations.it;
  const categories = [{id:"web",label:"Web",icon:"🌐"},{id:"images",label:"Immagini",icon:"🖼️"},{id:"ai",label:"Ricerca AI",icon:"✦"},{id:"video",label:"Video",icon:"▶️"},{id:"shorts",label:"Video brevi",icon:"▣"},{id:"shopping",label:"Shopping",icon:"🛍️"},{id:"news",label:"Notizie",icon:"📰"},{id:"books",label:"Libri",icon:"📚"},{id:"finance",label:"Finanza",icon:"📈"}];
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
      if (!response.ok) throw new Error(data.error || t.error);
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
        body: JSON.stringify({ agent: "nova", language, messages: [{ role: "user", content:
          "Sei Nova, integrata nel motore di ricerca OceanS by RiverSpend. Rispondi alla domanda usando i risultati Web forniti. Distingui ciò che è supportato dalle fonti da ciò che non è verificato. Non inventare. Inserisci i link delle fonti quando pertinenti.\nDOMANDA: " + question + "\n\nRISULTATI WEB:\n" + (context || "Nessun risultato Web disponibile.") }] })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "RiverSSAI non disponibile.");
      setAnswer(data.answer || "Nova non ha restituito una risposta.");
    } catch (e) { setError(e.message || "RiverSSAI non disponibile."); }
    finally { setAsking(false); }
  }

  return <>
    <Head><title>OceanS by RiverSpend — Search</title><meta name="description" content="OceanS by RiverSpend: explore the web and ask RiverSSAI for help."/><meta name="viewport" content="width=device-width, initial-scale=1"/></Head>
    <main className="river-search">
      <header><a className="brand" href="/river-search" aria-label="OceanS home">Ocean<span>S</span></a><div className="header-tools"><label className="language-label" htmlFor="ocean-language">{language==="it"?"Lingua":language==="en"?"Language":language==="es"?"Idioma":language==="fr"?"Langue":"Sprache"}</label><select id="ocean-language" value={language} onChange={e=>setLanguage(e.target.value)} aria-label="Language"><option value="it">Italiano</option><option value="en">English</option><option value="es">Español</option><option value="fr">Français</option><option value="de">Deutsch</option></select><span className="tag">{t.tag}</span></div></header>
      <nav className="account-nav" aria-label="Account RiverSpend">
        <a href="/auth">{t.account}</a>
      </nav>
      <section className="hero">
        <div className="orb">O<span>S</span></div>
        <div className="search-engine-name">{t.name}</div>
        <h1>{t.title}</h1>
        <p>{t.intro}</p>
        <form onSubmit={search} className="searchbox">
          <span aria-hidden="true">⌕</span>
          <input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} maxLength={180}/>
          <button disabled={busy || query.trim().length<2}>{busy ? t.searching : t.search}</button>
        </form>
        <div className="hint">{t.hint}</div>
        <nav className="category-nav" aria-label="Categorie di ricerca">{categories.map(item=><button type="button" key={item.id} className={category===item.id?"category active":"category"} onClick={()=>{setCategory(item.id);setBottomTab("search");if(item.id==="ai")setAsk(query)}}><span>{item.icon}</span>{item.label}</button>)}</nav>
        {category!=="web" && category!=="ai" && <div className="category-note">Sezione {categories.find(x=>x.id===category)?.label}: interfaccia predisposta. Il collegamento alle fonti e ai contenuti dedicati sarà attivato prima della pubblicazione.</div>}
      </section>
      <aside className="rsspons" aria-label="Pubblicità RSSpons">
        <div className="spons-copy">
          <span className="spons-label">{t.ad}</span>
          <h2>{t.adTitle}</h2>
          <p>{t.adText}</p>
        </div>
        <a className="spons-cta" href="/rs-spons/campagna">{t.campaign} <span aria-hidden="true">→</span></a>
      </aside>
      {error && <div className="notice" role="alert">{error}</div>}
      {searched && !busy && !error && results.length===0 && <div className="notice">{t.none}</div>}
      {results.length>0 && <section className="results">
        <div className="resulthead"><h2>{t.results}</h2><span>{results.length}</span></div>
        {results.map((r,i)=><article className="result" key={r.url || i}>
          <div className="domain">{r.domain || (()=>{try{return new URL(r.url).hostname}catch{return "Web"}})()}</div>
          <h3><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></h3>
          <p>{r.description}</p><a className="url" href={r.url} target="_blank" rel="noopener noreferrer">{r.url}</a>
        </article>)}
        <section className="nova">
          <div className="nova-title"><span className="nova-mark">N</span><div><h2>{t.ask}</h2><p>{t.askHint}</p></div></div>
          <textarea value={ask} onChange={e=>setAsk(e.target.value)} placeholder={t.askPlaceholder} rows={2}/>
          <button onClick={askNova} disabled={asking}>{asking ? t.asking : t.askButton}</button>
          {answer && <div className="answer"><h3>{t.answer}</h3><p>{answer}</p></div>}
        </section>
      </section>}
      <footer>OceanS · {t.footer} <span>YOUR WORLD · YOUR SEARCH</span></footer>
      <nav className="bottom-nav" aria-label="Navigazione principale"><button className={bottomTab==="home"?"selected":""} onClick={()=>{setBottomTab("home");setCategory("web");window.scrollTo({top:0,behavior:"smooth"})}}><b>⌂</b>Home</button><button className={bottomTab==="search"?"selected":""} onClick={()=>{setBottomTab("search");window.scrollTo({top:0,behavior:"smooth"})}}><b>⌕</b>Cerca</button><button className={bottomTab==="notifications"?"selected":""} onClick={()=>setBottomTab("notifications")}><b>♧</b>Notifiche</button><button className={bottomTab==="activity"?"selected":""} onClick={()=>setBottomTab("activity")}><b>◷</b>Attività</button></nav>
      <button className="profile-fab" aria-label="Apri profilo e opzioni" onClick={()=>setProfileOpen(!profileOpen)}>M</button>
      {profileOpen && <div className="profile-shade" onClick={()=>setProfileOpen(false)}><section className="profile-panel" onClick={e=>e.stopPropagation()}><button className="profile-close" onClick={()=>setProfileOpen(false)}>×</button><div className="profile-head"><span className="avatar">M</span><div><strong>Profilo OceanS</strong><small>Account RiverSpend</small></div></div><a href="/auth">Accedi / Crea profilo</a><a href="/account">Gestisci profilo</a><a href="/river-search/saved">Salvataggi e raccolte</a><a href="/river-search/history">Cronologia ricerche</a><a href="/river-search/settings">Impostazioni</a><a href="/river-search/safesearch">Ricerca sicura</a><a href="/river-search/preferences">Ricerca personalizzata</a><a href="/help">Aiuto e feedback</a><div className="profile-language">Lingua dell’app: <strong>{language.toUpperCase()}</strong></div></section></div>}
    </main>
    <style jsx>{`
      .header-tools{display:flex;align-items:center;gap:10px}.header-tools select{background:#0b3542;color:#eaffff;border:1px solid #4a9297;border-radius:10px;padding:8px;font-weight:700}.language-label{font-size:11px;color:#9bbdc5}.account-nav{max-width:980px;margin:-8px auto 0;display:flex;justify-content:flex-end}
      .account-nav a{display:inline-flex;align-items:center;border:1px solid #4a9297;border-radius:999px;padding:9px 15px;color:#eaffff;text-decoration:none;font-size:13px;font-weight:700;background:#0b3542}
      .account-nav a:hover{background:#14515b}
      .rsspons{max-width:760px;margin:0 auto 34px;padding:18px 20px;border:1px solid #b78a42;border-radius:18px;background:linear-gradient(120deg,#102f3d,#174452 60%,#263d46);display:flex;align-items:center;justify-content:space-between;gap:18px;box-shadow:0 12px 34px #0003}
      .spons-label{font-size:10px;font-weight:900;letter-spacing:1.8px;color:#f3c878}
      .spons-copy h2{font-size:19px;margin:7px 0;color:#fff}
      .spons-copy p{font-size:13px;line-height:1.5;color:#c5dce0;margin:0;max-width:470px}
      .spons-cta{flex-shrink:0;padding:12px 15px;border-radius:12px;background:#e8bd69;color:#182b32;text-decoration:none;font-size:13px;font-weight:900}
      .spons-cta:hover{background:#ffda8c}
      .river-search{min-height:100vh;padding-bottom:100px;background:radial-gradient(ellipse at 50% 20%,#124c59 0,#092c3b 42%,#061a28 100%);color:#eafaff;font-family:Arial,sans-serif;padding:0 22px 34px}
      header{height:76px;max-width:980px;margin:auto;display:flex;align-items:center;justify-content:space-between}
      .brand{font-size:30px;font-weight:900;letter-spacing:-2px;color:#eaffff;text-decoration:none}.brand span{color:#40d6cb}
      .tag,.hint,footer{font-size:11px;letter-spacing:1.5px;color:#9bbdc5}
      .search-engine-name{margin:-12px auto 16px;color:#f3c878;font-size:clamp(17px,3vw,23px);font-weight:900;letter-spacing:2px;text-shadow:0 0 18px #e6b85b55}\n      .hero{max-width:760px;margin:9vh auto 55px;text-align:center}.orb{margin:0 auto 22px;width:66px;height:66px;border-radius:22px;display:grid;place-items:center;background:linear-gradient(145deg,#1d8d91,#0c4053);box-shadow:0 12px 45px #25c6c044;font-size:30px;font-weight:900;color:#e9ffff}.orb span{color:#63eee0}
      h1{font-size:clamp(32px,6vw,54px);letter-spacing:-2px;margin:0 0 12px} .hero>p{color:#a9c8ce;font-size:16px;margin:0 0 30px}
      .searchbox{height:62px;background:#f5fbfc;border-radius:18px;padding:7px 8px 7px 19px;display:flex;align-items:center;gap:12px;box-shadow:0 15px 50px #0005}.searchbox>span{font-size:30px;color:#1b7180}.searchbox input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:#102e3a;font-size:16px}.searchbox button,.nova>button{border:0;border-radius:13px;background:#16a99f;color:#032a32;font-weight:800;padding:14px 22px;cursor:pointer}.searchbox button:disabled,.nova>button:disabled{opacity:.55}
      .hint{margin-top:17px;letter-spacing:.5px}.notice{max-width:760px;margin:20px auto;background:#392c22;color:#ffe0b6;border:1px solid #79552f;padding:15px;border-radius:12px}
      .results{max-width:760px;margin:0 auto}.resulthead{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ffffff20;padding-bottom:10px}.resulthead h2{font-size:19px}.resulthead span,.domain{color:#91b5bd;font-size:12px}.result{padding:18px 0;border-bottom:1px solid #ffffff18}.result h3{margin:7px 0;font-size:19px}.result h3 a{color:#8ce5e1;text-decoration:none}.result h3 a:hover{text-decoration:underline}.result p{color:#d0e0e3;line-height:1.55;margin:6px 0}.url{font-size:12px;color:#85b9a9;overflow-wrap:anywhere}
      .nova{margin-top:30px;padding:22px;border:1px solid #2a7880;border-radius:20px;background:#0b3441}.nova-title{display:flex;gap:12px;align-items:center}.nova-mark{width:38px;height:38px;display:grid;place-items:center;background:#b8fff0;color:#07515a;border-radius:13px;font-weight:900}.nova h2{margin:0;font-size:19px}.nova-title p{margin:4px 0;color:#9fc5c9;font-size:13px}.nova textarea{width:100%;margin:18px 0 10px;box-sizing:border-box;border:1px solid #39717a;border-radius:12px;background:#092733;color:#fff;padding:13px;font:inherit;resize:vertical}.nova>button{width:100%}.answer{margin-top:18px;padding:16px;background:#082a35;border-radius:12px;line-height:1.6}.answer h3{margin-top:0;color:#8ce5e1}.answer p{white-space:pre-wrap}
      .category-nav{max-width:900px;margin:26px auto 0;display:flex;gap:9px;overflow-x:auto;padding:5px 2px 12px;scrollbar-width:thin}.category{flex:0 0 auto;border:1px solid #ffffff24;background:#0b3542;color:#d9f3f5;border-radius:13px;padding:11px 14px;font-weight:700;cursor:pointer}.category span{margin-right:7px}.category.active{background:#d8f5f2;color:#07343e;border-color:#d8f5f2}.category-note{max-width:760px;margin:12px auto;padding:12px 15px;border:1px solid #4a9297;border-radius:12px;color:#c6e2e5;font-size:13px;line-height:1.45;text-align:left}.bottom-nav{position:fixed;z-index:20;bottom:0;left:0;right:0;height:72px;display:flex;justify-content:space-around;align-items:center;background:#071923f5;border-top:1px solid #ffffff20;backdrop-filter:blur(14px);padding-bottom:env(safe-area-inset-bottom)}.bottom-nav button{flex:1;height:100%;border:0;background:transparent;color:#9bbdc5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:11px;cursor:pointer}.bottom-nav button b{font-size:25px;font-weight:400}.bottom-nav button.selected{color:#74e3dc}.profile-fab{position:fixed;z-index:21;right:15px;top:88px;width:42px;height:42px;border:0;border-radius:50%;background:#12a6a6;color:white;font-size:20px;font-weight:800;box-shadow:0 4px 18px #0005;cursor:pointer}.profile-shade{position:fixed;z-index:30;inset:0;background:#0009;display:flex;justify-content:flex-end}.profile-panel{position:relative;width:min(88vw,390px);height:100%;overflow:auto;background:#101719;color:#effafa;padding:28px 20px;box-shadow:-10px 0 40px #0007}.profile-close{float:right;background:none;border:0;color:white;font-size:32px}.profile-head{display:flex;align-items:center;gap:14px;margin:30px 0 25px}.avatar{width:58px;height:58px;border-radius:50%;display:grid;place-items:center;background:#119fa7;font-size:26px}.profile-head small{display:block;color:#9bbdc5;margin-top:5px}.profile-panel>a{display:block;padding:17px 12px;border-bottom:1px solid #ffffff17;color:#e9f8f8;text-decoration:none}.profile-panel>a:hover{background:#18333a}.profile-language{padding:18px 12px;color:#9bbdc5}.profile-language strong{color:#fff}.footer{max-width:760px;margin:60px auto 0;display:flex;justify-content:space-between;gap:12px;letter-spacing:.5px}
      @media(max-width:560px){.river-search{padding:0 15px 100px}.header-tools{gap:6px;flex-wrap:wrap;justify-content:flex-end}.tag{display:none}.hero{margin-top:7vh}.searchbox{height:56px;padding-left:13px;gap:7px}.searchbox button{padding:13px 15px}.nova{padding:16px}footer{flex-direction:column;text-align:center}}
    `}</style>
  </>;
}