import { useMemo, useState } from 'react';

const CODES = [
  // Radio discipline and acknowledgements
  ['ACKNOWLEDGE','Conferma di aver ricevuto e compreso il messaggio.','Comunicazioni'],
  ['AFFIRM','Sì / affermativo.','Comunicazioni'],
  ['BREAK','Separazione tra parti di un messaggio; uso dipendente dalla procedura.','Comunicazioni'],
  ['CORRECT','Hai ragione / correzione di quanto appena detto.','Comunicazioni'],
  ['DISREGARD','Ignora il messaggio o l’istruzione precedente.','Comunicazioni'],
  ['GO AHEAD','Procedi con la trasmissione del messaggio.','Comunicazioni'],
  ['NEGATIVE','No / negativo.','Comunicazioni'],
  ['OUT','Fine della trasmissione; non è richiesta risposta.','Comunicazioni'],
  ['OVER','Ho finito di parlare e attendo risposta.','Comunicazioni'],
  ['READ BACK','Ripeti il messaggio ricevuto per verificarne la correttezza.','Comunicazioni'],
  ['ROGER','Ricevuto; non significa necessariamente che verrà eseguito.','Comunicazioni'],
  ['SAY AGAIN','Ripeti l’ultima trasmissione o la parte indicata.','Comunicazioni'],
  ['STAND BY','Attendi; seguirà un’altra comunicazione.','Comunicazioni'],
  ['WILCO','Ricevuto, compreso e verrà eseguito.','Comunicazioni'],
  ['I SAY AGAIN','Ripeto per chiarezza.','Comunicazioni'],
  ['RADIO CHECK','Richiesta di verifica della qualità e leggibilità radio.','Comunicazioni'],
  ['LOUD AND CLEAR','Ricezione forte e chiara.','Comunicazioni'],
  ['WEAK BUT READABLE','Segnale debole ma comprensibile.','Comunicazioni'],
  ['UNABLE','Impossibile eseguire o soddisfare la richiesta.','Comunicazioni'],
  ['WAIT','Attendi brevemente.','Comunicazioni'],
  // Air picture and identification
  ['BANDIT','Contatto aereo identificato come ostile secondo le procedure applicabili.','Aeronautica'],
  ['BOGEY','Contatto aereo non ancora identificato.','Aeronautica'],
  ['BOGEY DOPE','Richiesta di informazioni sul contatto aereo sconosciuto più rilevante.','Aeronautica'],
  ['BRAA','Formato di comunicazione di rilevamento, distanza, altitudine e aspetto.','Aeronautica'],
  ['DECLARE','Richiesta di identificazione di un contatto.','Aeronautica'],
  ['FRIENDLY','Contatto identificato come amico.','Aeronautica'],
  ['HOSTILE','Contatto identificato come ostile secondo le regole applicabili.','Aeronautica'],
  ['NO JOY','Contatto o bersaglio non acquisito visivamente / non individuato.','Aeronautica'],
  ['TALLY','Contatto o bersaglio acquisito visivamente.','Aeronautica'],
  ['VISUAL','Aeromobile amico acquisito visivamente.','Aeronautica'],
  ['BLIND','Aeromobile amico non acquisito visivamente.','Aeronautica'],
  ['FADED','Contatto radar precedentemente rilevato non più visibile sul sensore.','Aeronautica'],
  ['POP-UP','Comparsa improvvisa di un contatto o di una situazione.','Aeronautica'],
  ['MERGE','Due o più aeromobili sono molto vicini e possono apparire come un unico contatto.','Aeronautica'],
  ['ANGELS','Quota espressa in migliaia di piedi.','Aeronautica'],
  ['BINGO','Livello carburante pianificato per il rientro.','Aeronautica'],
  ['JOKER','Livello carburante prestabilito che segnala una soglia di attenzione.','Aeronautica'],
  ['RTB','Return to Base: rientro alla base.','Aeronautica'],
  ['WINCHESTER','Munizioni disponibili esaurite.','Aeronautica'],
  ['SPLASH','Conferma di impatto o distruzione, secondo il contesto.','Aeronautica'],
  ['FOX ONE','Chiamata radio associata al lancio di un missile aria-aria a guida radar semiattiva.','Aeronautica'],
  ['FOX TWO','Chiamata radio associata al lancio di un missile aria-aria a guida infrarossa.','Aeronautica'],
  ['FOX THREE','Chiamata radio associata al lancio di un missile aria-aria a guida radar attiva.','Aeronautica'],
  ['SPIKE','Indicazione di una possibile illuminazione/aggancio radar ostile rilevata dai sensori.','Aeronautica'],
  ['MUD','Avviso di rilevamento radar associato a una minaccia antiaerea da terra.','Aeronautica'],
  ['NAILS','Rilevamento radar di sorveglianza o ricerca, secondo il contesto e la procedura.','Aeronautica'],
  ['PITBULL','Indicazione convenzionale che un missile radar attivo è passato alla propria ricerca autonoma.','Aeronautica'],
  ['NOTCH','Descrizione di una manovra evasiva rispetto a una minaccia radar; termine contestuale.','Aeronautica'],
  // Air-to-surface and support terminology
  ['RIFLE','Chiamata associata al lancio di un missile aria-superficie.','Supporto'],
  ['PICKLE','Chiamata associata allo sgancio di un ordigno.','Supporto'],
  ['MAGNUM','Chiamata associata al lancio di un missile antiradiazione.','Supporto'],
  ['BRUISER','Chiamata associata al lancio di un missile antinave.','Supporto'],
  ['SHOT','Segnalazione di uno sparo / colpo, secondo il contesto.','Supporto'],
  ['DANGER CLOSE','Avviso che un supporto di fuoco è vicino a personale amico; richiede procedure e autorizzazioni specifiche.','Supporto'],
  ['CHECK FIRE','Richiesta/ordine di interrompere il fuoco.','Supporto'],
  ['CEASE FIRE','Ordine di cessare il fuoco.','Supporto'],
  ['BROKEN ARROW','Chiamata di emergenza per una situazione critica di forze amiche; significato e uso dipendono dalla dottrina.','Supporto'],
  ['SMOKE','Riferimento a fumo o segnalazione fumogena; significato definito dal contesto.','Supporto'],
  ['LASER ON','Indicazione che un designatore laser è attivo.','Supporto'],
  ['LASER OFF','Indicazione che un designatore laser è spento.','Supporto'],
  // Maritime and general operational status
  ['MAYDAY','Chiamata internazionale di soccorso per pericolo grave e imminente.','Navale e soccorso'],
  ['PAN-PAN','Chiamata di urgenza; situazione seria ma non necessariamente pericolo immediato per la vita.','Navale e soccorso'],
  ['SECURITÉ','Avviso di sicurezza relativo alla navigazione o a informazioni importanti.','Navale e soccorso'],
  ['MAN OVERBOARD','Persona caduta in mare.','Navale e soccorso'],
  ['SAR','Search and Rescue: ricerca e soccorso.','Navale e soccorso'],
  ['SITREP','Situation Report: rapporto sintetico sulla situazione.','Stato operativo'],
  ['SPOTREP','Spot Report: segnalazione sintetica di un evento o contatto.','Stato operativo'],
  ['MEDEVAC','Evacuazione medica.','Stato operativo'],
  ['CASEVAC','Evacuazione di feriti da un’area, senza implicare necessariamente mezzi medici dedicati.','Stato operativo'],
  ['ETA','Estimated Time of Arrival: orario stimato di arrivo.','Stato operativo'],
  ['ETD','Estimated Time of Departure: orario stimato di partenza.','Stato operativo'],
  ['LZ','Landing Zone: zona di atterraggio.','Stato operativo'],
  ['PZ','Pickup Zone: zona di raccolta / imbarco.','Stato operativo'],
  ['AO','Area of Operations: area delle operazioni.','Stato operativo'],
  ['HQ','Headquarters: comando / quartier generale.','Stato operativo'],
  ['TOT','Time on Target: orario previsto sul punto/obiettivo, secondo il contesto.','Stato operativo'],
  ['NTR','Nothing To Report: nulla da segnalare.','Stato operativo'],
  ['ALL CLEAR','Situazione dichiarata libera da pericolo immediato, dopo verifica.','Stato operativo'],
  ['CONTACT','Segnalazione di un contatto o di un evento; richiede dettagli contestuali.','Stato operativo']
];

