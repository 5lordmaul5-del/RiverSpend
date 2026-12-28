import { useEffect, useMemo, useState } from "react";

// Alfabeto Alieno originale SpaceSignals by RiverSpend.
// Simboli disegnati da zero in SVG: nessun asset esterno, nessuna copia.
export const ALIEN_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?'-";
const ALIEN_NAMES = [
  "Aelora","Bixan","Cyrune","Dhalo","Eskai","Fiorin","Galthea","Hynor","Iskara","Jolune",
  "Kairon","Lythia","Mirel","Nyxara","Orvane","Pyralis","Qintar","Rhuven","Sylune","Thalor",
  "Umbria","Vexora","Wylune","Xandor","Ylora","Zefira","Nul","Unar","Dovek","Trelian",
  "Quarun","Pentha","Sevora","Hextal","Orbin","Novara","Zyph","Koma","Exora","Qyra","Apostra","Tralune"
];
export const ALIEN_QUICK_PHRASES = [
  "Messaggio dallo spazio",
  "Pace dal Fiume",
  "Ti vedo tra le stelle",
  "Arrivo in pace",
  "Segnale ricevuto",
  "RiverSpend ovunque"
];


export const SYMBOL_ALPHABETS = {
  alien: {
    id: "alien", label: "Alieno", icon: "👽", title: "Alfabeto Alieno SpaceSignals",
    header: "👽 Messaggio dallo spazio · SpaceSignals by RiverSpend",
    messageTitle: "👽 MESSAGGIO DALLO SPAZIO",
    names: ALIEN_NAMES, phrases: ALIEN_QUICK_PHRASES,
    note: "Simboli originali disegnati per SpaceSignals by RiverSpend."
  },
  egyptian: {
    id: "egyptian", label: "Egiziano", icon: "𓂀", title: "Geroglifici Egiziani SpaceSignals",
    header: "𓂀 Messaggio dal Nilo · SpaceSignals by RiverSpend",
    messageTitle: "𓂀 MESSAGGIO DAL NILO",
    names: ["Occhio del Sole","Sole del Nilo","Acqua Viva","Scarabeo d'Oro","Chiave della Vita","Piuma di Maat","Piramide","Stella del Deserto","Canna del Fiume","Gufo Saggio","Serpente del Nilo","Fiore di Loto","Barca Solare","Falco del Cielo","Gatto Custode","Bastone del Faraone","Corona del Sud","Onda del Nilo","Sabbia Dorata","Luna sul Tempio","Tempio di Pietra","Scettro","Anfora","Pesce del Nilo","Palma","Duna","Obelisco","Sfinge Serena","Geroglifico","Alba","Tramonto","Nilo","Zero del Deserto","Uno del Sole","Due Palme","Tre Stelle","Punto di Sabbia","Virgola del Nilo","Domanda del Tempio","Grido del Falco","Apostrofo di Piuma","Linea del Deserto"],
    phrases: ["Ciao Maurizio","Pace dal Nilo","Messaggio dal tempio","Il sole ci guida","RiverSpend eterno","Segnale ricevuto"],
    note: "Alfabeto giocoso SpaceSignals ispirato all'antico Egitto, disegnato da zero: non è scrittura storica autentica."
  },
  maya: {
    id: "maya", label: "Maya", icon: "🌀", title: "Glifi Maya SpaceSignals",
    header: "🌀 Messaggio dal Calendario · SpaceSignals by RiverSpend",
    messageTitle: "🌀 MESSAGGIO DAL CALENDARIO",
    names: ["Sole di Pietra","Luna Giaguaro","Mais Dorato","Calendario","Piramide a Gradini","Quetzal","Cenote","Giaguaro","Serpente Piumato","Stella del Mattino","Pioggia","Terra Viva","Fuoco Sacro","Acqua di Cenote","Vento","Montagna","Fiume Sotterraneo","Cacao","Ossidiana","Giada","Aquila","Scimmia","Tartaruga","Cervo","Fiore di Mais","Notte Stellata","Alba Maya","Giorno Lungo","Ciclo","Porta del Tempo","Zero Maya","Uno Mais","Due Piogge","Tre Soli","Quattro Venti","Cinque Giorni","Punto del Calendario","Virgola di Giada","Domanda del Tempo","Grido del Quetzal","Apostrofo di Mais","Linea di Pietra"],
    phrases: ["Ciao Maurizio","Pace dal calendario","Messaggio dal tempo","Il sole ritorna","RiverSpend ovunque","Segnale ricevuto"],
    note: "Alfabeto giocoso SpaceSignals ispirato ai glifi Maya, disegnato da zero: non è scrittura storica autentica."
  },
  aramaic: {
    id: "aramaic", label: "Aramaico", icon: "𐡀", title: "Scrittura Aramaica SpaceSignals",
    header: "𐡀 Messaggio dal Deserto · SpaceSignals by RiverSpend",
    messageTitle: "𐡀 MESSAGGIO DAL DESERTO",
    names: ["Alef del Vento","Beth Casa","Gimel Cammello","Daleth Porta","He Soffio","Waw Gancio","Zayin Arma","Heth Muro","Teth Serpente","Yodh Mano","Kaph Palma","Lamadh Pungolo","Mem Acqua","Nun Pesce","Semkath Sostegno","Ayin Occhio","Pe Bocca","Sadhe Caccia","Qoph Ago","Resh Testa","Shin Dente","Taw Segno","Stella del Deserto","Duna","Oasi","Carovana","Pergamena","Inchiostro","Zero del Deserto","Uno Soffio","Due Porte","Tre Dune","Quattro Venti","Cinque Palme","Sei Stelle","Sette Oasi","Punto di Pergamena","Virgola del Deserto","Domanda dell'Oasi","Grido della Carovana","Apostrofo di Inchiostro","Linea di Sabbia"],
    phrases: ["Ciao Maurizio","Pace dal deserto","Messaggio sulla pergamena","Il vento ci guida","RiverSpend ovunque","Segnale ricevuto"],
    note: "Alfabeto giocoso SpaceSignals ispirato alla scrittura aramaica, stilizzato e disegnato da zero: non è scrittura storica autentica."
  },
  primitive: {
    id: "primitive", label: "Primitivo", icon: "🖐️", title: "Alfabeto Primitivo SpaceSignals",
    header: "🖐️ Messaggio dalla Caverna · SpaceSignals by RiverSpend",
    messageTitle: "🖐️ MESSAGGIO DALLA CAVERNA",
    names: ["Mano sulla Roccia","Bisonte","Sole Antico","Lancia","Fuoco","Caverna","Cervo","Cavallo Selvaggio","Orso","Lupo","Pesce del Fiume","Uccello","Albero","Montagna","Fiume","Luna Primitiva","Stella Cadente","Impronta","Arco","Freccia","Pietra Focaia","Ascia di Pietra","Mammut","Reno","Capra","Serpente","Spirale","Cerchio del Sole","Zero Caverna","Uno Fuoco","Due Mani","Tre Lance","Quattro Impronte","Cinque Pietre","Sei Stelle","Sette Fuochi","Punto di Ocra","Virgola di Cenere","Domanda della Caverna","Grido del Cacciatore","Apostrofo di Pietra","Linea di Ocra"],
    phrases: ["Ciao Maurizio","Pace dalla caverna","Messaggio sulla roccia","Il fuoco ci guida","RiverSpend ovunque","Segnale ricevuto"],
    note: "Alfabeto Primitivo inventato da SpaceSignals by RiverSpend, graffiti di caverna disegnati da zero: pura invenzione giocosa."
  },
  elvish: {
    id: "elvish", label: "Elfico", icon: "🌿", title: "Alfabeto Elfico SpaceSignals",
    header: "🌿 Messaggio dal Bosco delle Stelle · SpaceSignals by RiverSpend",
    messageTitle: "🌿 MESSAGGIO DAL BOSCO DELLE STELLE",
    names: ["Aria di Luna","Brina Verde","Canto del Bosco","Danza di Foglie","Eco Argento","Fiume Chiaro","Goccia di Rugiada","Halo di Stella","Iris del Bosco","Jasmin Notturno","Kora Vento","Luce Lunare","Mormorio","Nebbia Dolce","Onda Verde","Petalo","Quercia Antica","Radice Viva","Soffio Elfico","Tiglio","Umbra Serena","Vela di Foglia","Wren del Bosco","Xilofono di Rami","Yuna Luna","Zefiro Verde","Cerchio Vuoto","Uno Germoglio","Due Foglie","Tre Stelle","Quattro Ruscelli","Cinque Petali","Sei Lucciole","Sette Alberi","Otto Rugiade","Nove Canti","Punto di Rugiada","Virgola di Foglia","Domanda del Bosco","Grido del Vento","Apostrofo di Luna","Linea del Ruscello"],
    phrases: ["Ciao Maurizio","Pace dal Bosco delle Stelle","Messaggio tra le foglie","La luna ci guida","RiverSpend ovunque","Segnale ricevuto"],
    note: "Alfabeto Elfico originale SpaceSignals, curve fluide disegnate da zero: pura invenzione, nessuna copia di libri o film."
  },
  runic: {
    id: "runic", label: "Runico", icon: "🪨", title: "Alfabeto Runico SpaceSignals",
    header: "🪨 Messaggio dalla Pietra del Nord · SpaceSignals by RiverSpend",
    messageTitle: "🪨 MESSAGGIO DALLA PIETRA DEL NORD",
    names: ["Ascia del Nord","Barca Lunga","Corno di Ghiaccio","Dente di Lupo","Eco di Pietra","Fiordo","Ghiacciaio","Halla Roccia","Isola Fredda","Jarl Vento","Kraken Serena","Lancia del Nord","Monte Bianco","Neve Antica","Orso Polare","Pietra Runica","Quercia del Nord","Runa Madre","Scudo Rotondo","Torcia","Urlo del Vento","Vela Nera","Wulf Lupo","Xilofono di Ghiaccio","Ymir Roccia","Zanna","Cerchio di Pietra","Uno Taglio","Due Incisioni","Tre Monti","Quattro Fiordi","Cinque Nevi","Sei Lupi","Sette Stelle Fredde","Otto Onde","Nove Pietre","Punto di Ghiaccio","Virgola di Pietra","Domanda del Nord","Grido del Corno","Apostrofo di Neve","Linea Incisa"],
    phrases: ["Ciao Maurizio","Pace dalla Pietra del Nord","Messaggio inciso","Il vento del nord ci guida","RiverSpend ovunque","Segnale ricevuto"],
    note: "Alfabeto Runico originale SpaceSignals, incisioni su pietra disegnate da zero: ispirato al Nord, non scrittura storica autentica."
  },
  roman: {
    id: "roman", label: "Romano", icon: "🏛️", title: "Alfabeto Antico Romano SpaceSignals",
    header: "🏛️ Messaggio da Roma Antica · SpaceSignals by RiverSpend",
    messageTitle: "🏛️ MESSAGGIO DA ROMA ANTICA",
    names: ["Aquila","Basilica","Colonna","Denario","Edicola","Foro","Gladio Serena","Hortus Giardino","Insula","Janus Porta","Kardo Via","Legione","Mosaico","Navis Nave","Olimpo","Ponte","Quadriga","Roma","Senato","Tempio","Urbe","Via Appia","Wagon Carro","Xilografia","Ypsilon Greca","Zodiaco Romano","Zero Foro","Uno Denario","Due Colonne","Tre Archi","Quattro Vie","Cinque Aquile","Sei Templi","Sette Colli","Otto Ponti","Nove Legioni","Punto di Marmo","Virgola di Pietra","Domanda del Foro","Grido dell'Aquila","Apostrofo di Marmo","Linea della Via"],
    phrases: ["Ciao Maurizio","Pace da Roma Antica","Messaggio dal Foro","Le aquile ci guidano","RiverSpend ovunque","Segnale ricevuto"],
    note: "Alfabeto Antico Romano originale SpaceSignals, capitali lapidarie disegnate da zero: ispirato a Roma, non scrittura storica autentica."
  }
};
export function getSymbolAlphabet(id) { return SYMBOL_ALPHABETS[id] || SYMBOL_ALPHABETS.alien; }
export function encodeSymbolText(value, alphabetId = "alien") {
  const cfg = getSymbolAlphabet(alphabetId);
  const text = normalizeAlienText(value);
  return cfg.header + "\n" + Array.from(text).map(ch => ch === " " ? "⟦␣⟧" : "⟦" + ch + "⟧").join("") + "\nTocca Traduci in SpaceSignals per leggerlo.";
}
export function detectSymbolAlphabet(body, metadata) {
  if (metadata?.alphabet && SYMBOL_ALPHABETS[metadata.alphabet]) return metadata.alphabet;
  const text = String(body || "");
  if (text.includes("Messaggio dal Nilo")) return "egyptian";
  if (text.includes("Messaggio dal Calendario")) return "maya";
  if (text.includes("Messaggio dal Deserto")) return "aramaic";
  if (text.includes("Messaggio dalla Caverna")) return "primitive";
  if (text.includes("Messaggio dal Bosco delle Stelle")) return "elvish";
  if (text.includes("Messaggio dalla Pietra del Nord")) return "runic";
  if (text.includes("Messaggio da Roma Antica")) return "roman";
  return "alien";
}
export function isSymbolMessage(body, metadata) {
  return metadata?.kind === "symbol_alphabet" || metadata?.kind === "alien_alphabet" || /Messaggio (dallo spazio|dal Nilo|dal Calendario|dal Deserto|dalla Caverna|dal Bosco delle Stelle|dalla Pietra del Nord|da Roma Antica) · SpaceSignals by RiverSpend/.test(String(body || ""));
}

