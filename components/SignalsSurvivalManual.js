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
  knots: { it: "Corde e 20 nodi", en: "Ropes and 20 knots", es: "Cuerdas y 20 nudos", fr: "Cordes et 20 nœuds", de: "Seile und 20 Knoten", pt: "Cordas e 20 nós" },
  harness: { it: "Imbrago con corda", en: "Rope harness", es: "Arnés con cuerda", fr: "Harnais en corde", de: "Seilgurt", pt: "Arnês com corda" },
  raft: { it: "Zattera di emergenza", en: "Emergency raft", es: "Balsa de emergencia", fr: "Radeau d'urgence", de: "Notfallfloß", pt: "Jangada de emergência" },
  animals: { it: "Animali selvatici", en: "Wild animals", es: "Animales salvajes", fr: "Animaux sauvages", de: "Wildtiere", pt: "Animais selvagens" },
  defense: { it: "Difesa personale base", en: "Basic personal safety", es: "Seguridad personal básica", fr: "Sécurité personnelle de base", de: "Persönliche Sicherheit", pt: "Segurança pessoal básica" },
  tools2: { it: "Attrezzi di sopravvivenza", en: "Survival tools", es: "Herramientas de supervivencia", fr: "Outils de survie", de: "Überlebenswerkzeuge", pt: "Ferramentas de sobrevivência" },
  charcoal: { it: "Carbone con lattina", en: "Charcoal in a tin", es: "Carbón en lata", fr: "Charbon en boîte", de: "Holzkohle in der Dose", pt: "Carvão em lata" },
  fishing: { it: "Pesca legale: canna, lenza e rete", en: "Legal fishing: rod, line and net", es: "Pesca legal: caña, sedal y red", fr: "Pêche légale : canne, ligne et filet", de: "Legales Angeln: Rute, Schnur und Netz", pt: "Pesca legal: cana, linha e rede" }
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
  "Nastro telato", "Guanti da lavoro", "Documento e contatti emergenza su carta",
  "Corda robusta 20 metri per nodi e riparo", "Giubbotto di salvataggio se vai in acqua",
  "Casco/protezioni certificate se attività in quota", "Fischietto e luce per segnalazione",
  "Lattina metallica pulita con coperchio per carbone (solo aree autorizzate)",
  "Guanti antitaglio e occhiali per lavori con legno/lattina",
  "Bende sterili, garze, cerotti e benda elastica", "Stecca rigida leggera e triangolo di stoffa",
  "Lenza, ami protetti in scatola chiusa e galleggiante (solo pesca legale)",
  "Licenza/permessi pesca e libretto misure/specie protette"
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
,
    { title: "Tagli ed emorragie: compressione e protezione", art: "bandage", warn: "Chiama il 112 per sangue che non si ferma, taglio profondo, oggetto conficcato, pallore, sudore freddo o svenimento. Non togliere un oggetto conficcato e non applicare lacci improvvisati: segui le istruzioni del 112. Niente suture fai-da-te.", steps: [
      "Metti guanti se li hai e fai sedere o sdraiare la persona; chiama il 112 se il sanguinamento è importante.",
      "Premi forte e continuo sulla ferita con garza sterile o panno pulito per almeno 10 minuti senza sollevare per controllare.",
      "Se la garza si inzuppa, aggiungine altra sopra senza togliere la prima e continua a premere.",
      "Se possibile solleva l'arto ferito sopra il livello del cuore, se non sospetti frattura.",
      "Taglio piccolo: lava con acqua pulita, asciuga attorno, copri con garza/cerotto e controlla segni di infezione nei giorni successivi.",
      "Annota ora dell'infortunio, farmaci/allergie note e riferisci tutto ai soccorritori."] },
    { title: "Fratture, distorsioni e immobilizzazione", art: "fracture", warn: "Non raddrizzare ossa deformate e non far camminare su una gamba sospetta frattura. Chiama il 112 per deformità, osso esposto, dolore forte, formicolio, mano/piede pallido o freddo, trauma a testa/collo/schiena.", steps: [
      "Ferma la persona, rassicurala e chiama il 112; muovi la parte ferita il meno possibile.",
      "Sostieni l'arto nella posizione trovata con cuscini, vestiti arrotolati o stecca rigida imbottita, senza stringere.",
      "Blocca articolazioni sopra e sotto la zona dolente con fasce morbide; lascia dita visibili per controllare colore e sensibilità.",
      "Se le dita diventano pallide, blu, fredde o formicolanti, allenta la fascia e richiama il 112.",
      "Per distorsione lieve: riposo, freddo con panno interposto per brevi periodi, compressione leggera e arto sollevato.",
      "Non dare cibo o bevande se potrebbe servire intervento chirurgico o se la persona è confusa."] },
    { title: "Ustioni, shock e perdita di coscienza", art: "firstaid", warn: "Chiama subito il 112 per ustioni estese, volto/mani/genitali, bolle grandi, difficoltà a respirare, svenimento o persona che non risponde. Non mettere ghiaccio, burro, olio o creme su ustioni gravi.", steps: [
      "Allontana la persona dalla fonte di calore solo se è sicuro; raffredda l'ustione con acqua corrente fresca per almeno 10 minuti.",
      "Togli anelli/orologio vicino alla zona prima che gonfi, ma non staccare vestiti attaccati alla pelle.",
      "Copri con garza sterile o panno pulito non peloso, senza stringere.",
      "Segni di shock: pallore, sudore freddo, respiro rapido, confusione. Sdraiamento, gambe sollevate se non ci sono traumi sospetti, coperta per calore e 112.",
      "Se non risponde ma respira: posizione laterale di sicurezza se sai farla e controllo continuo del respiro.",
      "Se non respira normalmente: chiama 112, manda qualcuno a cercare un defibrillatore e inizia compressioni toraciche solo se formato o guidato al telefono dal 112."] }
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
    { title: "Prima regola dei nodi: uso, controllo e limiti", art: "knot", warn: "Elenco ispirato ai nodi di uso comune in nautica e soccorso, da imparare con pratica guidata. Nessun nodo improvvisato per sostenere persone, calarsi, arrampicare o sollevare carichi pericolosi: servono formazione e attrezzatura certificata. Controlla sempre nodo, code e tenuta tirando gradualmente prima dell'uso.", steps: [
      "Usa corda integra, senza tagli, nodi vecchi o parti schiacciate; se è rovinata, non fidarti.",
      "Lascia code sufficienti, stringi il nodo in modo ordinato e fai un nodo di arresto se serve.",
      "Prova con carico leggero e crescente, mai con una persona come prima prova.",
      "Se un nodo scorre, si deforma o non lo riconosci, scioglilo e rifallo: un nodo sbagliato è peggio di nessun nodo."] },
    { title: "1. Nodo semplice (di arresto)", art: "knot", steps: ["Forma un cappio con l'estremità della corda.", "Passa l'estremità dentro il cappio.", "Stringi tirando entrambi i lati.", "Uso: fermare la corda o evitare che sfili. Controllo: può stringersi molto e diventare difficile da sciogliere."] },
    { title: "2. Nodo a otto (Savoia)", art: "knot", steps: ["Forma un cappio.", "Gira l'estremità dietro la corda principale.", "Ripassala nel cappio dall'alto, disegnando un 8.", "Stringi in ordine. Uso: nodo di arresto più voluminoso e riconoscibile del semplice."] },
    { title: "3. Otto ripassato (asola di sicurezza)", art: "knot", warn: "Solo per usi leggeri e didattici in questa guida: per persone e arrampicata serve formazione certificata.", steps: ["Fai un otto lasco sulla corda.", "Passa l'estremità attorno al punto di attacco.", "Ripassa l'estremità seguendo esattamente il percorso dell'otto al contrario.", "Stringi e controlla che i due tratti siano paralleli. Uso: asola fissa robusta."] },
    { title: "4. Nodo barcaiolo (parlato)", art: "knot", steps: ["Passa la corda attorno al palo o anello.", "Incrocia l'estremità sopra la corda principale e ripassala sotto il palo.", "Ripeti un secondo giro uguale, creando due mezzi colli.", "Stringi. Uso: fissare una cima a un palo. Controllo: se il tiro cambia direzione può scorrere."] },
    { title: "5. Mezzo collo", art: "knot", steps: ["Gira l'estremità attorno alla corda principale.", "Passala nel cappio formato.", "Stringi. Uso: blocco temporaneo o parte di altri nodi. Da solo non è un fissaggio sicuro."] },
    { title: "6. Gassa d'amante (asola a una via)", art: "knot", steps: ["Forma un piccolo cappio sulla corda principale.", "Passa l'estremità dal basso nel cappio, gira dietro la corda principale e rientra nel cappio dall'alto.", "Tieni l'asola e stringi tirando la corda principale.", "Uso: asola fissa che non si stringe. Controllo: lascia coda sufficiente e verifica forma e tenuta."] },
    { title: "7. Gassa a due asole (doppia gassa)", art: "knot", warn: "Non usarla per sollevare o sostenere persone senza soccorritori e attrezzatura certificata.", steps: ["Prepara una doppia asola con corda raddoppiata seguendo il principio della gassa.", "Forma due anelli separati e regolali prima di stringere.", "Stringi in modo simmetrico e controlla che nessun anello scorra.", "Uso didattico/soccorso: due asole nella stessa corda. In emergenza vera chiama il 112."] },
    { title: "8. Nodo piano (di terzaruolo)", art: "knot", steps: ["Incrocia le due estremità e gira una volta.", "Incrociale di nuovo nel verso opposto.", "Stringi: le code devono uscire dallo stesso lato di ciascun cappio.", "Uso: unire due corde simili per legature leggere. Non è sicuro per carichi importanti o corde molto diverse."] },
    { title: "9. Nodo bandiera (scotta)", art: "knot", steps: ["Forma una U con la corda più grossa.", "Passa l'altra estremità nella U, attorno ai due tratti e sotto se stessa.", "Stringi. Uso: unire corde di diametro diverso per legature leggere.", "Per maggiore tenuta si usa la versione doppia, sempre con controllo."] },
    { title: "10. Nodo pescatore doppio", art: "knot", steps: ["Metti le due estremità parallele e opposte.", "Con la prima fai due giri attorno alla seconda e passa nel cappio.", "Ripeti con la seconda attorno alla prima.", "Tira le corde principali finché i nodi si incontrano. Uso: unire cordini."] },
    { title: "11. Nodo inglese (doppio pescatore scorrevole)", art: "knot", steps: ["Forma un anello con le estremità sovrapposte.", "Annoda ciascuna estremità attorno all'altro tratto con nodo semplice.", "Stringi e fai scorrere i nodi uno verso l'altro per regolare.", "Uso: cordino regolabile leggero, per esempio braccialetti o legature non critiche."] },
    { title: "12. Nodo ancorotto (ancora)", art: "knot", steps: ["Passa due giri attorno all'anello o palo.", "Passa l'estremità dentro i giri e poi attorno alla corda principale.", "Stringi in ordine.", "Uso: fissare una corda a un anello con maggiore attrito. Controlla che non si allenti a vuoto."] },
    { title: "13. Nodo parlato doppio (barcaiolo rinforzato)", art: "knot", steps: ["Fai il nodo barcaiolo con due mezzi colli.", "Aggiungi un mezzo collo supplementare attorno alla corda principale.", "Stringi tutti i giri senza accavallarli.", "Uso: fissaggio a palo più stabile per legature e riparo."] },
    { title: "14. Bocca di lupo", art: "knot", steps: ["Forma un'asola e appoggiala contro palo o anello.", "Passa l'asola dietro e poi sopra il palo, facendo entrare il palo nei due cappi.", "Stringi tirando la corda principale.", "Uso: fissaggio rapido a palo/anello per carichi leggeri e simmetrici."] },
    { title: "15. Prusik (autobloccante didattico)", art: "knot", warn: "Nodo tecnico: non usarlo per salire, calarsi o sostenere persone senza formazione certificata.", steps: ["Usa un cordino più sottile ad anello attorno alla corda principale.", "Avvolgilo più volte in modo ordinato attorno alla corda.", "Passa l'anello dentro se stesso e stringi i giri.", "Uso didattico: attrito che blocca sotto carico e scorre se scarico. In questa guida è solo conoscenza, non autorizzazione all'uso su persona."] },
    { title: "16. Nodo farfalla alpina (asola centrale)", art: "knot", steps: ["Forma un cappio e ruotalo due volte.", "Prendi il tratto superiore e passalo sopra e dentro l'apertura inferiore.", "Stringi tirando asola e due tratti principali.", "Uso: asola nel mezzo di una corda per legature e traino leggero controllato."] },
    { title: "17. Nodo da traino (rimorchio leggero)", art: "knot", warn: "Mai trainare persone. Per veicoli usa solo punti e attrezzatura omologati e segui il codice della strada.", steps: ["Fissa la corda al punto di traino previsto con gassa o ancorotto controllato.", "Proteggi la corda dagli spigoli con panno o guaina.", "Tendi gradualmente, senza strappi, e mantieni tutti lontani dalla linea della corda.", "Uso: spostare oggetti leggeri in sicurezza. Se la corda si sfilaccia o il carico è incerto, fermati."] },
    { title: "18. Nodo di salvataggio (asola di soccorso didattica)", art: "knot", warn: "In emergenza chiama il 112. Non sollevare persone con corde improvvisate: attendi soccorritori e attrezzatura certificata.", steps: ["Prepara una grande asola fissa con gassa controllata o doppia asola.", "Verifica che l'asola non si stringa e che la corda sia integra.", "Usala solo come aiuto temporaneo sotto direzione dei soccorsi, per esempio per far arrivare un oggetto o una linea guida.", "Controlla continuamente la persona e non lasciarla mai da sola."] },
    { title: "19. Nodo margherita (accorciare una corda)", art: "knot", steps: ["Forma due cappi lungo la corda.", "Passa ciascun cappio attorno alla corda principale creando una catena ordinata.", "Stringi tirando i tratti principali.", "Uso: accorciare temporaneamente una corda senza tagliarla. Non usarlo per carichi critici."] },
    { title: "20. Nodo di arresto a otto su cordino", art: "knot", steps: ["Ripeti il nodo a otto vicino all'estremità del cordino.", "Lascia una coda visibile e stringi in ordine.", "Controlla che il nodo sia più largo del foro o passante che deve bloccare.", "Uso: impedire a un cordino di sfilarsi da telo, zaino o attrezzatura leggera."] }
  ]},
  { id: "harness", icon: "🧗", entries: [
    { title: "Imbrago di emergenza con corda: limiti e sicurezza", art: "harness", warn: "Un imbrago fatto con corda NON sostituisce imbrago, casco, corde e moschettoni certificati per arrampicata o soccorso. Non usarlo per calarti, arrampicare, lavorare in quota o sostenere una persona. In pericolo chiama il 112 e attendi i soccorritori.", steps: [
      "Usalo solo come conoscenza di emergenza e per legature leggere a terra, mai come sistema anticaduta.",
      "Se i soccorritori lo chiedono, segui le loro istruzioni precise e usa solo materiale integro che indicano loro.",
      "Evita corde sottili sul corpo: tagliano e stringono. Proteggi vita e cosce con vestiti imbottiti se devi restare fermo in attesa.",
      "Non legarti mai al collo, non fare nodi che si stringono da soli e tieni sempre una via di sblocco rapido.",
      "La scelta sicura è attrezzatura certificata, controllo reciproco e formazione pratica prima di qualsiasi attività in quota."] }
  ]},
  { id: "raft", icon: "🛶", entries: [
    { title: "Zattera di emergenza con tronchi, telo e remi", art: "raft", warn: "Solo emergenza e acque calme: indossa giubbotto di salvataggio, chiama il 112 e non entrare in fiumi in piena, rapide, mare agitato o acqua fredda. Una zattera improvvisata può ribaltarsi o disfarsi.", steps: [
      "Prima valuta se restare a terra e segnalare è più sicuro: spesso è la scelta migliore.",
      "Raccogli tronchi già caduti, leggeri e simili, senza tagliare alberi vivi e senza entrare in acqua pericolosa.",
      "Allinea i tronchi e legali con corde in più punti incrociati, stringendo e controllando ogni legatura tirando.",
      "Copri con telo per distribuire il peso, lascia bordi liberi e fissa un cordino di sicurezza senza legarti alla zattera.",
      "Remi improvvisati: rami diritti con tavoletta o pala legata all'estremità; rema piano e resta basso e centrale.",
      "Prova galleggiamento vicino a riva in acqua bassa e calma, con giubbotto e altra persona a terra; se affonda o si muove, non partire."] }
  ]},
  { id: "animals", icon: "🐺", entries: [
    { title: "Difendersi da animali selvatici: prevenzione e distanza", art: "animal", warn: "Non avvicinarti, non nutrire e non toccare animali selvatici o cuccioli. Se sei ferito o l'animale è aggressivo chiama il 112. Specie protette non vanno mai cacciate o ferite.", steps: [
      "Fai rumore normale camminando in zone di bosco, tieni cibo chiuso e cane al guinzaglio dove richiesto.",
      "Se vedi un animale grande: fermati, parla con voce calma, renditi visibile e arretra piano lasciandogli una via di fuga.",
      "Non correre e non voltare le spalle di scatto; non metterti tra madre e cuccioli.",
      "Cani aggressivi: fermati di lato, evita lo sguardo fisso, metti zaino o giacca tra te e il cane e allontanati piano verso un luogo sicuro.",
      "Serpenti: guarda dove metti mani e piedi, non infilare mani in buchi; se morso chiama 112, immobilizza la parte e non succhiare né stringere con laccio.",
      "Dopo un morso o graffio lava con acqua e sapone e cerca assistenza medica per infezioni e rabbia."] }
  ]},
  { id: "defense", icon: "🛡️", entries: [
    { title: "Difesa personale base: fuga, distanza, voce e aiuto", art: "defense", warn: "Obiettivo: metterti in salvo, non combattere. Niente tecniche per ferire: distanza, fuga, ostacoli, voce e 112 sono la difesa più sicura.", steps: [
      "Osserva uscite e luoghi illuminati; se una situazione ti mette a disagio, cambia strada prima che peggiori.",
      "Mantieni distanza, mani visibili e voce ferma: «Stai indietro, chiamo aiuto». Attira attenzione di altre persone.",
      "Metti tra te e il pericolo zaino, tavolo, auto parcheggiata o porta; muoviti verso gente, negozi o luce.",
      "Se qualcuno ti afferra, grida, fai rumore, lascia andare borsa o oggetti: gli oggetti si ricomprano, tu no.",
      "Appena sei al sicuro chiama il 112, descrivi luogo e persona e conserva messaggi o prove senza esporti di nuovo.",
      "Per imparare davvero frequenta un corso riconosciuto di difesa personale e sicurezza, con istruttori qualificati."] }
  ]},
  { id: "tools2", icon: "🏹", entries: [
    { title: "Lancia di legno senza coltelli: attrezzo, non arma", art: "spear", warn: "Solo attrezzo di sopravvivenza civile, per esempio bastone da cammino, sostegno per telo o aiuto a spostare oggetti. Vietato usarla contro persone o animali protetti e controlla le leggi locali. Non trasportarla in luoghi pubblici se può essere scambiata per un'arma.", steps: [
      "Scegli un ramo caduto diritto e robusto, lungo circa quanto la tua altezza per camminare e sostenere un telo.",
      "Senza coltello, rompi i rametti laterali piegandoli e sfrega le irregolarità su una pietra ruvida.",
      "Arrotonda l'estremità a terra per non ferire e non danneggiare sentieri; niente punte metalliche o avvelenate.",
      "Usala come bastone, puntello del riparo o per raggiungere oggetti leggeri senza entrare in acqua.",
      "Quando non serve, lasciala nel bosco o smontala: riporta a casa solo rifiuti e attrezzatura legale."] },
    { title: "Arco e frecce di sopravvivenza: sicurezza e legge", art: "bow", warn: "Arco e frecce sono armi sportive regolamentate in molti luoghi. Questa scheda è solo culturale e di sicurezza: niente uso contro persone o animali, niente caccia senza licenze e stagioni, niente tiro in luoghi pubblici. Per imparare vai in un campo di tiro con istruttori.", steps: [
      "Prima informati su leggi locali, età, trasporto e luoghi consentiti; se non è chiaro, non costruirlo e non portarlo in giro.",
      "In un corso riconosciuto si usano arco, frecce con punte da tiro, bersagli e protezioni adeguate, mai frecce improvvisate pericolose.",
      "Regole di sicurezza: punta sempre in direzione sicura, incocca solo sulla linea di tiro, nessuno davanti al bersaglio, stop immediato se entra una persona o un animale.",
      "Conserva arco scarico e frecce separate, lontano da bambini; controlla crepe e corda prima di ogni uso in campo autorizzato.",
      "In sopravvivenza vera priorità sono acqua, riparo, segnali e soccorsi: l'arco non sostituisce cibo portato, pesca legale o aiuto del 112."] }
  ]}  ,
  { id: "charcoal", icon: "🛢️", entries: [
    { title: "Carbone vegetale con una lattina (solo area autorizzata)", art: "charcoal", warn: "Fallo solo dove fuoco e produzione carbone sono consentiti, lontano da boschi secchi, tende e abitazioni. Fumi tossici e monossido di carbonio: mai al chiuso, mai in tenda, mai respirare il fumo. Con vento, siccità o divieto antincendio NON iniziare. In emergenza incendio chiama 112/115.", steps: [
      "Prepara una lattina metallica grande, pulita, senza rivestimenti plastici, con coperchio metallico e un piccolo foro di sfiato sul coperchio fatto prima, a freddo, con guanti e occhiali.",
      "Taglia legna secca non trattata in pezzetti che entrano nella lattina; niente legno verniciato, truciolato, plastica o rifiuti.",
      "Riempi la lattina senza pressare troppo, chiudi il coperchio lasciando il foro libero: il gas deve uscire, la lattina non deve diventare una bomba a pressione.",
      "Mettila su un fornello o fuoco autorizzato stabile, all'aperto, con acqua e sabbia a portata di mano; resta a distanza dal fumo e sorveglia sempre.",
      "Quando dal foro esce una fiamma regolare di gas, lascia lavorare finché la fiamma si riduce; non aprire la lattina calda.",
      "Togli dal fuoco con pinze/guanti termici, appoggia su pietra o terra non infiammabile e lascia raffreddare completamente, anche ore, prima di aprire.",
      "Apri all'aperto, controlla pezzi neri e leggeri; se ci sono parti marroni non cotte, non usarle per cucinare finché non sono completamente carbonizzate in un nuovo ciclo autorizzato.",
      "Spegnimento e pulizia: acqua su braci e cenere finché freddo al tatto, nessun residuo caldo nel bosco, lattina smaltita o riusata in sicurezza."] },
    { title: "Usi sicuri del carbone e limiti", art: "ember", warn: "Il carbone da cucina non rende potabile l'acqua e non è carbone attivo medico. Non ingerirlo e non usarlo come filtro improvvisato per bere.", steps: [
      "Usa il carbone solo in bracieri/fornelli adatti, all'aperto e dove consentito.",
      "Accendi con esca naturale o accenditore specifico, mai benzina o alcol versato sulle braci.",
      "Tieni bambini e animali lontani; maneggiare solo con pinze e guanti termici.",
      "A fine uso spegni con acqua, mescola cenere e braci, ricontrolla dopo alcuni minuti che sia tutto freddo."] }
  ]},
  { id: "fishing", icon: "🎣", entries: [
    { title: "Canna e lenza da pesca improvvisata, solo dove legale", art: "fishing", warn: "Pesca solo dove consentita, con licenza/permessi richiesti, stagioni, misure minime e specie protette rispettate. Ami sempre in scatola chiusa e lontano da bambini/animali. Se non conosci le regole locali, non pescare.", steps: [
      "Scegli un ramo dritto, flessibile e già caduto o un palo leggero; leviga le asperità senza indebolirlo.",
      "Lega la lenza alla punta con nodo controllato, lasciando una piccola coda; aggiungi galleggiante leggero e piombino solo se consentiti.",
      "Monta amo adatto e, dove richiesto, senza ardiglione; controlla che la lenza non sia sfilacciata.",
      "Esche solo consentite e locali; mai specie protette, mai inquinare l'acqua con sostanze o resti di plastica.",
      "Lancia lontano da persone, barche e cavi elettrici; recupera lentamente e tieni l'amo sempre sotto controllo.",
      "Pesce sotto misura o protetto: mani bagnate, amo rimosso con delicatezza e rilascio immediato dove previsto.",
      "A fine pesca raccogli lenze, ami e rifiuti: una lenza abbandonata ferisce uccelli e animali."] },
    { title: "Rete da pesca: costruirla e usarla solo se legale", art: "net", warn: "Reti, nasse e trappole sono vietate o regolamentate in molte acque interne e marine. Costruire una rete per esercitarsi è diverso dall'usarla: in acqua solo con autorizzazione, maglie e misure conformi, mai specie protette.", steps: [
      "Per esercitarti a terra usa cordino resistente e forma maglie regolari con nodi semplici, mantenendo la stessa misura con un distanziatore di legno.",
      "Aggiungi bordo superiore con galleggianti leggeri e bordo inferiore con pesi solo se il tipo di rete è consentito nella zona.",
      "Controlla nodi e maglie tirando gradualmente; una rete rotta in acqua diventa trappola per animali.",
      "Prima di qualsiasi uso verifica licenza, zone, stagioni, specie, misure e obblighi di segnalazione con autorità locali.",
      "Se catturi specie protetta o sotto misura, liberala subito con mani bagnate e senza forzare.",
      "Non lasciare mai rete incustodita e rimuovila completamente a fine attività autorizzata."] },
    { title: "Sicurezza in riva e conservazione del pescato", art: "fishing", warn: "Non entrare in acqua profonda, corrente, ghiaccio sottile o scogli con onde per recuperare un amo. In pericolo chiama il 112.", steps: [
      "Indossa scarpe chiuse antiscivolo e, su barca o moli, giubbotto di salvataggio.",
      "Tieni coltello e ami separati, in contenitori chiusi; taglia la lenza lontano dal corpo.",
      "Conserva il pescato legale al fresco e consumalo presto; se odore, aspetto o conservazione sono dubbi, non mangiarlo.",
      "Lava mani e utensili dopo aver maneggiato pesce ed esche."] }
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
    knot: <g><path d="M34 96 C70 30 130 132 166 56" fill="none" stroke="#d4b34f" strokeWidth="10" strokeLinecap="round"/><circle cx="100" cy="82" r="26" fill="none" stroke="#f4d36d" strokeWidth="8"/><path d="M82 64 L122 104" stroke="#a16207" strokeWidth="8" strokeLinecap="round"/></g>,
    harness: <g><circle cx="100" cy="34" r="16" fill="#f4d36d"/><path d="M100 50 v42 M100 66 L64 92 M100 66 L136 92 M100 92 L74 130 M100 92 L126 130" stroke="#e5e7eb" strokeWidth="9" strokeLinecap="round"/><path d="M72 82 h56 M78 108 h44" stroke="#d4b34f" strokeWidth="8" strokeLinecap="round"/><text x="42" y="24" fill="#fecaca" fontSize="13" fontWeight="900">solo emergenza</text></g>,
    raft: <g><path d="M24 104 h152 M34 122 h132" stroke="#a16207" strokeWidth="14" strokeLinecap="round"/><path d="M52 88 v48 M100 84 v52 M148 88 v48" stroke="#d4b34f" strokeWidth="7"/><path d="M62 84 L128 30 M128 30 l22 8 -14 18Z" fill="#315b7a" stroke="#bae6fd" strokeWidth="4"/><path d="M20 138 q20 -12 40 0 q20 12 40 0 q20 -12 40 0 q20 12 40 0" fill="none" stroke="#38bdf8" strokeWidth="5"/></g>,
    animal: <g><ellipse cx="96" cy="88" rx="52" ry="30" fill="#57534e"/><circle cx="150" cy="66" r="24" fill="#78716c"/><path d="M138 48 L130 24 M160 48 L170 26" stroke="#78716c" strokeWidth="9" strokeLinecap="round"/><circle cx="158" cy="62" r="4" fill="#111"/><path d="M66 112 v24 M122 112 v24" stroke="#57534e" strokeWidth="10" strokeLinecap="round"/><path d="M28 34 h54 M28 34 l14 -10 M28 34 l14 10" stroke="#f4d36d" strokeWidth="5" fill="none"/></g>,
    defense: <g><circle cx="72" cy="38" r="16" fill="#f4d36d"/><path d="M72 54 v42 M72 70 L42 92 M72 70 L104 88 M72 96 L48 132 M72 96 L98 130" stroke="#e5e7eb" strokeWidth="9" strokeLinecap="round"/><path d="M122 28 h58 v58 h-58Z" fill="none" stroke="#38bdf8" strokeWidth="6"/><path d="M136 58 h30 M151 43 v30" stroke="#38bdf8" strokeWidth="6"/><text x="118" y="116" fill="#bae6fd" fontSize="20" fontWeight="900">112</text></g>,
    spear: <g><path d="M42 132 L150 24" stroke="#a16207" strokeWidth="10" strokeLinecap="round"/><path d="M150 24 l18 -8 -6 20Z" fill="#d6d3d1"/><path d="M58 112 q22 8 34 -6" stroke="#84cc16" strokeWidth="6" fill="none"/><text x="26" y="28" fill="#fecaca" fontSize="13" fontWeight="900">attrezzo civile</text></g>,
    charcoal: <g><rect x="58" y="42" width="84" height="88" rx="10" fill="#78716c" stroke="#f4d36d" strokeWidth="4"/><ellipse cx="100" cy="42" rx="42" ry="12" fill="#a8a29e" stroke="#f4d36d" strokeWidth="3"/><circle cx="100" cy="42" r="5" fill="#292524"/><path d="M100 36 C88 22 104 16 98 4" fill="none" stroke="#bae6fd" strokeWidth="5" strokeLinecap="round"/><path d="M72 104 l18 -12 16 14 18 -10" stroke="#292524" strokeWidth="10" fill="none" strokeLinecap="round"/><path d="M52 134 q24 -12 48 0 q24 12 48 0" fill="none" stroke="#f97316" strokeWidth="6"/></g>,
    bandage: <g><rect x="34" y="58" width="132" height="34" rx="17" transform="rotate(-18 100 75)" fill="#fde68a" stroke="#d97706" strokeWidth="4"/><rect x="82" y="58" width="36" height="34" rx="8" transform="rotate(-18 100 75)" fill="#fff7ed" stroke="#d97706" strokeWidth="3"/><circle cx="62" cy="88" r="4" fill="#d97706"/><circle cx="138" cy="62" r="4" fill="#d97706"/><path d="M58 118 h84" stroke="#ef4444" strokeWidth="6" strokeLinecap="round"/></g>,
    fracture: <g><path d="M54 126 L118 42" stroke="#f8fafc" strokeWidth="16" strokeLinecap="round"/><path d="M118 42 l24 -18 M54 126 l-18 10" stroke="#f8fafc" strokeWidth="16" strokeLinecap="round"/><path d="M42 96 L132 132" stroke="#a16207" strokeWidth="10" strokeLinecap="round"/><path d="M66 78 l28 42 M96 58 l28 42" stroke="#38bdf8" strokeWidth="8" strokeLinecap="round"/><text x="122" y="122" fill="#fecaca" fontSize="18" fontWeight="900">112</text></g>,
    fishing: <g><path d="M28 126 L154 24" stroke="#a16207" strokeWidth="7" strokeLinecap="round"/><path d="M154 24 V96" stroke="#e5e7eb" strokeWidth="3"/><circle cx="154" cy="76" r="8" fill="#ef4444" stroke="#fff" strokeWidth="3"/><path d="M154 96 q-14 8 -4 20 q8 10 20 2" fill="none" stroke="#f4d36d" strokeWidth="5" strokeLinecap="round"/><path d="M18 136 q22 -12 44 0 q22 12 44 0 q22 -12 44 0 q18 10 36 2" fill="none" stroke="#38bdf8" strokeWidth="5"/></g>,
    net: <g><path d="M36 28 H164 M36 28 L52 124 M164 28 L148 124 M52 124 H148" fill="none" stroke="#d4b34f" strokeWidth="4"/><path d="M58 28 L66 124 M82 28 L84 124 M106 28 L104 124 M130 28 L124 124 M42 52 H158 M46 76 H154 M50 100 H150" stroke="#f4d36d" strokeWidth="2.5"/><circle cx="52" cy="24" r="7" fill="#ef4444"/><circle cx="100" cy="24" r="7" fill="#f8fafc"/><circle cx="148" cy="24" r="7" fill="#ef4444"/><path d="M76 92 q18 -16 36 0 q-18 14 -36 0Z" fill="#38bdf8"/><circle cx="102" cy="88" r="3" fill="#082f49"/></g>,
    bow: <g><path d="M62 16 Q132 72 62 130" fill="none" stroke="#a16207" strokeWidth="9" strokeLinecap="round"/><path d="M62 16 L62 130" stroke="#e5e7eb" strokeWidth="3"/><path d="M42 73 H156 M156 73 l-18 -10 M156 73 l-18 10" stroke="#f4d36d" strokeWidth="6" fill="none" strokeLinecap="round"/><circle cx="172" cy="73" r="18" fill="none" stroke="#ef4444" strokeWidth="5"/><circle cx="172" cy="73" r="6" fill="#f8fafc"/></g>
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
