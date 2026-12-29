import Head from 'next/head';
import { useEffect, useState } from 'react';

// Regole diritti d'autore e guadagni contenuti RiverSpend.
// Testo originale, semplice. Regole della piattaforma, non consulenza legale:
// revisione di un avvocato consigliata prima del lancio pubblico.

const SECTIONS = [
  ['1. I tuoi contenuti restano tuoi',
   'Foto, video, musica, testi e disegni che crei tu restano di tua proprietà. Pubblicarli su RiverSpend non li rende liberi e non li regala a nessuno: il diritto d\'autore nasce quando crei l\'opera, senza bisogno di registrarla.'],
  ['2. Licenza a RiverSpend: solo per far funzionare il servizio',
   'Pubblicando, dai a RiverSpend una licenza limitata e gratuita per conservare, mostrare e distribuire il tuo contenuto dentro RiverSpend (feed, chat, Shop, anteprime, copie tecniche di sicurezza). RiverSpend non diventa proprietaria del tuo contenuto e non può venderlo come suo. Se cancelli il contenuto, la licenza finisce, salvo copie tecniche temporanee e obblighi di legge.'],
  ['3. Pubblica solo ciò che è tuo o hai il permesso di usare',
   'Puoi pubblicare contenuti tuoi oppure contenuti di altri solo se hai un permesso o una licenza valida. Non ripubblicare foto, video, film, serie, musica o testi di altri come se fossero tuoi. Condividere con gli strumenti RiverSpend mantenendo nome e attribuzione dell\'autore è diverso dal copiare e ripubblicare.'],
  ['4. Musica, film e marchi famosi: solo con licenza',
   'Una canzone famosa in un tuo video, una scena di film o un logo/marchio di un\'azienda non diventano tuoi perché li hai registrati col telefono. Senza licenza il contenuto può essere silenziato, limitato o rimosso. Usa musica libera, musica tua o musica con licenza chiara. Non usare marchi e loghi altrui in modo da far credere che un prodotto o un account sia ufficiale.'],
  ['5. Persone, minori e privacy',
   'Pubblica immagini di persone riconoscibili solo con il loro consenso, soprattutto minori e scene private. Non pubblicare documenti, indirizzi, numeri o dati personali di altri. In caso di pericolo o abuso chiama il 112.'],
  ['6. Contenuti originali RiverSpend protetti',
   'Nome RiverSpend, SpaceSignals, ScrollChat, River, loghi, gift Regali del Fiume, alfabeti SpaceSignals, suonerie, grafiche e testi originali della piattaforma sono protetti e appartengono a RiverSpend. Puoi usarli dentro RiverSpend come previsto dalle funzioni; non copiarli per altri servizi o venderli come tuoi.'],
  ['7. Come guadagnano i creatori, senza promesse',
   'Nessuno ti promette guadagni. Quando le funzioni economiche saranno attive, un creatore potrà guadagnare solo da contenuti propri o con licenza valida, tramite: regali degli utenti, abbonamenti, pubblicità mostrata solo con consenso degli utenti e vendite collegate su RiverSpendShop. Contenuti copiati o senza diritti non danno diritto a guadagni.'],
  ['8. Commissione RiverSpend dichiarata prima',
   'Su ogni guadagno RiverSpend può trattenere una commissione per far funzionare la piattaforma. La percentuale deve essere dichiarata prima, in modo chiaro, prima che tu accetti o guadagni. Se le percentuali cambiano, RiverSpend deve avvisarti prima che il cambiamento valga per i nuovi guadagni.'],
  ['9. Niente pagamenti finché non è tutto attivo davvero',
   'Finché verifica identità, dati fiscali e pagamenti veri non sono attivi e provati, RiverSpend non paga guadagni e non deve promettere saldi spendibili. Eventuali contatori mostrati prima sono solo informativi. I pagamenti, quando attivi, avvengono solo verso il titolare verificato e con le verifiche richieste dalla legge.'],
  ['10. Violazioni: rimozione e guadagni bloccati',
   'Se un contenuto viola i diritti di altri, RiverSpend può limitarlo o rimuoverlo rapidamente dopo una segnalazione credibile. I guadagni collegati a contenuti violanti possono essere bloccati, trattenuti o annullati. Chi viola più volte può essere sospeso o escluso dai guadagni e dalla piattaforma.'],
  ['11. Frodi e visualizzazioni finte vietate',
   'Sono vietati bot, visualizzazioni finte, Mi piace comprati, account falsi, auto-regali per gonfiare i guadagni e ogni trucco per falsare statistiche o incassi. RiverSpend può annullare guadagni e statistiche ottenuti così e sospendere l\'account. Nel centro comando del CEO entrano solo dati veri: niente numeri inventati.'],
  ['12. Tasse a carico del creatore',
   'Le tasse sui tuoi guadagni sono a carico tuo, secondo la legge del tuo Paese. Quando i pagamenti saranno attivi dovrai fornire dati fiscali veri e dichiarare i guadagni come richiesto. RiverSpend può dover trattenere o comunicare importi se la legge lo richiede.'],
  ['13. Segnalazione violazione e contro-segnalazione',
   'Se qualcuno ha pubblicato una tua opera senza permesso, usa il modulo qui sotto: nome, email, link del contenuto e descrizione dell\'opera. Verifichiamo e, se la segnalazione è credibile, limitiamo o rimuoviamo il contenuto rapidamente. Se il tuo contenuto è stato rimosso e ritieni di avere i diritti o un permesso, puoi inviare una contro-segnalazione con lo stesso modulo spiegando le prove: ricontrolliamo prima di decidere. Segnalazioni false o in malafede possono portare a sospensione.'],
  ['14. Regole della piattaforma, non consulenza legale',
   'Queste sono le regole della piattaforma RiverSpend, scritte in modo semplice per tutelare utenti e RiverSpend. Non sono consulenza legale e non sostituiscono la legge. Prima del lancio pubblico i testi definitivi vanno revisionati da un avvocato e completati con i dati ufficiali di RiverSpend.'],
];