export function normalizeAlienText(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z0-9 .,!?'-]/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, 280);
}
export function encodeAlienText(value) { return encodeSymbolText(value, "alien"); }
export function decodeAlienText(value) {
  const tokens = String(value || "").match(/⟦(.?)⟧/g) || [];
  if (!tokens.length) return "";
  return tokens.map(t => t.slice(1, -1) === "␣" ? " " : t.slice(1, -1)).join("").trim();
}
export function isAlienMessage(body, metadata) { return isSymbolMessage(body, metadata); }

export function AlienGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const hue = 150 + (idx * 47) % 190;
  const spokes = 3 + (idx % 5);
  const dots = 1 + (idx % 4);
  const ring = idx % 3;
  const angle = (idx * 37) % 360;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Simbolo alieno " + char} style={{ display: "block" }}>
      <circle cx="32" cy="32" r="29" fill={active ? "#164e63" : "#07111f"} stroke={"hsl(" + hue + " 90% 65%)"} strokeWidth="2" />
      {ring !== 1 && <circle cx="32" cy="32" r={ring === 0 ? 21 : 15} fill="none" stroke={"hsl(" + hue + " 85% 72%)"} strokeWidth="1.6" strokeDasharray={ring === 2 ? "4 5" : "none"} />}
      <g transform={"rotate(" + angle + " 32 32)"} stroke={"hsl(" + ((hue + 70) % 360) + " 95% 72%)"} strokeWidth="2.4" strokeLinecap="round">
        {Array.from({ length: spokes }).map((_, i) => {
          const a = (Math.PI * 2 * i) / spokes;
          const r1 = 7 + (idx % 4) * 2;
          const r2 = 19 + ((idx + i) % 3) * 3;
          return <line key={i} x1={32 + Math.cos(a) * r1} y1={32 + Math.sin(a) * r1} x2={32 + Math.cos(a) * r2} y2={32 + Math.sin(a) * r2} />;
        })}
      </g>
      {idx % 2 === 0
        ? <path d={"M32 " + (18 + idx % 7) + " L" + (43 - idx % 5) + " 42 L" + (21 + idx % 5) + " 42 Z"} fill="none" stroke="#fde68a" strokeWidth="2" strokeLinejoin="round" />
        : <path d={"M18 40 Q32 " + (14 + idx % 10) + " 46 40"} fill="none" stroke="#fde68a" strokeWidth="2.4" strokeLinecap="round" />}
      {Array.from({ length: dots }).map((_, i) => (
        <circle key={i} cx={20 + i * 8 + (idx % 3)} cy={50 - (i % 2) * 4} r="2.2" fill="#a7f3d0" />
      ))}
      <circle cx="32" cy="32" r="3.4" fill="#ecfeff" />
    </svg>
  );
}


