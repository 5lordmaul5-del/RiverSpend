import { useEffect, useMemo, useState } from "react";

/* Pacchetto Sopravvivenza AREA51 — SpaceSignals by RiverSpend.
   Disegni SVG originali creati in codice: nessuna foto o immagine altrui.
   Tecniche civili e difensive di preparazione: niente armi, esplosivi o
   istruzioni pericolose. In emergenza chiama il 112. */

const TITLES = {
  it: { pack: "🎒 Pacchetto Sopravvivenza AREA51", sub: "Zaino, acqua, orientamento, riparo, fuoco, primo soccorso e segnali. Tocca una scheda, segui i passi e spunta la checklist: resta salvata su questo telefono.", search: "Cerca una procedura…", checklist: "✅ Checklist zaino", download: "⬇️ Scarica scheda", print: "🖨️ Stampa", reset: "Azzera spunte", ready: "pronti", emergency: "Emergenza: chiama il 112. Questa guida aiuta a prepararsi, non sostituisce soccorritori, formazione pratica o attrezzatura certificata." },
  en: { pack: "🎒 AREA51 Survival Pack", sub: "Backpack, water, orientation, shelter, fire, first aid and signals. Open a card and follow the steps. The checklist stays saved on this phone. Procedures are in simple Italian in this phase.", search: "Search a procedure…", checklist: "✅ Backpack checklist", download: "⬇️ Download card", print: "🖨️ Print", reset: "Clear ticks", ready: "ready", emergency: "Emergency: call 112 in Europe. This guide does not replace rescuers or practical training." },
  es: { pack: "🎒 Pack de Supervivencia AREA51", sub: "Mochila, agua, orientación, refugio, fuego, primeros auxilios y señales. Procedimientos en italiano sencillo en esta fase.", search: "Buscar un procedimiento…", checklist: "✅ Lista de mochila", download: "⬇️ Descargar ficha", print: "🖨️ Imprimir", reset: "Borrar marcas", ready: "listos", emergency: "Emergencia: llama al 112 en Europa." },
  fr: { pack: "🎒 Pack de Survie AREA51", sub: "Sac, eau, orientation, abri, feu, premiers secours et signaux. Procédures en italien simple dans cette phase.", search: "Chercher une procédure…", checklist: "✅ Liste du sac", download: "⬇️ Télécharger la fiche", print: "🖨️ Imprimer", reset: "Effacer les coches", ready: "prêts", emergency: "Urgence : appelez le 112 en Europe." },
  de: { pack: "🎒 AREA51 Überlebenspaket", sub: "Rucksack, Wasser, Orientierung, Schutz, Feuer, Erste Hilfe und Signale. Verfahren in dieser Phase in einfachem Italienisch.", search: "Verfahren suchen…", checklist: "✅ Rucksack-Checkliste", download: "⬇️ Karte herunterladen", print: "🖨️ Drucken", reset: "Haken löschen", ready: "bereit", emergency: "Notfall: In Europa 112 anrufen." },
  pt: { pack: "🎒 Pack de Sobrevivência AREA51", sub: "Mochila, água, orientação, abrigo, fogo, primeiros socorros e sinais. Procedimentos em italiano simples nesta fase.", search: "Procurar um procedimento…", checklist: "✅ Lista da mochila", download: "⬇️ Descarregar ficha", print: "🖨️ Imprimir", reset: "Limpar marcas", ready: "prontos", emergency: "Emergência: ligue 112 na Europa." }
};

