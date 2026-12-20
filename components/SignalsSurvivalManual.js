import { useMemo, useState } from "react";

const sections = [
  { id: "kit", title: "Zaino e dotazioni", icon: "🎒", entries: [
    ["Acqua", "Porta acqua sufficiente e, se possibile, un sistema affidabile per potabilizzarla. Non bere da corsi d’acqua senza trattamento."],
    ["Coperta termica", "Leggera e compatta: protegge da vento e dispersione di calore. Usala per mantenere la persona asciutta e isolata dal terreno."],
    ["Accendifuoco", "Fiammiferi impermeabili o accendino, conservati in un contenitore stagno; porta anche un metodo di riserva."],
    ["Primo soccorso", "Guanti monouso, garze sterili, bende, cerotti, soluzione per irrigazione, forbici e coperta termica. Farmaci personali e istruzioni del medico."],
    ["Orientamento e luce", "Mappa cartacea della zona, bussola, torcia frontale, batterie di ricambio e fischietto."],
    ["Riparo e utensili", "Telo leggero, cordino robusto, multiuso legale, nastro telato e sacchi impermeabili."],
    ["Abbigliamento", "Strati adatti al meteo, calze di ricambio, cappello e calzature già collaudate."],
    ["Comunicazioni", "Telefono carico, power bank, cavo, contatti di emergenza e piano per comunicare con il gruppo."]
  ]},
  { id: "fire", title: "Fuoco in sicurezza", icon: "🔥", entries: [
    ["Prima di accendere", "Verifica divieti, ordinanze, rischio incendi e regole dell’area. Non accendere in condizioni di vento forte, siccità o vicino a vegetazione secca."],
    ["Scegli il luogo", "Solo in un focolare autorizzato, stabile e lontano da tende, rami, radici e materiali infiammabili. Tieni acqua o terra a portata."],
    ["Preparazione", "Usa solo materiale secco già a terra e una quantità minima. Non raccogliere legna viva e non danneggiare l’ambiente."],
    ["Accensione", "Inizia con una piccola quantità di esca asciutta, poi rametti sottili e legna più grande gradualmente. Non usare benzina, alcol o altri acceleranti."],
    ["Spegnimento", "Spegni completamente con acqua, mescola le braci e ripeti finché tutto è freddo al tatto. Non lasciare mai il fuoco incustodito."],
    ["Se il fuoco sfugge", "Allontanati, avvisa le persone e chiama il 112 o i Vigili del Fuoco al 115. Non tentare di affrontare un incendio che si sta propagando."]
  ]},
  { id: "knots", title: "Corde e nodi", icon: "🪢", entries: [
    ["Nodo semplice", "Un giro dell’estremità attorno a sé stessa e passaggio nel cappio. Serve soprattutto come nodo di arresto o per fare una piccola asola provvisoria; può stringersi e non è adatto a sostenere persone."],
    ["Nodo barcaiolo", "Due mezzi colli attorno a un palo o anello. Utile per fissare una cima a un supporto, ma può scorrere se il carico cambia: controlla sempre tenuta e supporto."],
    ["Gassa d’amante", "Forma un’asola fissa: crea un piccolo cappio, passa il corrente dal basso, gira attorno al dormiente e rientra nel cappio. Verifica il nodo e lascia una coda adeguata."],
    ["Nodo piano", "Due mezzi nodi opposti per unire corde di diametro e materiale simili in applicazioni leggere. Non usarlo per arrampicata, sollevamento o sicurezza personale."],
    ["Regola fondamentale", "Una corda annodata perde parte della sua resistenza. Non usare nodi improvvisati per trattenere persone, calarsi, attraversare corsi d’acqua o sollevare carichi. Per attività verticali servono formazione e attrezzatura certificata."]
  ]},
  { id: "firstaid", title: "Primo soccorso", icon: "🩹", entries: [
    ["Sicurezza della scena", "Prima di avvicinarti controlla traffico, fuoco, elettricità, sostanze e altri pericoli. Non diventare una seconda vittima."],
    ["Chiama i soccorsi", "In Italia chiama il 112. Comunica luogo preciso, cosa è successo, numero di persone coinvolte e condizioni osservate. Segui le istruzioni dell’operatore."],
    ["Persona incosciente", "Verifica se risponde e se respira normalmente. Se non respira normalmente, chiama o fai chiamare il 112, chiedi un DAE e inizia la rianimazione seguendo l’operatore e la tua formazione."],
    ["Emorragia importante", "Indossa guanti se disponibili e applica pressione diretta e continua con garza o tessuto pulito. Non rimuovere oggetti conficcati; segui le indicazioni del 112."],
    ["Ustioni", "Raffredda la zona con acqua corrente fresca per 20 minuti se possibile. Non applicare ghiaccio, creme o rimedi casalinghi; copri senza stringere e chiedi assistenza."],
    ["Ipotermia", "Sposta la persona al riparo, togli gli indumenti bagnati se possibile e isolala dal terreno. Riscalda gradualmente il tronco; evita sfregamenti e calore diretto intenso. Chiama il 112 se è confusa, molto sonnolenta o peggiora."],
    ["Fratture e traumi", "Non raddrizzare né forzare l’arto. Mantieni la persona ferma e confortevole, controlla eventuali emorragie e attendi i soccorsi."],
    ["Importante", "Questa guida è un promemoria introduttivo, non sostituisce un corso certificato né le istruzioni della centrale operativa."]
  ]},
  { id: "shelter", title: "Riparo e meteo", icon: "⛺", entries: [
    ["Scelta del riparo", "Evita letti di torrenti, fondovalle soggetti a piene, creste esposte, alberi instabili e pareti rocciose con rischio di caduta massi."],
    ["Telo", "Tendilo in modo stabile e orientalo per ridurre vento e pioggia. Non dormire sotto rami morti o in aree di deflusso dell’acqua."],
    ["Freddo e umidità", "Mantieni asciutti gli strati isolanti, proteggi testa e mani e crea una barriera tra corpo e terreno."],
    ["Caldo", "Cerca ombra, riduci lo sforzo nelle ore più calde e bevi regolarmente. Confusione, svenimento o peggioramento richiedono chiamata al 112."]
  ]},
  { id: "water", title: "Acqua e alimenti", icon: "💧", entries: [
    ["Acqua sicura", "Preferisci acqua confezionata o fonti dichiarate potabili. Acqua limpida non significa acqua sicura."],
    ["Trattamento", "Usa bollitura o sistemi certificati seguendo esattamente tempi e istruzioni del produttore. Alcuni contaminanti chimici non vengono eliminati dalla bollitura."],
    ["Cibo", "Porta alimenti stabili, confezionati e adatti alle tue esigenze. Non consumare piante, funghi o bacche selvatiche se non identificati con certezza da esperti."],
    ["Igiene", "Lava o igienizza le mani prima di mangiare e conserva i rifiuti in sacchetti, riportandoli a valle."]
  ]}
];