export function EgyptianGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const motif = idx % 14;
  const gold = "#b45309", ink = "#451a03", teal = "#0f766e";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Geroglifico SpaceSignals " + char} style={{ display: "block" }}>
      <rect x="5" y="3" width="54" height="58" rx="16" fill={active ? "#fde68a" : "#fef3c7"} stroke={gold} strokeWidth="2.5" />
      <rect x="10" y="8" width="44" height="48" rx="12" fill="none" stroke={teal} strokeWidth="1.2" strokeDasharray="3 4" />
      <g stroke={ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {motif === 0 && <><path d="M14 32 Q32 16 50 32 Q32 46 14 32Z" fill="#fff7ed"/><circle cx="32" cy="32" r="6" fill={teal} stroke="none"/><path d="M22 42 Q26 50 20 54 M40 42 Q44 50 50 52"/></>}
        {motif === 1 && <><circle cx="32" cy="30" r="11" fill="#f59e0b"/><path d="M32 10v6M32 44v6M12 30h6M46 30h6M18 16l4 4M42 40l4 4M46 16l-4 4M22 40l-4 4"/></>}
        {motif === 2 && <path d="M12 24q7-8 13 0t13 0 13 0M12 36q7-8 13 0t13 0 13 0M12 48q7-8 13 0t13 0 13 0" stroke={teal}/>}
        {motif === 3 && <><ellipse cx="32" cy="34" rx="11" ry="14" fill="#0ea5e9"/><path d="M32 20v28M21 28l-8-6M43 28l8-6M21 42l-9 5M43 42l9 5"/><circle cx="32" cy="16" r="5" fill="#f59e0b"/></>}
        {motif === 4 && <><ellipse cx="32" cy="20" rx="8" ry="11"/><path d="M32 31v24M18 40h28"/></>}
        {motif === 5 && <path d="M40 10Q22 22 24 46q14-4 16-22 1-8 0-14ZM24 46l-4 10" fill="#a7f3d0"/>}
        {motif === 6 && <><path d="M32 12 54 52H10Z" fill="#fcd34d"/><path d="M32 12v40M32 26h11M32 39h17"/></>}
        {motif === 7 && <path d="M32 12l4 14 14-4-10 10 10 10-14-4-4 14-4-14-14 4 10-10-10-10 14 4Z" fill="#fde047"/>}
        {motif === 8 && <path d="M24 54V22M32 54V14M40 54V22M24 22q-8-8-4-14M40 22q8-8 4-14" stroke={teal}/>}
        {motif === 9 && <><ellipse cx="32" cy="34" rx="14" ry="18" fill="#e7e5e4"/><circle cx="26" cy="28" r="4" fill={ink}/><circle cx="38" cy="28" r="4" fill={ink}/><path d="M28 38h8l-4 6Z" fill="#f59e0b"/></>}
        {motif === 10 && <path d="M14 48q18-4 12-16t16-14M42 18l8-4M42 18l2-9" stroke={teal}/>}
        {motif === 11 && <path d="M32 16q8 12 0 24-8-12 0-24ZM18 28q12 2 14 14-12 0-14-14ZM46 28q-12 2-14 14 12 0 14-14ZM14 50q18 8 36 0" fill="#fbcfe8"/>}
        {motif === 12 && <path d="M10 42q22 12 44 0l-6 10H18ZM32 42V18M32 18q12 6 10 18" fill="#bae6fd"/>}
        {motif === 13 && <path d="M18 20q14-10 28 0-6 4-8 12l8 20-14-10-14 10 8-20q-2-8-8-12Z" fill="#d6d3d1"/>}
      </g>
      {Array.from({ length: 1 + (idx % 4) }).map((_, i) => <circle key={i} cx={22 + i * 7} cy="57" r="1.8" fill={gold} />)}
    </svg>
  );
}