const SECTION_TITLES = {
  kit: { it: "Zaino e borsa", en: "Backpack and bag", es: "Mochila y bolsa", fr: "Sac et trousse", de: "Rucksack und Tasche", pt: "Mochila e bolsa" },
  water: { it: "Acqua potabile", en: "Drinking water", es: "Agua potable", fr: "Eau potable", de: "Trinkwasser", pt: "Água potável" },
  orientation: { it: "Orientamento", en: "Orientation", es: "Orientación", fr: "Orientation", de: "Orientierung", pt: "Orientação" },
  shelter: { it: "Riparo con legna", en: "Wood shelter", es: "Refugio con madera", fr: "Abri en bois", de: "Holzunterstand", pt: "Abrigo com madeira" },
  fire: { it: "Fuoco sicuro", en: "Safe fire", es: "Fuego seguro", fr: "Feu en sécurité", de: "Sicheres Feuer", pt: "Fogo seguro" },
  firstaid: { it: "Primo soccorso", en: "First aid", es: "Primeros auxilios", fr: "Premiers secours", de: "Erste Hilfe", pt: "Primeiros socorros" },
  signals: { it: "Segnali di soccorso", en: "Rescue signals", es: "Señales de socorro", fr: "Signaux de secours", de: "Notsignale", pt: "Sinais de socorro" },
  food: { it: "Cibo, freddo e caldo", en: "Food, cold and heat", es: "Comida, frío y calor", fr: "Nourriture, froid et chaleur", de: "Essen, Kälte und Hitze", pt: "Comida, frio e calor" },
  knots: { it: "Corde e nodi", en: "Ropes and knots", es: "Cuerdas y nudos", fr: "Cordes et nœuds", de: "Seile und Knoten", pt: "Cordas e nós" }
};

const CHECKLIST = [
  "Zaino/borsa impermeabile 20–30 litri", "Acqua potabile (almeno 1–2 litri a persona)",
  "Filtro acqua certificato o pastiglie potabilizzanti", "Borraccia metallica o pentolino",
  "Coltello multiuso legale con fodero", "Forchetta, cucchiaio e coltello da tavola / spork",
  "Accendino + fiammiferi impermeabili", "Acciarino (ferrocerio) di riserva",
  "Torcia frontale + batterie", "Coperta termica", "Telo impermeabile leggero",
  "Cordino robusto 10–15 metri", "Kit primo soccorso completo", "Farmaci personali",
  "Bussola vera + mappa cartacea", "Fischietto", "Power bank + cavo",
  "Calze e maglia di ricambio asciutte", "Cappello, guanti e strato antipioggia",
  "Cibo confezionato energetico", "Sacchi impermeabili per documenti e telefono",
  "Nastro telato", "Guanti da lavoro", "Documento e contatti emergenza su carta"
];