const SUMMARIES = {
  en: ['Copyright & creator earnings rules', 'Your content stays yours. By publishing you give RiverSpend a limited licence only to store, show and distribute it inside the service. Publish only your own content or content you have permission/license for; famous music, films and brands need a licence. Creators may earn, with no promise of income, only from their own or licensed content via gifts, subscriptions, consent-based ads and linked Shop sales. RiverSpend commission is declared in advance and may change with notice. No payouts until identity, tax and real payments are active. Violating content can be removed and related earnings blocked or cancelled; repeat offenders may be suspended. Fake views and fraud are forbidden. Taxes are the creator\'s responsibility. Report violations with the form below; counter-notices are reviewed. Platform rules, not legal advice; lawyer review advised before public launch.'],
  es: ['Derechos de autor y ganancias de creadores', 'Tu contenido sigue siendo tuyo. Al publicar das a RiverSpend una licencia limitada solo para guardarlo, mostrarlo y distribuirlo dentro del servicio. Publica solo contenido tuyo o con permiso/licencia; música, películas y marcas famosas necesitan licencia. Los creadores pueden ganar, sin promesa de ingresos, solo con contenido propio o con licencia mediante regalos, suscripciones, publicidad con consentimiento y ventas vinculadas en Shop. La comisión de RiverSpend se declara antes y puede cambiar con aviso. Sin pagos hasta que identidad, impuestos y pagos reales estén activos. El contenido infractor puede eliminarse y las ganancias bloquearse o anularse; reincidentes pueden ser suspendidos. Vistas falsas y fraude prohibidos. Los impuestos son del creador. Denuncia con el formulario; las contranotificaciones se revisan. Reglas de la plataforma, no asesoría legal.'],
  fr: ['Droits d\'auteur et gains des créateurs', 'Votre contenu reste le vôtre. En publiant, vous donnez à RiverSpend une licence limitée pour le conserver, l\'afficher et le distribuer dans le service. Publiez uniquement votre contenu ou un contenu autorisé/licencié ; musique, films et marques célèbres exigent une licence. Les créateurs peuvent gagner, sans promesse de revenu, uniquement avec du contenu propre ou licencié via cadeaux, abonnements, publicité avec consentement et ventes Shop liées. La commission RiverSpend est déclarée à l\'avance et peut changer avec préavis. Aucun paiement tant qu\'identité, fiscalité et paiements réels ne sont pas actifs. Le contenu en infraction peut être retiré et les gains bloqués ou annulés ; les récidivistes peuvent être suspendus. Fausses vues et fraude interdites. Taxes à la charge du créateur. Signalez via le formulaire ; les contre-notifications sont examinées. Règles de la plateforme, pas un avis juridique.'],
  de: ['Urheberrecht & Creator-Einnahmen', 'Deine Inhalte bleiben deine. Mit dem Veröffentlichen gibst du RiverSpend eine begrenzte Lizenz nur zum Speichern, Zeigen und Verteilen innerhalb des Dienstes. Veröffentliche nur eigene oder erlaubte/lizenzierte Inhalte; berühmte Musik, Filme und Marken brauchen eine Lizenz. Creator können ohne Einkommensversprechen nur mit eigenen oder lizenzierten Inhalten über Geschenke, Abos, Werbung mit Einwilligung und verknüpfte Shop-Verkäufe verdienen. Die RiverSpend-Provision wird vorher erklärt und kann mit Ankündigung geändert werden. Keine Auszahlungen, bis Identität, Steuern und echte Zahlungen aktiv sind. Verletzende Inhalte können entfernt und Einnahmen blockiert oder annulliert werden; Wiederholungstäter können gesperrt werden. Fake-Aufrufe und Betrug verboten. Steuern trägt der Creator. Meldung über das Formular; Gegendarstellungen werden geprüft. Plattformregeln, keine Rechtsberatung.'],
  pt: ['Direitos de autor e ganhos de criadores', 'O teu conteúdo continua teu. Ao publicar dás à RiverSpend uma licença limitada apenas para guardar, mostrar e distribuir dentro do serviço. Publica só conteúdo teu ou com permissão/licença; música, filmes e marcas famosas precisam de licença. Criadores podem ganhar, sem promessa de rendimento, apenas com conteúdo próprio ou licenciado através de presentes, subscrições, publicidade com consentimento e vendas ligadas na Shop. A comissão RiverSpend é declarada antes e pode mudar com aviso. Sem pagamentos até identidade, fiscalidade e pagamentos reais estarem ativos. Conteúdo infrator pode ser removido e ganhos bloqueados ou anulados; reincidentes podem ser suspensos. Visualizações falsas e fraude proibidas. Impostos a cargo do criador. Denuncia no formulário; contranotificações são revistas. Regras da plataforma, não aconselhamento jurídico.'],
};