export function MayaGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const motif = idx % 12;
  const stone = "#365314", jade = "#059669", sun = "#d97706";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Glifo Maya SpaceSignals " + char} style={{ display: "block" }}>
      <circle cx="32" cy="32" r="29" fill={active ? "#d9f99d" : "#ecfccb"} stroke={stone} strokeWidth="3" />
      <circle cx="32" cy="32" r="23" fill="none" stroke={jade} strokeWidth="1.6" strokeDasharray="4 3" />
      <g stroke={stone} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {motif === 0 && <><circle cx="32" cy="30" r="10" fill="#fbbf24"/><circle cx="28" cy="28" r="1.8" fill={stone}/><circle cx="36" cy="28" r="1.8" fill={stone}/><path d="M26 36q6 4 12 0"/></>}
        {motif === 1 && <path d="M42 14a18 18 0 1 0 8 30A14 14 0 0 1 42 14Z" fill="#a7f3d0"/>}
        {motif === 2 && <><ellipse cx="32" cy="32" rx="9" ry="17" fill="#fde047"/><path d="M32 15v34M24 24h16M24 34h16M24 44h16M23 48q-10-6-8-18M41 48q10-6 8-18"/></>}
        {motif === 3 && <><circle cx="32" cy="32" r="15"/><circle cx="32" cy="32" r="6" fill={jade}/><path d="M32 12v6M32 46v6M12 32h6M46 32h6"/></>}
        {motif === 4 && <path d="M14 52h36M19 52v-8h26v8M24 44v-8h16v8M29 36v-9h6v9" fill="#d6d3d1"/>}
        {motif === 5 && <path d="M20 46q-6-22 12-30 4 12-4 20 14-4 18 8-14 8-26 2Z" fill="#6ee7b7"/>}
        {motif === 6 && <><circle cx="32" cy="34" r="16" fill="#7dd3fc"/><path d="M18 34q7-7 14 0t14 0" stroke="#0369a1"/></>}
        {motif === 7 && <><circle cx="32" cy="32" r="15" fill="#fcd34d"/><circle cx="26" cy="29" r="2" fill={stone}/><circle cx="38" cy="29" r="2" fill={stone}/><path d="M22 18l-4-7M42 18l4-7M27 41q5 3 10 0"/></>}
        {motif === 8 && <path d="M14 44q16-20 32-8-8 2-8 10 8-2 12 6-18 8-36-8Z" fill="#5eead4"/>}
        {motif === 9 && <path d="M32 12l3 12 12-3-9 9 9 9-12-3-3 12-3-12-12 3 9-9-9-9 12 3Z" fill="#fde047"/>}
        {motif === 10 && <path d="M20 18h24M24 26l-3 10M34 26l-3 10M44 26l-3 10M20 46q6-5 12 0t12 0" stroke="#0284c7"/>}
        {motif === 11 && <path d="M14 48q18-24 36 0M22 48q10-12 20 0M32 22v-8" fill="#bbf7d0"/>}
      </g>
      {Array.from({ length: idx % 5 }).map((_, i) => <circle key={i} cx={20 + i * 6} cy="55" r="2" fill={sun} />)}
      {idx % 3 === 0 && <path d="M20 59h24" stroke={stone} strokeWidth="3" strokeLinecap="round" />}
    </svg>
  );
}