const sections = [
  { id: "kit", icon: "🎒", entries: [
    { title: "Cosa avere nella borsa / zaino", art: "backpack", steps: [
      "Scegli uno zaino comodo 20–30 litri, con copertura antipioggia o sacco interno impermeabile.",
      "Metti in basso le cose pesanti vicino alla schiena; acqua e kit soccorso devono restare raggiungibili in 10 secondi.",
      "Dividi in sacchetti: acqua/cibo, fuoco, primo soccorso, vestiti asciutti, documenti e telefono.",
      "Prima di partire pesa lo zaino: se non riesci a camminare un'ora comodo, togli il superfluo.",
      "Lascia detto a qualcuno dove vai e quando pensi di tornare."] },
    { title: "Coltello multiuso e forchette: uso sicuro", art: "tools", steps: [
      "Porta solo un multiuso legale per il luogo in cui sei, chiuso e nel fodero; controlla le regole locali prima di partire.",
      "Taglia sempre lontano dal corpo e dalle dita, su una superficie stabile; non usare il coltello come leva o cacciavite.",
      "Chiudilo subito dopo l'uso e non passarlo mai aperto a un'altra persona.",
      "Forchetta, cucchiaio e spork in metallo o plastica dura: lavali prima e dopo mangiare, conservali in una custodia pulita.",
      "Se ti tagli: pressione con garza pulita e, se il sangue non si ferma, chiama il 112."] },
    { title: "Strati di vestiti e protezione", art: "clothes", steps: [
      "Base traspirante, strato caldo e guscio antipioggia/antivento: aggiungi o togli uno strato prima di sudare o gelare.",
      "Calze asciutte di ricambio in sacchetto stagno: piedi bagnati = vesciche e freddo.",
      "Cappello in estate e in inverno; guanti leggeri sempre nello zaino.",
      "Scarpe già usate e adatte al terreno, mai nuove il giorno di una lunga camminata."] }
  ]},
  { id: "water", icon: "💧", entries: [
    { title: "Rendere l'acqua sporca potabile", art: "filter", warn: "Acqua limpida non significa sicura. Filtrare da solo NON basta: serve anche bollitura o disinfezione certificata. Bollire non elimina sostanze chimiche, carburanti o pesticidi: se l'acqua sa di chimico o è vicino a scarichi, non berla e cerca un'altra fonte.", steps: [
      "Lascia depositare l'acqua torbida in un contenitore e versa piano la parte più limpida, senza agitare il fondo.",
      "Prefiltra con un panno pulito per togliere sabbia e foglie: questo migliora il gusto ma NON rende l'acqua sicura.",
      "Passala in un filtro certificato seguendo esattamente le istruzioni del produttore, oppure usa pastiglie potabilizzanti rispettando dose e tempo di attesa.",
      "Se puoi accendere un fuoco consentito: porta l'acqua a bollitura piena e continua a bollire per 1 minuto (più a lungo in alta montagna, secondo le indicazioni sanitarie locali).",
      "Lasciala raffreddare coperta, versala in una borraccia pulita senza toccare l'interno del tappo e bevila entro la giornata.",
      "Non bere mai acqua di mare, acqua stagnante con alghe o acqua vicino a carcasse, scarichi e campi trattati."] },
    { title: "Quanta acqua e come conservarla", art: "bottle", steps: [
      "Parti con acqua potabile già pronta: almeno 1–2 litri a persona per mezza giornata, di più con caldo e salita.",
      "Bevi a piccoli sorsi regolari, senza aspettare una sete forte; urina molto scura e mal di testa sono segnali di disidratazione.",
      "Tieni la borraccia all'ombra e non condividere il bocchino con chi è malato.",
      "Segna sulla mappa fontane e rifugi prima di partire e non contare su sorgenti non verificate."] }
  ]},
  { id: "orientation", icon: "🧭", entries: [
    { title: "Nord con spillo/ago e foglia in acqua", art: "needle", warn: "È un ripiego di emergenza, meno preciso di una bussola vera. Lontano da auto, recinzioni e oggetti metallici, altrimenti l'ago viene disturbato.", steps: [
      "Prendi un ago o spillo d'acciaio e magnetizzalo: strofinalo sempre nella stessa direzione (20–30 volte) su una calamita, sul retro di una bussola o, in mancanza, su seta/lana asciutta.",
      "Segna con un puntino o ricorda quale punta hai strofinato: sarà il tuo riferimento, ma senza bussola non sai con certezza se indica Nord o Sud.",
      "Appoggia l'ago su una foglia o un pezzetto di sughero/corteccia e fallo galleggiare in una ciotola d'acqua ferma, al riparo dal vento.",
      "Aspetta che si fermi: l'ago si allinea con il campo magnetico terrestre, lungo la linea Nord–Sud.",
      "Capisci quale lato è il Nord con il sole: al mattino il Sole è a Est, a mezzogiorno circa a Sud (emisfero nord), la sera a Ovest. Il lato dell'ago verso il lato opposto al Sole di mezzogiorno è il Nord.",
      "Conferma con un secondo indizio (stelle, mappa, sentiero) prima di camminare: un solo metodo improvvisato può ingannare."] },
    { title: "Orientarsi con sole e stelle", art: "stars", steps: [
      "Mattino: Sole a Est circa. Mezzogiorno: Sole circa a Sud nell'emisfero nord. Sera: Sole a Ovest circa.",
      "Ombra di un bastone verticale: segna la punta dell'ombra, aspetta 15 minuti e segna di nuovo; la linea dal primo al secondo segno va circa da Ovest a Est.",
      "Di notte cerca la Stella Polare con l'Orsa Maggiore: prolunga la linea delle due stelle finali del carro di circa cinque volte e trovi il Nord.",
      "Con nuvole fitte sole e stelle non bastano: fermati, usa bussola/GPS o torna sui tuoi passi se è sicuro."] },
    { title: "Muschio, alberi e altri indizi", art: "moss", warn: "Il muschio NON è una bussola: cresce dove c'è umidità e ombra, che spesso è il lato nord ma dipende da valle, vento e pioggia. Usalo solo come indizio debole insieme ad altri segni.", steps: [
      "Osserva più alberi e rocce, non uno solo: muschio e corteccia umida tendono sul lato più in ombra.",
      "Confronta con sole, pendenza del terreno, direzione dei corsi d'acqua e sentieri sulla mappa.",
      "Se gli indizi non concordano, credi a bussola, GPS e mappa, non al muschio.",
      "Segna il punto di partenza e lascia tracce visibili del percorso senza danneggiare l'ambiente, per poter tornare indietro."] }
  ]},
  { id: "shelter", icon: "⛺", entries: [
    { title: "Riparo con legna, telo e foglie (passo passo)", art: "shelter", warn: "Costruisci solo dove è consentito e con legna già caduta: non tagliare alberi vivi e smonta il riparo prima di andare via. Evita letti di torrenti, creste, alberi morti e zone di caduta massi.", steps: [
      "Scegli un posto asciutto e riparato dal vento, leggermente sopraelevato, lontano da acqua che può salire e da rami morti sopra la testa.",
      "Appoggia un lungo ramo robusto caduto tra due alberi o su due forcelle: sarà la trave del tetto, alta circa alla vita.",
      "Appoggia rami più sottili in diagonale contro la trave, uno vicino all'altro, dal lato opposto al vento: forma una parete inclinata.",
      "Copri la parete con il telo impermeabile, oppure con strati di foglie e rametti dal basso verso l'alto come tegole, così la pioggia scorre fuori.",
      "Metti a terra uno strato spesso di foglie secche, erba o rametti: isola dal freddo del suolo più della coperta sopra di te.",
      "Chiudi il lato del vento con zaino e rami, lascia una piccola apertura per aria e per uscire, e tieni torcia e fischietto a portata di mano.",
      "Prima di dormire controlla che nulla possa caderti addosso e che il riparo non raccolga acqua piovana."] },
    { title: "Riparo rapido con solo telo", art: "tarp", steps: [
      "Lega una corda tra due alberi all'altezza della vita e stendi il telo sopra a cavallo, come una tenda a due falde.",
      "Fissa gli angoli a terra con picchetti o sassi, tesa ma senza strappare gli occhielli.",
      "Orientala con il lato chiuso verso il vento e l'apertura sottovento.",
      "Isola il suolo con foglie secche o materassino e tieni vestiti e zaino asciutti sotto il telo."] }
  ]},
  { id: "fire", icon: "🔥", entries: [
    { title: "Accendere il fuoco in sicurezza", art: "fire", warn: "Prima controlla divieti, ordinanze e rischio incendi: in molte zone e in estate il fuoco è vietato. Con vento forte, siccità o vegetazione secca NON accendere. In emergenza incendio chiama 112/115.", steps: [
      "Usa solo un focolare autorizzato o un punto già predisposto, lontano da tende, rami bassi, radici e erba secca; tieni acqua o terra a portata di mano.",
      "Prepara tutto prima: esca asciutta (corteccia secca, paglia, cotone), rametti sottili come matite, poi legna secca più grossa già caduta a terra.",
      "Disponi i rametti a piccola piramide o capanna sopra l'esca, lasciando passare aria dal lato del vento.",
      "Accendi l'esca con accendino, fiammiferi impermeabili o acciarino: raschia l'acciarino con il dorso del multiuso o l'apposito raschietto, scintille sull'esca, mani lontane dalla fiamma.",
      "Soffia piano e aggiungi rametti poco alla volta; solo quando brucia bene metti legna più grossa. Mai benzina, alcol o acceleranti.",
      "Non lasciare mai il fuoco incustodito e tieni bambini e animali a distanza."] },
    { title: "Spegnimento completo", art: "ember", steps: [
      "Versa acqua lentamente su tutte le braci, mescola con un bastone e ripeti finché non sale più vapore né fumo.",
      "Tocca con cautela il centro: deve essere freddo al tatto, non solo spento in superficie.",
      "Se non hai acqua, copri con terra e mescola, poi ricontrolla dopo alcuni minuti.",
      "Riporta il posto pulito: niente braci, vetri o rifiuti lasciati in giro."] }
  ]},
  { id: "firstaid", icon: "🩹", entries: [
    { title: "Primo soccorso essenziale", art: "firstaid", warn: "Promemoria introduttivo: non sostituisce un corso certificato né le istruzioni del 112.", steps: [
      "Controlla che la scena sia sicura prima di avvicinarti: traffico, fuoco, elettricità, caduta massi.",
      "Chiama il 112: luogo preciso, cosa è successo, quante persone e come stanno. Segui l'operatore.",
      "Persona incosciente che non respira normalmente: fai chiamare il 112, chiedi un DAE e inizia la rianimazione seguendo operatore e formazione.",
      "Sangue importante: guanti se li hai, pressione diretta e continua con garza pulita; non togliere oggetti conficcati.",
      "Ustione: acqua corrente fresca 20 minuti se possibile, niente ghiaccio o creme, copri senza stringere.",
      "Freddo/ipotermia: riparo, via i vestiti bagnati se possibile, isola dal terreno, riscalda il tronco gradualmente e chiama il 112 se è confuso o peggiora."] }
  ]},
  { id: "signals", icon: "🆘", entries: [
    { title: "Farsi trovare dai soccorsi", art: "signal", steps: [
      "Se sei perso e non in pericolo immediato, fermati: camminare a caso allontana dai soccorsi. Chiama il 112 e dai posizione e punti di riferimento.",
      "Fischietto: tre fischi brevi, pausa, ripeti. È il segnale di soccorso più semplice e si sente lontano.",
      "Di notte lampeggia con la torcia in gruppi di tre; di giorno usa uno specchietto o superficie lucida verso aerei e punti alti, senza accecare chi guida.",
      "Rendi visibile il riparo con telo o vestiti di colore acceso in uno spazio aperto vicino a te.",
      "Conserva batteria: telefono in modalità aereo tra una chiamata e l'altra, luminosità bassa."] }
  ]},
  { id: "food", icon: "🍞", entries: [
    { title: "Cibo sicuro, freddo e caldo", art: "food", warn: "Non mangiare piante, funghi o bacche selvatiche se non identificati con certezza da un esperto: alcuni sono velenosi anche in piccola quantità.", steps: [
      "Porta cibo confezionato stabile: barrette, frutta secca, pane, formaggio stagionato, pasti liofilizzati se hai acqua e fornello consentito.",
      "Mangia poco e spesso durante la camminata; in emergenza l'acqua e il riparo vengono prima del cibo.",
      "Caldo: ombra, pause nelle ore calde, bevi regolarmente. Confusione, vomito o svenimento: chiama il 112.",
      "Freddo: resta asciutto, muoviti con regolarità senza sudare troppo, proteggi testa, mani e piedi.",
      "Riporta a valle tutti i rifiuti in un sacchetto, compresi avanzi e fazzoletti."] }
  ]},
  { id: "knots", icon: "🪢", entries: [
    { title: "Nodi utili e loro limiti", art: "knot", warn: "Nessun nodo improvvisato per sostenere persone, calarsi o sollevare carichi: servono formazione e attrezzatura certificata.", steps: [
      "Nodo semplice: giro dell'estremità attorno a sé stessa e passaggio nel cappio; nodo di arresto, può stringersi molto.",
      "Nodo barcaiolo: due mezzi colli attorno a un palo per fissare una cima; controlla che non scorra se il carico cambia.",
      "Gassa d'amante: asola fissa che non si stringe; verifica il nodo e lascia una coda adeguata.",
      "Per telo e riparo bastano nodi semplici ben controllati: prova la tenuta tirando prima di fidarti."] }
  ]}
];

