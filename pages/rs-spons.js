import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const DURATA_OFFERTA_MS = 15 * 60 * 1000;
const FINE_ROSSO_MS = 30 * 1000;

function OffertaATempoDemo() {
  const [inizio, setInizio] = useState(null);
  const [adesso, setAdesso] = useState(Date.now());
  const [prezzoBase, setPrezzoBase] = useState('20.00');

  useEffect(() => {
    if (!inizio) return undefined;
    const interval = window.setInterval(() => setAdesso(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [inizio]);

  const rimanente = inizio ? Math.max(0, DURATA_OFFERTA_MS - (adesso - inizio)) : DURATA_OFFERTA_MS;
  const secondi = Math.ceil(rimanente / 1000);
  const scaduta = Boolean(inizio) && rimanente === 0;
  const fascia = secondi > 600 ? { aumento: 0, nome: 'Prezzo iniziale' } : secondi > 300 ? { aumento: 5, nome: 'Fascia 2' } : secondi > 60 ? { aumento: 10, nome: 'Fascia 3' } : { aumento: 15, nome: 'Fascia finale' };
  const prezzo = (Math.max(0, Number(prezzoBase) || 0) + fascia.aumento).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
  const formatoTempo = (value) => String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
  const urgente = Boolean(inizio) && rimanente <= FINE_ROSSO_MS && !scaduta;

  return (
    <section className="mt-7 rounded-2xl border border-cyan-300 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="rs-offerte-tempo-title">
      <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">RiverSpendShop · RS Spons</p>
      <h2 id="rs-offerte-tempo-title" className="mt-2 text-2xl font-extrabold">⏱️ RS Spons Affrettati</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">Offerta dimostrativa di 15 minuti, prezzo a fasce predefinite e timer visibile. Il prezzo aumenta secondo la fascia raggiunta; la disponibilità non viene modificata.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="rounded-xl bg-slate-50 p-4">
          <label htmlFor="rs-timer-prezzo-base" className="block text-sm font-bold text-slate-700">Prezzo iniziale (€)</label>
          <input id="rs-timer-prezzo-base" type="number" min="0" step="0.01" value={prezzoBase} onChange={(event) => setPrezzoBase(event.target.value)} disabled={Boolean(inizio) && !scaduta} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-lg font-bold text-slate-900 disabled:bg-slate-100" />
          <p className="mt-2 text-xs text-slate-500">Regole demo: oltre 10 min +0 € · da 10 a 5 min +5 € · da 5 a 1 min +10 € · ultimo minuto +15 €.</p>
        </div>
        <div className={'rounded-xl border p-4 text-center ' + (urgente ? 'animate-pulse border-red-500 bg-red-50 text-red-700' : scaduta ? 'border-slate-300 bg-slate-100 text-slate-600' : 'border-cyan-300 bg-cyan-50 text-cyan-900')}>
          <p className="text-xs font-extrabold uppercase tracking-wider">{scaduta ? 'Offerta scaduta' : 'Tempo rimanente'}</p>
          <p className="mt-1 font-mono text-4xl font-black tabular-nums" aria-live="polite">{formatoTempo(secondi)}</p>
          <p className="mt-2 text-sm font-bold">{scaduta ? 'Prezzo finale: ' + prezzo : fascia.nome + ' · ' + prezzo}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => { setInizio(Date.now()); setAdesso(Date.now()); }} disabled={Boolean(inizio) && !scaduta} className="rounded-xl bg-cyan-700 px-5 py-3 font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">▶ Avvia timer 15 minuti</button>
        <button type="button" onClick={() => { setInizio(null); setAdesso(Date.now()); }} className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-bold text-slate-700">↻ Azzera demo</button>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">Demo locale: non pubblica offerte, non salva campagne e non esegue pagamenti. Per l’uso reale, prezzo e scadenza devono essere salvati e verificati lato server.</p>
    </section>
  );
}

export default function RsSponsPage() {
  const [demoAttiva, setDemoAttiva] = useState(false);
  const [riverAiAdsEnabled, setRiverAiAdsEnabled] = useState(false);
  const [riverAiAdsMode, setRiverAiAdsMode] = useState('balanced');
  const [riverAiAdsMuted, setRiverAiAdsMuted] = useState([]);
  const [riverAiAdsReady, setRiverAiAdsReady] = useState(false);
  const [riverAiAdsSaving, setRiverAiAdsSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive || !user) { if (alive) setRiverAiAdsReady(true); return; }
      const { data, error } = await supabase.from('rs_ai_personalization_preferences')
        .select('enabled,diversity_mode,muted_categories').eq('user_id', user.id).maybeSingle();
      if (alive && !error && data) {
        setRiverAiAdsEnabled(Boolean(data.enabled));
        setRiverAiAdsMode(data.diversity_mode || 'balanced');
        setRiverAiAdsMuted(data.muted_categories || []);
      }
      if (alive) setRiverAiAdsReady(true);
    })();
    return () => { alive = false; };
  }, []);

  async function saveRiverAiAds(next = {}) {
    setRiverAiAdsSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setRiverAiAdsSaving(false); return; }
    const enabled = next.enabled ?? riverAiAdsEnabled;
    const diversityMode = next.diversityMode ?? riverAiAdsMode;
    const mutedCategories = next.mutedCategories ?? riverAiAdsMuted;
    const { error } = await supabase.from('rs_ai_personalization_preferences').upsert({
      user_id: user.id, enabled, diversity_mode: diversityMode, muted_categories: mutedCategories, updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    if (!error) {
      setRiverAiAdsEnabled(enabled);
      setRiverAiAdsMode(diversityMode);
      setRiverAiAdsMuted(mutedCategories);
    }
    setRiverAiAdsSaving(false);
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-cyan-100 via-sky-50 to-white px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-4xl">
        <a href="/" className="text-sm font-semibold text-cyan-700">← Torna a RiverSpendShop</a>

        <section className="mt-5 rounded-3xl border border-amber-400/70 bg-white/95 p-6 shadow-2xl sm:p-10">
          <div className="flex items-start justify-between gap-4">
            <div className="text-4xl">🎬</div>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-50 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              DEMO ATTIVA
            </span>
          </div>

          <p className="mt-4 text-xs font-bold uppercase tracking-[0.25em] text-amber-600">RiverSpend</p>
          <h1 className="mt-2 text-3xl font-extrabold sm:text-5xl">RS Spons</h1>
          <p className="mt-3 max-w-2xl text-slate-600">
            La piattaforma pubblicitaria video di RiverSpendShop per aziende, brand e campagne sponsorizzate.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
              <strong>🥇 RS Spons Gold</strong>
              <p className="mt-1 text-sm text-slate-600">Campagne premium e massima visibilità.</p>
            </div>
            <div className="rounded-2xl border border-slate-300 bg-slate-50 p-4">
              <strong>🥈 RS Spons Silver</strong>
              <p className="mt-1 text-sm text-slate-600">Campagne mirate per categorie e pubblico.</p>
            </div>
            <div className="rounded-2xl border border-orange-300 bg-orange-50 p-4">
              <strong>🥉 RS Spons Bronze</strong>
              <p className="mt-1 text-sm text-slate-600">Presenza sponsorizzata essenziale.</p>
            </div>
            <div className="rounded-2xl border border-cyan-300 bg-cyan-50 p-4">
              <strong>📊 Statistiche</strong>
              <p className="mt-1 text-sm text-slate-600">Visualizzazioni, completamenti e click.</p>
            </div>
          </div>

          <div className="mt-7 rounded-2xl border border-cyan-200 bg-cyan-50 p-4 text-sm text-slate-700">
            <strong>Modalità demo:</strong> per ora RS Spons è una vetrina dimostrativa. Gli spot pubblicitari
            saranno contenuti separati dai video caricati dagli utenti e dovranno essere autorizzati/licenziati.
          </div>

          <section className="mt-7 rounded-2xl border border-amber-300/50 bg-slate-950 p-5 text-white sm:p-6" aria-labelledby="riverai-spons-title">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-300">RiverAI · RS Spons</p>
            <h2 id="riverai-spons-title" className="mt-2 text-xl font-extrabold">Pubblicità più pertinenti, con preferenze RiverAI condivise</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">Se attivi la personalizzazione, RiverAI potrà usare le tue interazioni sui servizi RiverSpend per ordinare campagne RiverSpend approvate in base ai tuoi interessi e mostrarti pubblicità più pertinenti. Non osserva quello che fai su Amazon, Meta, TikTok o altre app.</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
              <div><strong className="text-sm">Personalizzazione RiverAI</strong><p className="mt-1 text-xs text-slate-400">La scelta è facoltativa, condivisa con gli altri servizi RiverSpend e revocabile in qualsiasi momento.</p></div>
              <button type="button" disabled={!riverAiAdsReady || riverAiAdsSaving} onClick={() => saveRiverAiAds({ enabled: !riverAiAdsEnabled })} className="rounded-full bg-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40">{riverAiAdsSaving ? 'Salvo…' : riverAiAdsEnabled ? 'Disattiva' : 'Attiva'}</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-300">Stile degli annunci<select value={riverAiAdsMode} disabled={!riverAiAdsEnabled || riverAiAdsSaving} onChange={(event) => saveRiverAiAds({ diversityMode: event.target.value })} className="mt-2 w-full rounded-lg border border-slate-700 bg-black p-3 text-sm text-white"><option value="balanced">Equilibrato</option><option value="explore">Scopri novità</option><option value="focused">Più affini ai miei interessi</option></select></label>
              <div><p className="text-xs font-bold text-slate-300">Categorie da escludere</p><div className="mt-2 flex flex-wrap gap-2">{['moda','tecnologia','gaming','sport','arte','food','viaggi','casa','motori','libri'].map((category) => { const selected = riverAiAdsMuted.includes(category); return <button key={category} type="button" disabled={!riverAiAdsEnabled || riverAiAdsSaving} onClick={() => saveRiverAiAds({ mutedCategories: selected ? riverAiAdsMuted.filter((item) => item !== category) : [...riverAiAdsMuted, category] })} className={`rounded-full border px-3 py-2 text-xs ${selected ? 'border-amber-300 bg-amber-300 text-black' : 'border-slate-600 text-slate-200'} disabled:opacity-40`}>{category}</button>; })}</div></div>
            </div>
            <p className="mt-4 text-xs leading-5 text-slate-400">Stato tecnico: le preferenze sono collegate; la selezione automatica delle campagne sarà effettiva quando saranno disponibili campagne reali approvate e il relativo flusso di impressioni/click. Le campagne dimostrative non vengono conteggiate.</p>
          </section>

          <OffertaATempoDemo />

          <section className="mt-7 rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50 to-white p-5 sm:p-6" aria-labelledby="super-fast-title">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-700">RiverSpendShop · Offerte speciali</p>
            <h2 id="super-fast-title" className="mt-2 text-2xl font-extrabold">⚡ Super Fast SuperSpend</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">La vetrina dedicata alle offerte che stanno per scadere. Ogni offerta mostra il timer reale della campagna, il prezzo applicabile e lo stato: attiva, ultimi 30 secondi oppure scaduta.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <article className="rounded-xl border border-cyan-200 bg-white p-4">
                <p className="font-extrabold text-slate-900">⏱️ Offerta a tempo</p>
                <p className="mt-1 text-sm text-slate-600">Durata predefinita di 15 minuti, con prezzo a fasce dichiarate in anticipo.</p>
              </article>
              <article className="rounded-xl border border-red-200 bg-white p-4">
                <p className="font-extrabold text-red-700">🔴 Ultimi 30 secondi</p>
                <p className="mt-1 text-sm text-slate-600">Il timer passa al rosso lampeggiante; l'animazione rispetta l'impostazione di movimento ridotto del dispositivo.</p>
              </article>
              <article className="rounded-xl border border-amber-200 bg-white p-4">
                <p className="font-extrabold text-slate-900">📈 Prezzo a fasce</p>
                <p className="mt-1 text-sm text-slate-600">Il prezzo cambia solo secondo regole pubblicate prima dell'avvio, senza modifiche casuali o retroattive.</p>
              </article>
              <article className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="font-extrabold text-slate-900">⌛ Offerte in scadenza</p>
                <p className="mt-1 text-sm text-slate-600">A scadenza raggiunta l'offerta deve risultare terminata e non essere più acquistabile al prezzo precedente.</p>
              </article>
            </div>
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
              <p className="font-extrabold text-slate-900">Pacchetti RS Spons Affrettati</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {['10 offerte', '25 offerte', '50 offerte', '100 offerte'].map((pacchetto) => (
                  <div key={pacchetto} className="rounded-lg bg-slate-50 px-3 py-3 text-center text-sm font-bold text-slate-800">{pacchetto}</div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">I pacchetti sono mostrati come proposta commerciale: prezzi, acquisto e attivazione automatica non sono ancora collegati a un pagamento reale.</p>
            </div>
          </section>

          <div className="mt-6 rounded-2xl border border-cyan-200 bg-cyan-50 p-4">
            <p className="font-black text-slate-900">🧢 Anche i privati possono sponsorizzare</p>
            <p className="mt-1 text-sm text-slate-600">Hai un cappellino, una borsa, una console o qualsiasi altro prodotto? Carica le foto e RS Spons Creator può preparare automaticamente uno spot professionale da promuovere.</p>
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a href="/rs-spons/campagna" className="rounded-xl bg-amber-500 px-5 py-3 text-center font-extrabold text-slate-950 shadow-lg hover:bg-amber-400">
              📍 Crea una campagna RSSpons
            </a>
            <a href="/rs-spons/creator" className="rounded-xl bg-cyan-600 px-5 py-3 text-center font-extrabold text-white shadow-lg hover:bg-cyan-700">
              ✨ Crea automaticamente la pubblicità
            </a>
            <button
              type="button"
              onClick={() => setDemoAttiva(true)}
              className="rounded-xl border border-cyan-300 bg-cyan-50 px-5 py-3 font-extrabold text-cyan-800"
            >
              🎬 Attiva campagna demo
            </button>
          </div>

          {demoAttiva && (
            <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4 font-semibold text-emerald-800">
              ✅ Campagna demo RS Spons attivata. Nessun pagamento e nessuna campagna reale vengono creati.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