export function AramaicGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const ink = "#3f2a14", accent = "#92400e";
  const v = idx % 7, h = Math.floor(idx / 7) % 6;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Simbolo aramaico SpaceSignals " + char} style={{ display: "block" }}>
      <rect x="4" y="4" width="56" height="56" rx="8" fill={active ? "#fde68a" : "#fef9c3"} stroke={accent} strokeWidth="2.2" />
      <path d="M10 14h44M10 50h44" stroke="#d6a94f" strokeWidth="1.2" strokeDasharray="3 4" />
      <g stroke={ink} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={"M" + (18 + v * 2) + " 16 L" + (30 + (idx % 5)) + " 32 L" + (20 + h * 3) + " 48"} />
        <path d={"M" + (44 - h * 2) + " 16 Q" + (30 + v) + " " + (26 + (idx % 4) * 3) + " " + (42 - v) + " 46"} />
        {idx % 2 === 0 && <path d="M16 32h32" stroke={accent} strokeWidth="2.4" />}
        {idx % 3 === 0 && <circle cx={24 + (idx % 4) * 5} cy="24" r="4" />}
        {idx % 4 === 1 && <path d="M20 48q12-10 24 0" stroke={accent} strokeWidth="2.4" />}
        {idx % 5 === 2 && <path d="M32 14v36" strokeDasharray="2 5" strokeWidth="2.2" />}
      </g>
      <circle cx={18 + (idx % 6) * 6} cy="55" r="1.8" fill={accent} />
    </svg>
  );
}

export function PrimitiveGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const motif = idx % 14;
  const ochre = "#9a3412", dark = "#431407", red = "#b91c1c";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Graffito primitivo SpaceSignals " + char} style={{ display: "block" }}>
      <path d="M8 10q24-7 48 0 4 24-2 44-24 7-44 0Q4 32 8 10Z" fill={active ? "#fed7aa" : "#ffedd5"} stroke={dark} strokeWidth="2.4" />
      <g stroke={ochre} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {motif === 0 && <><path d="M24 50V30M20 34V20M27 32V16M34 32V18M40 36V24M24 50q16 4 18-12" /><path d="M24 42q-8-2-8-10" /></>}
        {motif === 1 && <path d="M12 38q8-14 24-12 10 1 14 8l4 2-3 6h-8l-2 10h-5l-1-9H24l-2 9h-5l1-10q-6 0-6-4Z" fill="#fdba74" />}
        {motif === 2 && <><circle cx="32" cy="32" r="10" fill="#facc15"/><path d="M32 10v7M32 47v7M10 32h7M47 32h7M17 17l5 5M42 42l5 5M47 17l-5 5M22 42l-5 5"/></>}
        {motif === 3 && <path d="M18 52L44 18M44 18l6-8-2 12-10 2M24 42l-6 8M30 36l-8 4" />}
        {motif === 4 && <path d="M32 10q12 14 6 26-3 7-6 7t-6-7q-6-12 6-26ZM20 52h24M24 46l16 8M40 46L24 54" fill="#fb923c" />}
        {motif === 5 && <path d="M12 54V34q20-24 40 0v20M22 54V38q10-10 20 0v16" fill="#d6d3d1" />}
        {motif === 6 && <path d="M16 44q10-16 26-14l8-10M50 20l4-8M46 24l10-4M24 38l-4 14M42 38l4 14" />}
        {motif === 7 && <path d="M14 40q12-18 30-14l8-8M24 36l-6 16M42 34l6 16M18 28q-6 8-2 16" />}
        {motif === 8 && <><circle cx="32" cy="34" r="15" fill="#d6d3d1"/><circle cx="26" cy="30" r="2" fill={dark}/><circle cx="38" cy="30" r="2" fill={dark}/><path d="M20 20l-5-8M44 20l5-8M27 43q5 3 10 0"/></>}
        {motif === 9 && <path d="M14 46q18-6 14-18t18-12M46 16l6-6M46 16l8 2" />}
        {motif === 10 && <path d="M12 34q14-14 30-6l10-8-2 12 2 12-10-8q-16 8-30-2Z" fill="#7dd3fc" />}
        {motif === 11 && <path d="M16 42q16-24 34-22-4 12-16 16 10 2 12 10-16 4-30-4Z" fill="#a7f3d0" />}
        {motif === 12 && <path d="M32 54V30M32 36q-14-2-16-16 12 0 16 10 4-10 16-10-2 14-16 16Z" fill="#86efac" />}
        {motif === 13 && <path d="M10 52L30 18l10 16 6-8 8 26Z" fill="#e7e5e4" />}
      </g>
      {Array.from({ length: 1 + (idx % 4) }).map((_, i) => <circle key={i} cx={20 + i * 8} cy="57" r="1.9" fill={red} />)}
    </svg>
  );
}