function Art({ kind }) {
  const common = "h-28 w-full rounded-xl border border-amber-300/25 bg-[linear-gradient(160deg,#263b2a,#101810)]";
  const drawings = {
    backpack: <g><rect x="62" y="28" width="76" height="88" rx="22" fill="#8a7540" stroke="#f4d36d" strokeWidth="4"/><rect x="82" y="62" width="36" height="34" rx="8" fill="#263b2a" stroke="#f4d36d" strokeWidth="3"/><path d="M62 52 Q100 18 138 52" fill="none" stroke="#f4d36d" strokeWidth="6"/><path d="M74 116 L58 132 M126 116 L142 132" stroke="#d4b34f" strokeWidth="6" strokeLinecap="round"/></g>,
    tools: <g><path d="M38 104 L112 30 Q132 44 116 64 L66 114 Z" fill="#cbd5e1" stroke="#f4d36d" strokeWidth="3"/><rect x="28" y="104" width="44" height="16" rx="7" transform="rotate(-38 50 112)" fill="#7c4a21"/><path d="M150 24 v38 M138 24 v24 M162 24 v24 M138 48 q12 14 24 0 M150 62 v62" stroke="#e5e7eb" strokeWidth="6" fill="none" strokeLinecap="round"/></g>,
    clothes: <g><path d="M70 30 L40 52 L58 72 L58 124 L142 124 L142 72 L160 52 L130 30 Q100 48 70 30Z" fill="#315b7a" stroke="#f4d36d" strokeWidth="4"/><path d="M58 92 H142" stroke="#f4d36d" strokeWidth="4" strokeDasharray="8 6"/></g>,
    filter: <g><path d="M58 22 h84 l-16 42 h-52Z" fill="#a16207" stroke="#f4d36d" strokeWidth="4"/><rect x="78" y="64" width="44" height="34" rx="6" fill="#475569" stroke="#e5e7eb" strokeWidth="3"/><path d="M100 98 v18 M88 124 h24" stroke="#38bdf8" strokeWidth="6" strokeLinecap="round"/><path d="M66 34 h68" stroke="#78350f" strokeWidth="7" strokeDasharray="4 8"/></g>,
    bottle: <g><rect x="78" y="38" width="44" height="88" rx="14" fill="#0ea5e9" stroke="#bae6fd" strokeWidth="4"/><rect x="90" y="20" width="20" height="20" rx="4" fill="#f4d36d"/><path d="M78 82 q11 -10 22 0 q11 10 22 0" fill="none" stroke="#e0f2fe" strokeWidth="5"/></g>,
    needle: <g><ellipse cx="100" cy="96" rx="72" ry="34" fill="#164e63" stroke="#67e8f9" strokeWidth="4"/><path d="M52 96 Q100 58 148 96 Q100 118 52 96Z" fill="#4ade80" stroke="#bbf7d0" strokeWidth="3"/><path d="M58 112 L142 62" stroke="#e5e7eb" strokeWidth="5" strokeLinecap="round"/><circle cx="142" cy="62" r="7" fill="none" stroke="#f4d36d" strokeWidth="4"/><text x="146" y="42" fill="#f4d36d" fontSize="22" fontWeight="900">N</text></g>,
    stars: <g><circle cx="52" cy="38" r="5" fill="#fde68a"/><circle cx="92" cy="62" r="4" fill="#fff"/><circle cx="138" cy="34" r="6" fill="#fde68a"/><path d="M52 38 L92 62 L138 34" stroke="#f4d36d" strokeWidth="2" strokeDasharray="5 5"/><path d="M100 86 l7 20 21 0 -17 12 6 20 -17 -12 -17 12 6 -20 -17 -12 21 0Z" fill="#facc15"/><path d="M20 132 Q70 108 100 126 T184 124 V140 H20Z" fill="#263b2a"/></g>,
    moss: <g><rect x="88" y="24" width="24" height="104" rx="10" fill="#7c4a21"/><path d="M100 52 L58 24 M100 76 L146 42" stroke="#7c4a21" strokeWidth="12" strokeLinecap="round"/><circle cx="62" cy="28" r="24" fill="#3f6212"/><circle cx="142" cy="44" r="28" fill="#365314"/><path d="M88 48 q-16 34 0 72" stroke="#84cc16" strokeWidth="10" fill="none" strokeLinecap="round"/><text x="34" y="128" fill="#bef264" fontSize="15" fontWeight="800">muschio = indizio</text></g>,
    shelter: <g><path d="M28 122 L104 34 L178 122" fill="none" stroke="#a16207" strokeWidth="10" strokeLinecap="round"/><path d="M52 122 L104 58 L156 122" fill="#365314" opacity=".85"/><path d="M66 104 L142 104 M78 86 L130 86" stroke="#84cc16" strokeWidth="7" strokeLinecap="round"/><path d="M18 128 H186" stroke="#d4b34f" strokeWidth="5" strokeLinecap="round"/></g>,
    tarp: <g><path d="M24 42 H180" stroke="#d4b34f" strokeWidth="4"/><path d="M38 42 L102 104 L166 42 L150 118 H54Z" fill="#315b7a" stroke="#bae6fd" strokeWidth="4"/><path d="M54 118 L38 132 M150 118 L166 132" stroke="#e5e7eb" strokeWidth="4"/></g>,
    fire: <g><path d="M100 16 C122 48 146 62 140 96 a40 34 0 0 1 -80 0 C54 64 82 48 100 16Z" fill="#f97316" stroke="#fde68a" strokeWidth="4"/><path d="M100 58 C114 78 124 88 118 106 a19 16 0 0 1 -36 0 C78 88 92 78 100 58Z" fill="#facc15"/><path d="M48 128 L152 112 M52 112 L150 130" stroke="#7c4a21" strokeWidth="10" strokeLinecap="round"/></g>,
    ember: <g><ellipse cx="100" cy="112" rx="66" ry="20" fill="#44403c"/><circle cx="74" cy="108" r="9" fill="#f97316"/><circle cx="104" cy="116" r="7" fill="#ef4444"/><circle cx="128" cy="106" r="6" fill="#facc15"/><path d="M66 78 q10 -18 0 -34 M102 82 q12 -20 0 -40 M136 78 q10 -18 0 -34" stroke="#bae6fd" strokeWidth="5" fill="none" strokeLinecap="round"/></g>,
    firstaid: <g><rect x="42" y="42" width="116" height="84" rx="14" fill="#f8fafc" stroke="#ef4444" strokeWidth="5"/><path d="M88 62 h24 v18 h18 v24 h-18 v18 h-24 v-18 h-18 v-24 h18Z" fill="#dc2626"/><path d="M76 42 q24 -22 48 0" fill="none" stroke="#f4d36d" strokeWidth="7"/></g>,
    signal: <g><circle cx="100" cy="72" r="20" fill="#f4d36d"/><path d="M100 24 v-12 M58 42 L48 30 M142 42 l10 -12 M44 78 H28 M172 78 h-16" stroke="#fde68a" strokeWidth="6" strokeLinecap="round"/><path d="M54 132 L100 92 L146 132Z" fill="#dc2626"/><text x="82" y="126" fill="#fff" fontSize="18" fontWeight="900">SOS</text></g>,
    food: <g><path d="M42 82 q0 -34 58 -34 q58 0 58 34 q0 18 -24 22 v24 h-68 v-24 q-24 -4 -24 -22Z" fill="#d97706" stroke="#fde68a" strokeWidth="4"/><path d="M70 62 q10 10 0 20 M100 58 q10 10 0 20 M130 62 q10 10 0 20" stroke="#92400e" strokeWidth="5" fill="none" strokeLinecap="round"/></g>,
    knot: <g><path d="M34 96 C70 30 130 132 166 56" fill="none" stroke="#d4b34f" strokeWidth="10" strokeLinecap="round"/><circle cx="100" cy="82" r="26" fill="none" stroke="#f4d36d" strokeWidth="8"/><path d="M82 64 L122 104" stroke="#a16207" strokeWidth="8" strokeLinecap="round"/></g>
  };
  return <svg viewBox="0 0 200 144" role="img" aria-label="Disegno originale SpaceSignals" className={common}>{drawings[kind] || drawings.backpack}</svg>;
}

