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
  ["ABORT","Comunicazione che indica l’annullamento di una missione o attività.","Aeronautica"],
  ["ACTION","Chiamata direttiva per avviare l’azione prevista dal contesto e dal briefing.","Aeronautica"],
  ["ALPHA CHECK","Richiesta di conferma di direzione e distanza rispetto a un punto di riferimento.","Aeronautica"],
  ["ANCHOR","Mantenere un’orbita attorno a un punto designato.","Aeronautica"],
  ["AS FRAGGED","Eseguire il compito secondo quanto assegnato nel piano o briefing.","Aeronautica"],
  ["BEAMING","Descrizione dell’aspetto relativo di un contatto; termine aeronautico contestuale.","Aeronautica"],
  ["BENT","Sistema indicato non operativo.","Stato operativo"],
  ["BIRD","Riferimento a un missile terra-aria amico; verificare lo standard usato.","Aeronautica"],
  ["BOOMERANG","Indicazione che un velivolo o volo sta rientrando alla base.","Aeronautica"],
  ["BREAK AWAY","Chiamata di separazione tra aeromobile cisterna e ricevente.","Aeronautica"],
  ["BREVITY","Richiesta di rendere le trasmissioni più brevi e concise.","Comunicazioni"],
  ["BUDDY LOCK","Segnalazione di aggancio da parte di un sensore amico.","Aeronautica"],
  ["BUDDY SPIKE","Segnalazione di un rilevamento radar proveniente da un velivolo amico.","Aeronautica"],
  ["BULLDOG","Chiamata associata al lancio di un missile antinave; significato dipendente dallo standard.","Aeronautica"],
  ["BULLSEYE","Punto di riferimento comune per comunicare posizioni relative.","Aeronautica"],
  ["BUSTER","Richiesta di mantenere velocità elevata nei limiti operativi consentiti.","Aeronautica"],
  ["BUZZER","Indicazione di disturbo o interferenza nelle comunicazioni o nei sensori.","Aeronautica"],
  ["CHICKS","Termine informale per indicare aeromobili amici; uso non universale.","Aeronautica"],
  ["CLEAN","Descrizione di una condizione senza contatti o carichi aggiuntivi; dipende dal contesto.","Aeronautica"],
  ["CLOSING","La distanza tra due elementi si sta riducendo.","Aeronautica"],
  ["COLD","Descrive un contatto o una direzione che si allontana, secondo il contesto.","Aeronautica"],
  ["CONNING","Scia di condensazione osservata dietro un velivolo.","Aeronautica"],
  ["DEFENSIVE","Segnalazione di una postura o reazione difensiva.","Aeronautica"],
  ["DEPLOY","Ordine di dirigersi verso una posizione prestabilita.","Stato operativo"],
  ["DISENGAGE","Interrompere l’attività di ingaggio secondo le procedure applicabili.","Aeronautica"],
  ["DIVERT","Dirigersi verso una destinazione o base alternativa.","Aeronautica"],
  ["ENGAGE","Indicazione di iniziare l’attività prevista; valgono autorizzazioni e regole applicabili.","Aeronautica"],
  ["EXTEND","Aumentare distanza o separazione; termine aeronautico contestuale.","Aeronautica"],
  ["FEET WET / FEET DRY","Indicazione che il velivolo si trova rispettivamente sopra mare o terra.","Aeronautica"],
  ["FENCE IN / FENCE OUT","Indicazione di ingresso o uscita da una fase o area operativa.","Aeronautica"],
  ["FLARES","Segnalazione di flare osservati o impiegati; contesto necessario.","Aeronautica"],
  ["FLASH","Attivazione temporanea del sistema o segnale specificato, secondo procedura.","Aeronautica"],
  ["FLOAT","Richiesta di aumentare la separazione laterale mantenendo il riferimento previsto.","Aeronautica"],
  ["FURBALL","Situazione con più velivoli amici e ostili molto ravvicinati e mescolati.","Aeronautica"],
  ["GADGET","Riferimento a un radar o altro emettitore a bordo.","Aeronautica"],
  ["GATE","Richiesta di velocità molto elevata, nei limiti operativi consentiti.","Aeronautica"],
  ["GENIE","Indicazione relativa all’impiego di contromisure elettroniche; uso contestuale.","Aeronautica"],
  ["GUNS","Chiamata associata all’impiego del cannone; significato da verificare nello standard applicabile.","Aeronautica"],
  ["HEADS UP","Avviso per richiamare l’attenzione su un’attività o situazione rilevante.","Comunicazioni"],
  ["HITS","Segnalazione di impatto o colpo a segno, secondo il contesto.","Supporto"],
  ["HOTDOG","Avviso relativo a un velivolo vicino a un confine o limite di spazio aereo; verificare la procedura.","Aeronautica"],
  ["JAMMING","Disturbo intenzionale di segnali o comunicazioni elettroniche.","Aeronautica"],
  ["JINK","Manovra imprevedibile; termine aeronautico contestuale.","Aeronautica"],
  ["KNOCK IT OFF","Richiesta di interrompere un’attività o esercitazione in corso.","Comunicazioni"],
  ["LOCKED","Indicazione generica di aggancio da parte di un sensore; specificare la fonte se nota.","Aeronautica"],
  ["MAPPING","Indicazione di funzionamento radar in modalità mappatura del terreno.","Aeronautica"],
  ["MARSHAL","Attendere o orbitare in un punto o area designata secondo le procedure.","Aeronautica"],
  ["MUSIC","Indicazione convenzionale relativa all’attivazione di contromisure elettroniche.","Aeronautica"],
  ["NAKED","Nessuna indicazione significativa ricevuta dal ricevitore di allarme radar, secondo contesto.","Aeronautica"],
  ["NEGATIVE CONTACT","Nessun contatto rilevato o mantenuto dai sensori specificati.","Aeronautica"],
  ["OFFSET","Spostarsi lateralmente rispetto a un riferimento o a una rotta.","Aeronautica"],
  ["OPENING","La distanza tra gli elementi sta aumentando.","Aeronautica"],
  ["PACKAGE","Insieme coordinato di gruppi o elementi operativi.","Aeronautica"],
  ["PADLOCKED","Il pilota mantiene l’attenzione visiva su un contatto e rischia di perderlo se distoglie lo sguardo.","Aeronautica"],
  ["PLAYMATE","Velivolo o elemento cooperante associato alla missione.","Aeronautica"],
  ["PLAYTIME","Tempo stimato di permanenza disponibile in una determinata area.","Aeronautica"],
  ["POPEYE","Indicazione che si vola in nubi o in condizioni di visibilità ridotta.","Aeronautica"],
  ["POSIT","Richiesta di comunicare la propria posizione.","Comunicazioni"],
  ["PRESS","Indicazione di proseguire l’azione assegnata; significato dipende dal contesto.","Aeronautica"],
  ["RAYGUN","Chiamata relativa a un possibile aggancio di un contatto non identificato; richiede procedure di identificazione.","Aeronautica"],
  ["RESUME","Riprendere la rotta, formazione o attività precedentemente assegnata.","Aeronautica"],
  ["RUMBA","Segnalazione di disturbi radar o interferenze non ancora caratterizzate.","Aeronautica"],
  ["SADDLED","Indicazione che un velivolo è rientrato nella posizione di formazione assegnata.","Aeronautica"],
  ["SICK","Sistema indicato parzialmente operativo o degradato.","Stato operativo"],
  ["STATUS","Richiesta di aggiornamento sullo stato di un elemento o situazione.","Stato operativo"],
  ["STRANGER","Contatto non identificato o non associato alla formazione o attività.","Aeronautica"],
  ["STRIPPED","Indicazione che un velivolo non è nella formazione prevista.","Aeronautica"],
  ["SUNRISE","Termine contestuale per indicare disponibilità di funzioni AWACS; verificare lo standard.","Aeronautica"],
  ["SWITCH","Indicazione di passaggio a un diverso riferimento o contatto, secondo contesto.","Aeronautica"],
  ["THREAT","Segnalazione di una minaccia nella direzione o area indicata.","Aeronautica"],
  ["TIGER","Indicazione di carburante sufficiente per proseguire secondo il piano; soglia da briefing.","Aeronautica"],
  ["TRASHED","Segnalazione che un missile o altro elemento non ha raggiunto il risultato previsto.","Aeronautica"],
  ["TUMBLEWEED","Richiesta di aggiornamento quando la consapevolezza della situazione è limitata.","Aeronautica"],
  ["VECTOR","Richiesta o comunicazione di una direzione verso un riferimento.","Aeronautica"],
  ["WEEDS","Indicazione di volo a bassa quota; uso contestuale.","Aeronautica"],
  ["WELL","Sistema indicato pienamente operativo.","Stato operativo"],
  ["WHAT LUCK","Richiesta di esito o risultato di un’attività assegnata.","Stato operativo"],
  ["WHAT STATE","Richiesta di aggiornamento sullo stato di risorse o dotazioni; contesto necessario.","Stato operativo"],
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