export function ElvishGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const v = idx % 7, h = Math.floor(idx / 7) % 6;
  const ink = "#14532d", silver = "#64748b", leaf = "#16a34a";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Simbolo elfico SpaceSignals " + char} style={{ display: "block" }}>
      <path d="M32 3q24 10 27 29-3 19-27 29Q8 51 5 32 8 13 32 3Z" fill={active ? "#bbf7d0" : "#ecfdf5"} stroke={leaf} strokeWidth="2.2" />
      <g stroke={ink} strokeWidth="2.6" strokeLinecap="round" fill="none">
        <path d={"M" + (18 + v) + " 52 Q" + (24 + h * 3) + " 30 " + (38 + (idx % 4) * 2) + " 14"} />
        <path d={"M" + (24 + v) + " 38 Q36 " + (30 + h * 2) + " 48 " + (34 + (idx % 5))} stroke={silver} strokeWidth="2.1" />
        {idx % 2 === 0 && <path d="M22 24q10-8 20 0-8 8-20 0Z" fill="#a7f3d0" stroke={leaf} strokeWidth="1.8" />}
        {idx % 3 === 0 && <path d="M18 46q14 8 28-2" stroke={leaf} strokeWidth="2" />}
        {idx % 4 === 1 && <circle cx={26 + (idx % 5) * 4} cy="20" r="3.4" fill="#fef9c3" stroke="#ca8a04" strokeWidth="1.6" />}
      </g>
      {Array.from({ length: 1 + (idx % 4) }).map((_, i) => <circle key={i} cx={22 + i * 7} cy="56" r="1.7" fill={leaf} />)}
    </svg>
  );
}

export function RunicGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const v = idx % 6, h = Math.floor(idx / 6) % 7;
  const ink = "#1c1917", cut = "#f5f5f4";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Runa SpaceSignals " + char} style={{ display: "block" }}>
      <path d="M12 6h40l6 14-4 38H12L6 20Z" fill={active ? "#d6d3d1" : "#e7e5e4"} stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M14 14h36M12 50h40" stroke="#a8a29e" strokeWidth="1.4" strokeDasharray="3 4" />
      <g stroke={ink} strokeWidth="4" strokeLinecap="square" fill="none">
        <path d={"M" + (24 + v * 2) + " 14 V50"} />
        <path d={"M" + (24 + v * 2) + " " + (20 + h * 2) + " L" + (42 - (idx % 4)) + " " + (30 + (idx % 5) * 2)} />
        {idx % 2 === 0 && <path d={"M" + (24 + v * 2) + " 42 L42 " + (34 + (idx % 4) * 3)} />}
        {idx % 3 === 0 && <path d="M18 50 L46 14" strokeWidth="2.6" />}
        {idx % 4 === 1 && <path d="M18 20h12M34 46h12" strokeWidth="2.6" />}
      </g>
      <path d="M16 56h32" stroke={cut} strokeWidth="2" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

