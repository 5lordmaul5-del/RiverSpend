import { useEffect, useState } from "react";

// AREA51 · GPS, cartografia topografica e ricognizione civile SpaceSignals.
// Privacy: la posizione si legge solo dopo il tocco dell'utente e il consenso
// del browser; non viene mai inviata automaticamente. Le coordinate partono
// in chat solo se l'utente tocca "Invia coordinate in chat".
// Disegni SVG originali in codice, nessuna immagine altrui.

function cardinalName(degrees) {
  return ["Nord", "Nord-Est", "Est", "Sud-Est", "Sud", "Sud-Ovest", "Ovest", "Nord-Ovest"][Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

export function formatDms(value, isLat) {
  const hemi = isLat ? (value >= 0 ? "N" : "S") : (value >= 0 ? "E" : "O");
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  return deg + "° " + min + "' " + sec + '" ' + hemi;
}

// Conversione UTM WGS84 (serie di Transversa di Mercatore).
// Valore da telefono: utile per comunicare la posizione, non sostituisce
// rilievo topografico professionale di geometri/architetti.
export function latLonToUtm(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -80 || lat > 84) return null;
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const zone = Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
  const lon0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
  const phi = lat * Math.PI / 180, lam = lon * Math.PI / 180;
  const sinPhi = Math.sin(phi), cosPhi = Math.cos(phi), tanPhi = Math.tan(phi);
  const N = a / Math.sqrt(1 - e2 * sinPhi * sinPhi);
  const T = tanPhi * tanPhi, C = ep2 * cosPhi * cosPhi, A = cosPhi * (lam - lon0);
  const M = a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * phi
    - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
    + (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi)
    - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
  let x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let y = k0 * (M + N * tanPhi * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) y += 10000000;
  const bands = "CDEFGHJKLMNPQRSTUVWX";
  const band = bands[Math.min(bands.length - 1, Math.max(0, Math.floor((lat + 80) / 8)))];
  return { zone, band, easting: Math.round(x), northing: Math.round(y) };
}

function TopoArt() {
  return <svg viewBox="0 0 320 190" className="w-full rounded-xl" role="img" aria-label="Disegno originale: curve di livello di una collina con cima, valle, fiume e nord">
    <rect width="320" height="190" fill="#e8e3c8" />
    {[78, 62, 47, 33, 20].map((r, i) => <ellipse key={r} cx="118" cy="92" rx={r * 1.35} ry={r} fill="none" stroke="#8a6d3b" strokeWidth={i === 0 ? 2.4 : 1.4} />)}
    <path d="M118 92 L196 40" stroke="#b91c1c" strokeWidth="2" strokeDasharray="5 4" />
    <circle cx="118" cy="92" r="4" fill="#b91c1c" /><text x="104" y="82" fontSize="11" fontWeight="bold" fill="#7c2d12">▲ 1.250 m</text>
    <path d="M0 168 C70 150 120 178 185 158 C235 143 280 160 320 148" fill="none" stroke="#2563eb" strokeWidth="5" strokeLinecap="round" />
    <text x="232" y="140" fontSize="11" fill="#1d4ed8">fiume → valle</text>
    <path d="M20 30 C80 55 150 25 310 60" fill="none" stroke="#57534e" strokeWidth="3" strokeDasharray="9 5" />
    <text x="24" y="24" fontSize="11" fill="#44403c">sentiero</text>
    <g transform="translate(292,34)"><circle r="17" fill="#fffbeb" stroke="#92400e" /><path d="M0 -14 L5 4 L0 0 L-5 4 Z" fill="#b91c1c" /><text y="-20" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#b91c1c">N</text></g>
    <g transform="translate(18,176)"><rect width="42" height="6" fill="#111827" /><rect x="42" width="42" height="6" fill="#fff" stroke="#111827" /><text y="-4" fontSize="9" fill="#111827">0</text><text x="38" y="-4" fontSize="9" fill="#111827">500 m</text><text x="76" y="-4" fontSize="9" fill="#111827">1 km</text></g>
  </svg>;
}

function StarsArt() {
  return <svg viewBox="0 0 320 170" className="w-full rounded-xl" role="img" aria-label="Disegno originale: Grande Carro, Stella Polare e Croce del Sud">
    <rect width="320" height="170" fill="#0b1226" />
    {[[30,30],[70,18],[150,26],[210,16],[280,40],[45,80],[300,90],[190,60]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="1.8" fill="#fef9c3" />)}
    <polyline points="35,105 62,92 88,98 108,82 128,88 128,112 104,116 108,82" fill="none" stroke="#93c5fd" strokeWidth="2" />
    <circle cx="168" cy="52" r="5" fill="#fde68a" /><path d="M128 88 L168 52" stroke="#fde68a" strokeDasharray="4 4" />
    <text x="150" y="38" fontSize="11" fontWeight="bold" fill="#fde68a">★ Stella Polare = Nord</text>
    <text x="28" y="140" fontSize="11" fill="#bfdbfe">Grande Carro: le 2 stelle del bordo puntano alla Polare</text>
    <g stroke="#fca5a5" strokeWidth="2"><path d="M268 96 L268 138 M250 112 L286 112" /></g>
    <text x="222" y="156" fontSize="11" fill="#fecaca">Croce del Sud: prolunga l'asse lungo = Sud</text>
  </svg>;
}

const reconCards = [
  { icon: "⛰️", title: "Alta montagna", points: ["Creste e valli: i fiumi scendono sempre verso valle e abitati, ma gole e cascate possono bloccare: non scendere alla cieca.", "Segui sentieri, ometti di pietra e segnavia; segna l'ultimo punto certo e torna indietro se perdi il percorso.", "Cambia tempo in fretta: vento, nebbia e freddo. Se non vedi i riferimenti, fermati, riparati e chiama il 112.", "Riferimenti utili: cima, passo, rifugio, lago, strada. Fotografa il panorama e annota direzione e ora."] },
  { icon: "🏜️", title: "Deserto", points: ["Dune e vento: le creste delle dune seguono i venti dominanti, ma cambiano: usale solo come indizio, mai come bussola.", "Sole e ombra sono i riferimenti migliori di giorno, stelle di notte. Viaggia nelle ore fresche, conserva acqua e sali.", "Cerca tracce di acqua: vegetazione verde, uccelli all'alba/tramonto, letti di fiume asciutti (attenzione alle piene improvvise).", "Lascia segni visibili del passaggio e resta vicino al veicolo se sei in panne: è più facile da trovare di una persona."] },
  { icon: "🌲", title: "Foresta", points: ["Fiumi e torrenti portano a valle; sentieri, radure e rumori di strada aiutano, ma verifica sempre con bussola/GPS.", "Suoni: acqua che scorre, campane, traffico lontano. Fermati in silenzio e ascolta da più punti.", "Muschio, formicai e rami non sono bussole affidabili: solo indizi deboli da incrociare con sole e riferimenti veri.", "Segna il percorso con segni rimovibili e torna all'ultimo punto certo se il bosco si chiude."] },
  { icon: "🤿", title: "Sott'acqua — solo sicurezza", points: ["Mai apnea o immersione da solo, mai senza brevetto, compagno e piano di immersione. In emergenza chiama il 112.", "In superficie: boa di segnalazione, punti di riferimento a riva allineati (due oggetti in linea = rotta), corrente e vento.", "Sott'acqua si orienta solo con bussola subacquea certificata e formazione: SpaceSignals non sostituisce corso e strumenti.", "Se perdi orientamento in superficie: galleggia, segnala con fischietto/specchio, non nuotare contro corrente forte."] },
];

const checklistItems = [
  "GPS provato con consenso e precisione letta", "Coordinate copiate in decimali e DMS", "UTM annotato con zona e fascia",
  "Carta orientata col nord vero della carta", "Scala e legenda controllate", "Declinazione magnetica letta sulla carta",
  "Ultimo punto certo segnato", "Punti di riferimento fotografati/annotati", "Acqua, luce e batteria di riserva",
  "Qualcuno sa dove vado e quando torno", "112 memorizzato e telefono carico",
];

export default function SignalsGeoRecon({ mode = "gps", canSend = false, onSendCoordinates }) {
  const [coords, setCoords] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [done, setDone] = useState({});

  useEffect(() => {
    try { setDone(JSON.parse(window.localStorage.getItem("signals-area51-geo-checklist-v1") || "{}")); } catch {}
  }, []);
  const toggle = item => {
    const next = { ...done, [item]: !done[item] };
    setDone(next);
    try { window.localStorage.setItem("signals-area51-geo-checklist-v1", JSON.stringify(next)); } catch {}
  };

  const requestGps = () => {
    setError(""); setStatus("Richiesta GPS in corso: consenti la posizione solo se vuoi vederla tu, ora.");
    if (!navigator.geolocation) { setError("GPS non disponibile in questo browser."); return; }
    navigator.geolocation.getCurrentPosition(
      p => {
        setCoords({
          lat: p.coords.latitude, lon: p.coords.longitude,
          accuracy: Math.round(p.coords.accuracy),
          altitude: p.coords.altitude == null ? null : Math.round(p.coords.altitude),
          altitudeAccuracy: p.coords.altitudeAccuracy == null ? null : Math.round(p.coords.altitudeAccuracy),
          speed: p.coords.speed == null || !Number.isFinite(p.coords.speed) ? null : Math.round(p.coords.speed * 3.6),
          heading: p.coords.heading == null || !Number.isFinite(p.coords.heading) ? null : Math.round(p.coords.heading),
          at: new Date(p.timestamp || Date.now()),
        });
        setStatus("Posizione letta sul telefono. Non è stata inviata a nessuno.");
      },
      e => { setStatus(""); setError(e.code === 1 ? "Permesso posizione negato: abilitalo nelle impostazioni del sito solo se vuoi usare il GPS." : (e.message || "Posizione non disponibile: prova all'aperto, lontano da edifici.")); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
  };

  const utm = coords ? latLonToUtm(coords.lat, coords.lon) : null;
  const coordText = coords ? [
    "📍 Coordinate SpaceSignals AREA51",
    "Decimali WGS84: " + coords.lat.toFixed(6) + ", " + coords.lon.toFixed(6),
    "DMS: " + formatDms(coords.lat, true) + " · " + formatDms(coords.lon, false),
    utm ? "UTM WGS84 (approssimato da telefono): " + utm.zone + utm.band + " E " + utm.easting + " N " + utm.northing : null,
    coords.altitude != null ? "Altitudine: circa " + coords.altitude + " m" : null,
    "Precisione stimata: ±" + coords.accuracy + " m · " + coords.at.toLocaleString("it-IT"),
    "Mappa: https://www.openstreetmap.org/?mlat=" + coords.lat + "&mlon=" + coords.lon + "#map=15/" + coords.lat + "/" + coords.lon,
  ].filter(Boolean).join("\n") : "";

  const gpsPanel = <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-5">
    <h4 className="font-black text-amber-200">🛰️ GPS & coordinate da geometri</h4>
    <p className="mt-2 text-sm leading-relaxed text-emerald-50/85">La posizione si legge <b>solo dopo il tuo tocco</b> e il consenso del browser. Resta su questa schermata: <b>mai invio automatico</b>. Parte in chat solo se tocchi «Invia coordinate in chat».</p>
    <button type="button" onClick={requestGps} className="mt-4 rounded-xl border-2 border-amber-300 bg-[#d4b34f] px-4 py-3 text-sm font-black text-slate-950">📍 Rileva la mia posizione</button>
    {status && <p role="status" className="mt-3 text-xs font-bold text-sky-200">{status}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    {coords && <div className="mt-4 space-y-2 rounded-xl bg-[#263b2a] p-4 text-sm text-emerald-50">
      <div>Latitudine: <b>{coords.lat.toFixed(6)}</b> · Longitudine: <b>{coords.lon.toFixed(6)}</b></div>
      <div>Gradi/minuti/secondi: <b>{formatDms(coords.lat, true)} · {formatDms(coords.lon, false)}</b></div>
      {utm && <div>UTM WGS84: <b>{utm.zone}{utm.band} · Est {utm.easting} · Nord {utm.northing}</b> <span className="text-[11px] text-emerald-50/65">(approssimato da telefono, non rilievo professionale)</span></div>}
      <div>Precisione stimata: <b>±{coords.accuracy} m</b>{coords.altitude != null ? <> · Altitudine: <b>circa {coords.altitude} m</b>{coords.altitudeAccuracy != null ? " (±" + coords.altitudeAccuracy + " m)" : ""}</> : " · Altitudine non fornita dal telefono"}</div>
      <div>{coords.speed != null ? <>Velocità: <b>{coords.speed} km/h</b></> : "Velocità non fornita"}{coords.heading != null ? <> · Direzione movimento: <b>{coords.heading}° {cardinalName(coords.heading)}</b></> : " · Direzione disponibile solo in movimento"}</div>
      <div className="text-xs text-emerald-50/70">Rilevata: {coords.at.toLocaleString("it-IT")}</div>
      <div className="flex flex-wrap gap-2 pt-2">
        <button type="button" onClick={() => { navigator.clipboard?.writeText(coordText); setStatus("Coordinate copiate: incollale dove vuoi tu."); }} className="rounded-xl border border-amber-300/60 px-4 py-2.5 text-sm font-black text-amber-100">📋 Copia coordinate</button>
        <button type="button" disabled={!canSend} onClick={() => onSendCoordinates?.(coordText)} className="rounded-xl bg-[#d4b34f] px-4 py-2.5 text-sm font-black text-slate-950 disabled:opacity-40">💬 Invia coordinate in chat</button>
        <a className="rounded-xl border border-white/30 px-4 py-2.5 text-sm font-black text-white" href={"https://www.openstreetmap.org/?mlat=" + coords.lat + "&mlon=" + coords.lon + "#map=15/" + coords.lat + "/" + coords.lon} target="_blank" rel="noreferrer">Apri mappa ↗</a>
      </div>
      {!canSend && <p className="text-[11px] text-emerald-50/65">Per inviare in chat apri prima una conversazione SpaceSignals, poi torna in AREA51.</p>}
    </div>}
  </div>;

  const topoPanel = <div className="space-y-4">
    <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4">
      <h4 className="font-black text-amber-200">🗺️ Leggere una carta topografica</h4>
      <div className="mt-3"><TopoArt /></div>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-emerald-50/85">
        <li><b>Curve di livello:</b> uniscono punti alla stessa altitudine. Vicine = pendio ripido; lontane = pendio dolce. Anelli chiusi = cima o depressione: leggi le quote.</li>
        <li><b>Scala:</b> 1:25.000 significa 1 cm sulla carta = 250 m veri. Usa la barra grafica, resta giusta anche ingrandendo la foto.</li>
        <li><b>Legenda:</b> simboli di sentieri, rifugi, sorgenti, linee elettriche, confini. Ogni carta ha la sua: leggila prima di partire.</li>
        <li><b>Nord:</b> freccia del nord geografico, nord magnetico e nord del reticolo possono differire. La <b>declinazione</b> stampata sulla carta dice di quanti gradi correggere la bussola.</li>
        <li><b>Orientare la carta:</b> appoggia la bussola sulla carta e ruota la carta finché il nord della carta punta al nord vero: ora carta e territorio coincidono.</li>
        <li><b>Coordinate:</b> reticolo UTM ai bordi per Est/Nord in metri, come geometri e architetti; latitudine/longitudine ai margini per GPS.</li>
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href="https://opentopomap.org/" target="_blank" rel="noreferrer" className="rounded-xl bg-[#d4b34f] px-4 py-3 text-sm font-black text-slate-950">Curve di livello OpenTopoMap ↗</a>
        <a href="https://www.openstreetmap.org/" target="_blank" rel="noreferrer" className="rounded-xl border border-amber-300/60 px-4 py-3 text-sm font-black text-amber-100">OpenStreetMap ↗</a>
      </div>
      <p className="mt-3 text-[11px] text-emerald-50/60">Mappe online richiedono connessione e non sostituiscono carte ufficiali, bussola e preparazione. Scarica l'area prima di partire.</p>
    </div>
  </div>;

  const reconPanel = <div className="space-y-4">
    <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4">
      <h4 className="font-black text-amber-200">🔭 Ricognizione civile: punti intorno a te</h4>
      <p className="mt-2 text-xs leading-relaxed text-emerald-50/85">Prima di muoverti: segna <b>ultimo punto certo</b>, direzione, ora e tre riferimenti (cima, fiume, strada, edificio). Se perdi i riferimenti, torna all'ultimo punto certo invece di improvvisare. In pericolo chiama il <b>112</b> e dai le coordinate GPS qui sopra.</p>
      <div className="mt-3"><StarsArt /></div>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-emerald-50/85">
        <li><b>Stella Polare:</b> prolunga le due stelle del bordo del Grande Carro: arrivi alla Polare, che indica circa il Nord (emisfero nord).</li>
        <li><b>Croce del Sud:</b> prolunga l'asse lungo della croce di circa 4,5 volte: punti circa al Sud (emisfero sud).</li>
        <li><b>Sole e ombra:</b> pianta un bastone, segna la punta dell'ombra, aspetta 15 minuti e segna di nuovo: la linea tra i segni va circa Ovest→Est in Italia.</li>
        <li>Stelle e sole danno direzioni approssimate: incrociale sempre con carta, bussola e riferimenti sul terreno.</li>
      </ul>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {reconCards.map(card => <div key={card.title} className="rounded-2xl border border-amber-300/30 bg-[#263b2a] p-4">
        <h5 className="font-black text-amber-200">{card.icon} {card.title}</h5>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-emerald-50/85">
          {card.points.map(point => <li key={point}>{point}</li>)}
        </ul>
      </div>)}
    </div>
  </div>;

  const checklist = <div className="rounded-2xl border border-amber-300/30 bg-[#101810] p-4">
    <h4 className="font-black text-amber-200">✅ Checklist GPS & carta</h4>
    <div className="mt-3 space-y-2">
      {checklistItems.map(item => <label key={item} className="flex cursor-pointer items-start gap-2 text-xs text-emerald-50/90">
        <input type="checkbox" checked={Boolean(done[item])} onChange={() => toggle(item)} className="mt-0.5 h-4 w-4 accent-amber-400" />
        <span className={done[item] ? "line-through opacity-60" : ""}>{item}</span>
      </label>)}
    </div>
    <p className="mt-3 text-[11px] text-emerald-50/60">Salvata solo su questo telefono. {Object.values(done).filter(Boolean).length}/{checklistItems.length} completate.</p>
  </div>;

  if (mode === "maps") return <div className="space-y-4">{topoPanel}{gpsPanel}{checklist}</div>;
  if (mode === "recon") return <div className="space-y-4">{reconPanel}{gpsPanel}{checklist}</div>;
  return <div className="space-y-4">{gpsPanel}{topoPanel}{checklist}</div>;
}