const CATEGORIES = ['Tutti', 'Comunicazioni', 'Aeronautica', 'Supporto', 'Navale e soccorso', 'Stato operativo'];

export default function SignalsBrevityCodes() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Tutti');
  const [copied, setCopied] = useState('');
  const filtered = useMemo(() => CODES.filter(([code, meaning, group]) =>
    (category === 'Tutti' || group === category) &&
    (!query.trim() || (code + ' ' + meaning).toLowerCase().includes(query.trim().toLowerCase()))
  ), [query, category]);

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
    } catch {
      setCopied('Copia non disponibile: seleziona il testo.');
    }
  }

  return <section className="space-y-3">
    <div className="rounded-2xl border border-emerald-900/15 bg-white p-3">
      <div className="text-xs font-black uppercase tracking-wider text-emerald-900">Glossario radio internazionale</div>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">Raccolta di termini e codici diffusi in ambito radio, aeronautico, marittimo e operativo. Il significato può variare tra Paesi, forze armate, epoche e procedure: verifica sempre la pubblicazione ufficiale applicabile.</p>
      <div className="mt-3 flex items-center justify-between text-xs font-bold text-slate-600"><span>{filtered.length} voci visualizzate</span><span>{CODES.length} voci in raccolta</span></div>
    </div>
    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cerca codice o significato…" className="w-full rounded-xl border border-emerald-900/20 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-emerald-700" />
    <div className="flex gap-2 overflow-x-auto pb-1">{CATEGORIES.map((item) => <button key={item} type="button" onClick={() => setCategory(item)} className={'shrink-0 rounded-full px-3 py-2 text-xs font-bold ' + (category === item ? 'bg-[#263b2a] text-white' : 'bg-white text-[#263b2a]')}>{item}</button>)}</div>
    <div className="space-y-2">{filtered.map(([code, meaning, group]) => <article key={code} className="rounded-xl border border-emerald-900/15 bg-white p-3">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-sm font-black tracking-wide text-[#263b2a]">{code}</div><div className="mt-1 text-sm leading-relaxed text-slate-700">{meaning}</div><div className="mt-2 text-[10px] font-bold uppercase tracking-wider text-emerald-800">{group}</div></div><button type="button" onClick={() => copy(code + ' — ' + meaning)} className="shrink-0 rounded-lg bg-[#263b2a] px-3 py-2 text-[11px] font-bold text-white">Copia</button></div>
    </article>)}</div>
    {!filtered.length && <p className="rounded-xl bg-white p-4 text-sm text-slate-600">Nessun codice trovato. Prova un’altra ricerca.</p>}
    {copied && <p role="status" className="text-center text-xs font-semibold text-emerald-800">{copied === 'Copia non disponibile: seleziona il testo.' ? copied : 'Codice copiato negli appunti.'}</p>}
    <p className="text-[11px] leading-relaxed text-slate-500">Nota: questa è una guida di consultazione, non un manuale operativo né un sistema di cifratura. Non sostituisce le procedure radio ufficiali. Alcune voci sono espressioni standard di comunicazione e non brevity codes tattici in senso stretto.</p>
  </section>;
}