export function RomanGlyph({ char, size = 44, active = false }) {
  const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
  const motif = idx % 10;
  const ink = "#44403c", gold = "#b45309", red = "#991b1b";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={"Capitale romana SpaceSignals " + char} style={{ display: "block" }}>
      <rect x="5" y="5" width="54" height="54" rx="4" fill={active ? "#fde68a" : "#fef3c7"} stroke={ink} strokeWidth="2.6" />
      <path d="M10 12h44M10 52h44" stroke={gold} strokeWidth="2" />
      <g stroke={ink} strokeWidth="3.4" strokeLinecap="square" strokeLinejoin="miter" fill="none">
        {motif === 0 && <path d="M18 48 L32 16 L46 48 M24 36h16" />}
        {motif === 1 && <path d="M22 16v32M22 16h14q10 8 0 16H22M22 32h16q10 8 0 16H22" />}
        {motif === 2 && <path d="M46 22q-14-10-24 2-8 14 4 22 10 6 20-2" />}
        {motif === 3 && <path d="M22 16v32M22 16h12q14 6 12 16t-12 16H22" />}
        {motif === 4 && <path d="M44 16H22v32h22M22 32h18" />}
        {motif === 5 && <path d="M44 16H22v32" />}
        {motif === 6 && <path d="M46 24q-12-10-22 0-8 12 2 20 10 6 20-2V34H34" />}
        {motif === 7 && <path d="M20 16v32M44 16v32M20 32h24" />}
        {motif === 8 && <path d="M32 16v32M20 16h24M20 48h24" />}
        {motif === 9 && <path d="M18 16l14 20 14-20M32 36v12" />}
      </g>
      {Array.from({ length: 1 + (idx % 4) }).map((_, i) => <rect key={i} x={20 + i * 7} y="55" width="4" height="2.4" fill={red} />)}
    </svg>
  );
}

export function SymbolGlyph({ alphabet = "alien", char, size = 44, active = false }) {
  if (alphabet === "egyptian") return <EgyptianGlyph char={char} size={size} active={active} />;
  if (alphabet === "maya") return <MayaGlyph char={char} size={size} active={active} />;
  if (alphabet === "aramaic") return <AramaicGlyph char={char} size={size} active={active} />;
  if (alphabet === "primitive") return <PrimitiveGlyph char={char} size={size} active={active} />;
  if (alphabet === "elvish") return <ElvishGlyph char={char} size={size} active={active} />;
  if (alphabet === "runic") return <RunicGlyph char={char} size={size} active={active} />;
  if (alphabet === "roman") return <RomanGlyph char={char} size={size} active={active} />;
  return <AlienGlyph char={char} size={size} active={active} />;
}

export function SymbolTextPreview({ text, size = 38, alphabet = "alien" }) {
  const cfg = getSymbolAlphabet(alphabet);
  const clean = normalizeAlienText(text);
  if (!clean) return <p className="text-xs text-cyan-100/60">Scrivi un messaggio: i simboli appariranno qui.</p>;
  return <div className="flex flex-wrap items-center gap-1.5" aria-label={"Messaggio " + cfg.label + ": " + clean}>
    {Array.from(clean).map((ch, i) => ch === " "
      ? <span key={i} className="w-4" />
      : <span key={i} className="animate-pulse" title={ch + " · " + cfg.names[ALIEN_CHARS.indexOf(ch)]}><SymbolGlyph alphabet={alphabet} char={ch} size={size} /></span>)}
  </div>;
}
export function AlienTextPreview({ text, size = 38 }) { return <SymbolTextPreview text={text} size={size} alphabet="alien" />; }

export function SymbolMessage({ body, metadata }) {
  const [translated, setTranslated] = useState(false);
  const plain = decodeAlienText(body);
  const alphabet = detectSymbolAlphabet(body, metadata);
  const cfg = getSymbolAlphabet(alphabet);
  return <div className="rounded-2xl border border-cyan-300/40 bg-[#07111f] p-3 text-cyan-50">
    <div className="mb-2 text-[10px] font-black tracking-widest text-cyan-200">{cfg.messageTitle}</div>
    <SymbolTextPreview text={plain} size={34} alphabet={alphabet} />
    {translated && <p className="mt-3 rounded-xl bg-cyan-950/80 p-3 text-sm font-bold text-white">{plain || "Segnale non leggibile"}</p>}
    <button type="button" onClick={() => setTranslated(v => !v)} className="mt-3 rounded-full bg-cyan-300 px-4 py-2 text-xs font-black text-slate-950">
      {translated ? "Nascondi traduzione" : "Traduci"}
    </button>
    <div className="mt-2 text-[10px] font-semibold text-cyan-100/60">{cfg.title} · SpaceSignals by RiverSpend</div>
  </div>;
}

export function AlienMessage({ body, metadata }) { return <SymbolMessage body={body} metadata={metadata} />; }