const LANGS = [['it', '🇮🇹 Italiano'], ['en', '🇬🇧 English'], ['es', '🇪🇸 Español'], ['fr', '🇫🇷 Français'], ['de', '🇩🇪 Deutsch'], ['pt', '🇵🇹 Português']];

export default function DirittiAutore() {
  const [lang, setLang] = useState('it');
  const [form, setForm] = useState({ reporter_name: '', reporter_email: '', app_area: 'scrollchat', content_url: '', work_description: '', details: '', good_faith: false });
  const [state, setState] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('riverspend-language');
      if (saved && LANGS.some(([c]) => c === saved)) setLang(saved);
    } catch {}
  }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setState('');
    try {
      const r = await fetch('/api/copyright-report', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || 'Segnalazione non inviata. Riprova.');
      setState('✅ ' + (body.message || 'Segnalazione ricevuta.'));
      setForm({ reporter_name: '', reporter_email: '', app_area: 'scrollchat', content_url: '', work_description: '', details: '', good_faith: false });
    } catch (err) {
      setState('⚠️ ' + err.message);
    } finally { setBusy(false); }
  }

  const input = { width: '100%', padding: '11px 12px', borderRadius: 10, border: '1px solid #b8e5e1', fontSize: 15, marginTop: 5, boxSizing: 'border-box' };
  const label = { display: 'block', fontWeight: 700, fontSize: 14, marginTop: 14 };

  return <>
    <Head>
      <title>Diritti d'autore e guadagni | RiverSpend</title>
      <meta name="description" content="Regole RiverSpend su diritti d'autore, contenuti, guadagni dei creatori, segnalazioni e rimozioni." />
    </Head>
    <main style={{ minHeight: '100vh', background: 'linear-gradient(180deg,#c9f5f3 0%,#e9fbfa 340px,#fff 100%)', color: '#173b43', fontFamily: 'Arial,Helvetica,sans-serif', padding: '22px 14px 50px' }}>
      <div style={{ maxWidth: 900, margin: 'auto' }}>
        <a href="/" style={{ color: '#087f83', fontWeight: 700, textDecoration: 'none' }}>← Torna a RiverSpend</a>
        <header style={{ background: 'rgba(255,255,255,.9)', border: '1px solid #b8e5e1', borderRadius: 24, padding: 'clamp(22px,5vw,40px)', marginTop: 14 }}>
          <div style={{ fontSize: 12, letterSpacing: 2, fontWeight: 800, color: '#168589' }}>RIVERSPEND · YOUR FLOW • YOUR SHOP</div>
          <h1 style={{ fontSize: 'clamp(30px,6vw,44px)', lineHeight: 1.12, margin: '12px 0' }}>©️ Diritti d'autore e guadagni contenuti</h1>
          <p style={{ fontSize: 16, lineHeight: 1.6 }}>Regole semplici per tutelare chi crea, gli utenti e RiverSpend: i tuoi contenuti restano tuoi, pubblichi solo ciò che hai il diritto di pubblicare, guadagni solo da contenuti tuoi o con licenza.</p>
          <label style={{ fontWeight: 700, fontSize: 14 }}>🌍 Lingua / Language{' '}
            <select value={lang} onChange={(e) => { setLang(e.target.value); try { localStorage.setItem('riverspend-language', e.target.value); } catch {} }} style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid #b8e5e1', fontSize: 15 }}>
              {LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
            </select>
          </label>
          {lang !== 'it' && SUMMARIES[lang] && (
            <div style={{ marginTop: 16, padding: 16, background: '#effdfb', border: '1px solid #b8e5e1', borderRadius: 14 }}>
              <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>{SUMMARIES[lang][0]}</h2>
              <p style={{ margin: 0, lineHeight: 1.65 }}>{SUMMARIES[lang][1]}</p>
              <p style={{ margin: '10px 0 0', fontSize: 13, opacity: .8 }}>Summary. The full Italian text below is the platform reference until full translations are published.</p>
            </div>
          )}
        </header>

        <section aria-label="Regole diritti d'autore" style={{ display: 'grid', gap: 12, margin: '18px 0' }}>
          {SECTIONS.map(([title, body]) => (
            <article key={title} style={{ background: '#fff', border: '1px solid #c5e8e4', borderRadius: 16, padding: '18px 20px' }}>
              <h2 style={{ fontSize: 18, margin: '0 0 7px', color: '#087f83' }}>{title}</h2>
              <p style={{ margin: 0, lineHeight: 1.65 }}>{body}</p>
            </article>
          ))}
        </section>

        <section id="segnala" style={{ background: '#fff', border: '2px solid #8ccbc5', borderRadius: 20, padding: 'clamp(18px,4vw,30px)' }}>
          <h2 style={{ marginTop: 0 }}>🚩 Segnala una violazione o invia una contro-segnalazione</h2>
          <p style={{ lineHeight: 1.6 }}>Compila il modulo: la segnalazione viene salvata e vista dal centro comando RiverSpend. Ti ricontattiamo all'email indicata. Non inviare password o documenti sensibili.</p>
          <form onSubmit={submit}>
            <label style={label}>Il tuo nome
              <input style={input} value={form.reporter_name} onChange={set('reporter_name')} required maxLength={120} autoComplete="name" />
            </label>
            <label style={label}>Email per ricontattarti
              <input style={input} type="email" value={form.reporter_email} onChange={set('reporter_email')} required maxLength={200} autoComplete="email" />
            </label>
            <label style={label}>Dove si trova il contenuto
              <select style={input} value={form.app_area} onChange={set('app_area')}>
                <option value="scrollchat">ScrollChat</option>
                <option value="spacesignals">SpaceSignals</option>
                <option value="shop">RiverSpendShop</option>
                <option value="socialnetwork">RiverSpendSocialNetwork</option>
                <option value="river">RiverSSAI / River</option>
                <option value="altro">Altro RiverSpend</option>
              </select>
            </label>
            <label style={label}>Link del contenuto segnalato (o dove trovarlo)
              <input style={input} value={form.content_url} onChange={set('content_url')} required maxLength={1000} placeholder="https://…" />
            </label>
            <label style={label}>Opera tua o che rappresenti
              <textarea style={input} rows={3} value={form.work_description} onChange={set('work_description')} required maxLength={2000} placeholder="Esempio: foto/video/canzone creata da me il… pubblicata anche su…" />
            </label>
            <label style={label}>Dettagli o prove (facoltativo)
              <textarea style={input} rows={3} value={form.details} onChange={set('details')} maxLength={3000} />
            </label>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 16, fontSize: 14, lineHeight: 1.5 }}>
              <input type="checkbox" checked={form.good_faith} onChange={set('good_faith')} required style={{ marginTop: 3 }} />
              <span>Dichiaro in buona fede di essere il titolare dei diritti o di rappresentarlo, oppure, per una contro-segnalazione, di avere i diritti o un permesso sul contenuto rimosso. So che segnalazioni false possono portare a sospensione.</span>
            </label>
            <button type="submit" disabled={busy} style={{ marginTop: 18, width: '100%', padding: '14px 18px', borderRadius: 999, border: 0, background: '#087f83', color: '#fff', fontWeight: 800, fontSize: 16, opacity: busy ? .6 : 1 }}>
              {busy ? 'Invio…' : 'Invia segnalazione'}
            </button>
            {state && <p role="status" style={{ marginTop: 14, padding: 12, borderRadius: 12, background: '#effdfb', border: '1px solid #b8e5e1', lineHeight: 1.55 }}>{state}</p>}
          </form>
        </section>

        <footer style={{ borderTop: '1px solid #c5e8e4', marginTop: 26, paddingTop: 16, color: '#54777b', fontSize: 13, lineHeight: 1.7 }}>
          <a href="/tutela" style={{ color: '#087f83', fontWeight: 700 }}>Tutela e assistenza</a>{' · '}
          <a href="/tutela#privacy" style={{ color: '#087f83', fontWeight: 700 }}>Privacy</a>
          <div>RiverSpend · Regole diritti d'autore e guadagni contenuti · Regole della piattaforma, revisione avvocato consigliata prima del lancio pubblico.</div>
        </footer>
      </div>
    </main>
  </>;
}