export default function SignalsSurvivalManual() {
  const [active, setActive] = useState("kit");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState({});
  const [lang, setLang] = useState("it");

  useEffect(() => {
    try {
      setChecked(JSON.parse(window.localStorage.getItem("signals-survival-checklist-v1") || "{}"));
      const saved = window.localStorage.getItem("riverspend-language") || "it";
      setLang(TITLES[saved] ? saved : "it");
    } catch {}
    const onLang = event => { const code = event.detail?.language || event.detail; if (TITLES[code]) setLang(code); };
    window.addEventListener("riverspend:language-change", onLang);
    return () => window.removeEventListener("riverspend:language-change", onLang);
  }, []);

  const toggle = item => setChecked(prev => {
    const next = { ...prev, [item]: !prev[item] };
    try { window.localStorage.setItem("signals-survival-checklist-v1", JSON.stringify(next)); } catch {}
    return next;
  });
  const reset = () => { setChecked({}); try { window.localStorage.removeItem("signals-survival-checklist-v1"); } catch {} };
  const done = CHECKLIST.filter(item => checked[item]).length;
  const t = TITLES[lang] || TITLES.it;
  const titleOf = section => (SECTION_TITLES[section.id] || {})[lang] || SECTION_TITLES[section.id].it;

  const filtered = useMemo(() => sections
    .map(section => ({ ...section, entries: section.entries.filter(entry => (entry.title + " " + entry.steps.join(" ")).toLowerCase().includes(query.toLowerCase())) }))
    .filter(section => section.entries.length), [query]);

  const download = () => {
    const lines = ["PACCHETTO SOPRAVVIVENZA AREA51 — SpaceSignals by RiverSpend", "Emergenza: 112", "", "CHECKLIST ZAINO",
      ...CHECKLIST.map(item => (checked[item] ? "[x] " : "[ ] ") + item), ""];
    sections.forEach(section => {
      lines.push("== " + SECTION_TITLES[section.id].it + " ==");
      section.entries.forEach(entry => {
        lines.push("", entry.title);
        if (entry.warn) lines.push("ATTENZIONE: " + entry.warn);
        entry.steps.forEach((step, i) => lines.push((i + 1) + ". " + step));
      });
      lines.push("");
    });
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "pacchetto-sopravvivenza-area51.txt"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return <div className="space-y-4">
    <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4">
      <Art kind="backpack" />
      <h4 className="mt-3 text-lg font-black text-amber-200">{t.pack}</h4>
      <p className="mt-1 text-sm leading-relaxed text-emerald-50/80">{t.sub}</p>
      <input value={query} onChange={event => setQuery(event.target.value)} placeholder={t.search} className="mt-3 w-full rounded-xl border border-amber-300/30 bg-[#263b2a] p-3 text-sm text-white placeholder:text-emerald-100/50" />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={download} className="rounded-xl bg-[#d4b34f] px-4 py-2.5 text-sm font-black text-slate-950">{t.download}</button>
        <button type="button" onClick={() => window.print()} className="rounded-xl border border-amber-300/60 px-4 py-2.5 text-sm font-black text-amber-100">{t.print}</button>
        <a href="tel:112" className="rounded-xl bg-red-700 px-4 py-2.5 text-sm font-black text-white">☎️ 112</a>
      </div>
    </div>

    <section className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-base font-black text-amber-200">{t.checklist} · {done}/{CHECKLIST.length} {t.ready}</h4>
        <button type="button" onClick={reset} className="rounded-lg border border-amber-300/50 px-3 py-1.5 text-xs font-bold text-amber-100">{t.reset}</button>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-black/40"><div className="h-full rounded-full bg-[#d4b34f] transition-all" style={{ width: Math.round(done / CHECKLIST.length * 100) + "%" }} /></div>
      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {CHECKLIST.map(item => <label key={item} className={"flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs leading-relaxed " + (checked[item] ? "border-emerald-300/50 bg-emerald-950/40 text-emerald-100" : "border-white/10 bg-black/20 text-emerald-50/85")}>
          <input type="checkbox" checked={!!checked[item]} onChange={() => toggle(item)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#d4b34f]" />
          <span className={checked[item] ? "line-through opacity-70" : ""}>{item}</span>
        </label>)}
      </div>
    </section>

    {!query && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{sections.map(section => <button key={section.id} type="button" onClick={() => setActive(section.id)} className={"rounded-xl border p-3 text-left text-xs font-bold " + (active === section.id ? "border-amber-200 bg-[#d4b34f] text-slate-950" : "border-amber-300/30 bg-[#101810] text-amber-100")}><span className="mr-2 text-xl">{section.icon}</span>{titleOf(section)}</button>)}</div>}

    <div className="space-y-3">{filtered.filter(section => query || section.id === active).map(section => <section key={section.id} className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4">
      <h4 className="text-base font-black text-amber-200">{section.icon} {titleOf(section)}</h4>
      <div className="mt-3 space-y-4">{section.entries.map(entry => <article key={entry.title} className="overflow-hidden rounded-xl border border-white/10 bg-black/20">
        <div className="p-3 pb-0"><Art kind={entry.art} /></div>
        <div className="p-3">
          <h5 className="text-sm font-black text-emerald-100">{entry.title}</h5>
          {entry.warn && <p className="mt-2 rounded-lg border border-red-400/40 bg-red-950/40 p-2.5 text-xs leading-relaxed text-red-100">⚠️ {entry.warn}</p>}
          <ol className="mt-2 space-y-2">{entry.steps.map((step, i) => <li key={i} className="flex gap-2.5 text-xs leading-relaxed text-emerald-50/85"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#d4b34f] text-[11px] font-black text-slate-950">{i + 1}</span><span>{step}</span></li>)}</ol>
        </div>
      </article>)}</div>
    </section>)}</div>

    <div className="rounded-xl border border-red-400/40 bg-red-950/30 p-3 text-xs leading-relaxed text-red-100"><b>{t.emergency}</b><br />Disegni originali SpaceSignals by RiverSpend.</div>
  </div>;
}