export default function SignalsAlienAlphabet({ onSendAlien, canSend = false }) {
  const [alphabet, setAlphabet] = useState("alien");
  const cfg = getSymbolAlphabet(alphabet);
  const [text, setText] = useState("Ciao Maurizio");
  const [selected, setSelected] = useState("A");
  const [favorites, setFavorites] = useState([]);
  const [notice, setNotice] = useState("");
  const clean = useMemo(() => normalizeAlienText(text), [text]);

  useEffect(() => {
    try { setFavorites(JSON.parse(window.localStorage.getItem("signals-symbol-favorites-" + alphabet + "-v1") || "[]")); } catch {}
  }, [alphabet]);
  const saveFavorites = next => {
    setFavorites(next);
    try { window.localStorage.setItem("signals-symbol-favorites-" + alphabet + "-v1", JSON.stringify(next)); } catch {}
  };
  const playTone = char => {
    setSelected(char);
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const idx = Math.max(0, ALIEN_CHARS.indexOf(char));
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = (alphabet === "egyptian" ? 300 : alphabet === "maya" ? 240 : alphabet === "aramaic" ? 200 : alphabet === "primitive" ? 150 : alphabet === "elvish" ? 520 : alphabet === "runic" ? 180 : alphabet === "roman" ? 260 : 420) + idx * 15;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.42);
      osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.45);
      osc.onended = () => ctx.close?.();
    } catch {}
  };
  const copyAlien = async () => {
    try { await navigator.clipboard.writeText(encodeSymbolText(clean, alphabet)); setNotice("Messaggio " + cfg.label + " copiato."); }
    catch { setNotice("Copia non riuscita su questo browser."); }
  };

  return <div className="space-y-4">
    <div className="rounded-2xl border border-cyan-300/40 bg-[radial-gradient(circle_at_top,#164e63,#07111f_65%)] p-4">
      <div className="text-4xl">👽 𓂀 🌀 𐡀 🖐️ 🌿 🪨 🏛️</div>
      <h4 className="mt-2 text-lg font-black text-cyan-100">Alfabeti Antichi SpaceSignals</h4>
      <p className="mt-1 text-xs leading-relaxed text-cyan-50/75">{cfg.note} Scrivi in italiano, esempio «ciao Maurizio»: diventa simboli lettera per lettera. Invia nella chat aperta e chi riceve tocca «Traduci».</p>
      <div className="mt-3 grid grid-cols-3 gap-2" role="tablist" aria-label="Scegli alfabeto">
        {Object.values(SYMBOL_ALPHABETS).map(item => <button key={item.id} type="button" role="tab" aria-selected={alphabet === item.id} onClick={() => { setAlphabet(item.id); setNotice(""); }} className={"rounded-xl border px-2 py-2.5 text-sm font-black " + (alphabet === item.id ? "border-amber-200 bg-amber-300 text-slate-950" : "border-cyan-200/40 bg-cyan-950/70 text-cyan-50")}>{item.icon} {item.label}</button>)}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {cfg.phrases.map(phrase => <button key={phrase} type="button" onClick={() => setText(phrase)} className="rounded-full border border-cyan-200/40 bg-cyan-950/70 px-3 py-1.5 text-xs font-bold text-cyan-50">{phrase}</button>)}
      </div>
    </div>

    <div className="rounded-2xl border border-cyan-300/30 bg-[#07111f] p-4">
      <label className="text-xs font-black tracking-widest text-cyan-200">TRADUTTORE · ITALIANO → {cfg.label.toUpperCase()}</label>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={3} maxLength={280} placeholder="Scrivi in italiano, esempio: ciao Maurizio" className="mt-2 w-full rounded-xl border border-cyan-300/30 bg-slate-950 p-3 text-sm text-white placeholder:text-cyan-100/40" />
      <div className="mt-3 rounded-xl bg-black/30 p-3"><SymbolTextPreview text={clean} alphabet={alphabet} /></div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!clean} onClick={copyAlien} className="rounded-xl border border-cyan-200/50 px-4 py-2.5 text-sm font-black text-cyan-50 disabled:opacity-40">Copia simboli</button>
        <button type="button" disabled={!clean || !canSend} onClick={() => onSendAlien?.(clean, alphabet)} className="rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-black text-slate-950 disabled:opacity-40">{cfg.icon} Invia in chat</button>
        <button type="button" disabled={!clean} onClick={() => saveFavorites(Array.from(new Set([clean, ...favorites])).slice(0, 12))} className="rounded-xl border border-amber-200/50 px-4 py-2.5 text-sm font-black text-amber-100 disabled:opacity-40">⭐ Preferito</button>
      </div>
      {!canSend && <p className="mt-2 text-[11px] text-amber-200">Apri prima una chat SpaceSignals per inviare il messaggio in simboli. Puoi comunque tradurre e copiarlo.</p>}
      {notice && <p role="status" className="mt-2 text-xs font-bold text-emerald-200">{notice}</p>}
      {favorites.length > 0 && <div className="mt-4"><div className="text-[10px] font-black tracking-widest text-amber-200">FRASI PREFERITE</div><div className="mt-2 flex flex-wrap gap-2">{favorites.map(f => <button key={f} type="button" onClick={() => setText(f)} className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-slate-950">⭐ {f}</button>)}</div></div>}
    </div>

    <div className="rounded-2xl border border-cyan-300/30 bg-[#07111f] p-4">
      <div className="flex items-center justify-between gap-3">
        <div><div className="text-[10px] font-black tracking-widest text-cyan-200">TABELLA DEI SEGNALI</div><div className="mt-1 text-sm font-black text-white">{selected} · {cfg.names[ALIEN_CHARS.indexOf(selected)]}</div></div>
        <SymbolGlyph alphabet={alphabet} char={selected} size={58} active />
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-7">
        {Array.from(ALIEN_CHARS).map((ch, i) => (
          <button key={ch} type="button" onClick={() => { playTone(ch); setText(v => (normalizeAlienText(v) + ch).slice(0, 280)); }} className={"rounded-xl border p-1.5 text-center " + (selected === ch ? "border-cyan-200 bg-cyan-900" : "border-white/10 bg-black/25")} aria-label={"Simbolo " + ch + " " + cfg.names[i]}>
            <span className="flex justify-center"><SymbolGlyph alphabet={alphabet} char={ch} size={38} active={selected === ch} /></span>
            <span className="mt-1 block text-[10px] font-black text-cyan-50">{ch}</span>
            <span className="block truncate text-[8px] text-cyan-100/55">{cfg.names[i]}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-[10px] font-bold tracking-widest text-cyan-100/50">{cfg.title.toUpperCase()} · SPACESIGNALS BY RIVERSPEND</p>
    </div>
  </div>;
}