export default function SignalsSurvivalManual() {
  const [active, setActive] = useState("kit");
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => sections.map(section => ({ ...section, entries: section.entries.filter(([title, body]) => (title + " " + body).toLowerCase().includes(query.toLowerCase())) })).filter(section => section.entries.length), [query]);
  return <div className="space-y-4">
    <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4">
      <div className="text-4xl">🧭 🎒 🩹</div>
      <p className="mt-2 text-sm leading-relaxed text-emerald-50/80">Guida pratica di preparazione e sicurezza in ambiente esterno. Consulta le schede prima di partire: in emergenza chiama il 112 e segui le istruzioni dei soccorritori.</p>
      <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Cerca nel manuale…" className="mt-3 w-full rounded-xl border border-amber-300/30 bg-[#263b2a] p-3 text-sm text-white placeholder:text-emerald-100/50" />
    </div>
    {!query && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{sections.map(section => <button key={section.id} type="button" onClick={() => setActive(section.id)} className={"rounded-xl border p-3 text-left text-xs font-bold " + (active === section.id ? "border-amber-200 bg-[#d4b34f] text-slate-950" : "border-amber-300/30 bg-[#101810] text-amber-100")}><span className="mr-2 text-xl">{section.icon}</span>{section.title}</button>)}</div>}
    <div className="space-y-3">{filtered.filter(section => query || section.id === active).map(section => <section key={section.id} className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4"><h4 className="text-base font-black text-amber-200">{section.icon} {section.title}</h4><div className="mt-3 space-y-3">{section.entries.map(([title, body]) => <article key={title} className="border-t border-white/10 pt-3"><h5 className="text-sm font-bold text-emerald-100">{title}</h5><p className="mt-1 text-xs leading-relaxed text-emerald-50/75">{body}</p></article>)}</div></section>)}</div>
    <div className="rounded-xl border border-red-400/40 bg-red-950/30 p-3 text-xs leading-relaxed text-red-100"><b>Emergenze in Italia: 112.</b> Per incendi chiama anche il 115. Questa guida non è un servizio di emergenza, non sostituisce la formazione pratica e non garantisce la sicurezza di tecniche o attrezzature.</div>
  </div>;
}
