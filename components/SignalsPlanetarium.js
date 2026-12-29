import { useEffect, useMemo, useRef, useState } from "react";

// Planetario AREA51 SpaceSignals.
// Privacy: camera, sensori e posizione restano sul telefono. Nessuna immagine,
// coordinata o misura viene inviata al server. La camera e solo uno sfondo:
// nomi e linee arrivano da catalogo locale + ora/posizione/orientamento.

const DEG = Math.PI / 180;
const norm360 = (value) => ((value % 360) + 360) % 360;
const angleDelta = (value) => ((value + 540) % 360) - 180;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Stelle luminose: nome, ascensione retta ore, declinazione gradi,
// magnitudine approssimata, costellazione. Coordinate J2000 arrotondate,
// sufficienti per orientarsi a occhio, non per puntamento telescopico.
const STARS = [
  ["Polaris",2.530,89.264,2.0,"Orsa Minore"],["Kochab",14.845,74.156,2.1,"Orsa Minore"],["Pherkad",15.345,71.834,3.0,"Orsa Minore"],
  ["Dubhe",11.062,61.751,1.8,"Orsa Maggiore"],["Merak",11.031,56.382,2.4,"Orsa Maggiore"],["Phecda",11.897,53.695,2.4,"Orsa Maggiore"],["Megrez",12.257,57.033,3.3,"Orsa Maggiore"],["Alioth",12.901,55.960,1.8,"Orsa Maggiore"],["Mizar",13.399,54.925,2.3,"Orsa Maggiore"],["Alkaid",13.792,49.313,1.9,"Orsa Maggiore"],
  ["Caph",0.153,59.150,2.3,"Cassiopea"],["Schedar",0.675,56.537,2.2,"Cassiopea"],["Gamma Cassiopeiae",0.945,60.717,2.5,"Cassiopea"],["Ruchbah",1.430,60.235,2.7,"Cassiopea"],["Segin",1.907,63.670,3.4,"Cassiopea"],
  ["Betelgeuse",5.919,7.407,0.5,"Orione"],["Bellatrix",5.418,6.350,1.6,"Orione"],["Alnitak",5.679,-1.943,1.9,"Orione"],["Alnilam",5.604,-1.202,1.7,"Orione"],["Mintaka",5.533,-0.299,2.2,"Orione"],["Saiph",5.796,-9.670,2.1,"Orione"],["Rigel",5.242,-8.202,0.1,"Orione"],
  ["Aldebaran",4.599,16.509,0.9,"Toro"],["Elnath",5.438,28.608,1.7,"Toro"],["Alcyone · Pleiadi",3.791,24.105,2.9,"Toro"],
  ["Capella",5.278,45.998,0.1,"Auriga"],["Menkalinan",5.992,44.947,1.9,"Auriga"],["Mahasim",5.988,37.213,2.7,"Auriga"],
  ["Castore",7.577,31.888,1.6,"Gemelli"],["Polluce",7.755,28.026,1.1,"Gemelli"],["Alhena",6.629,16.399,1.9,"Gemelli"],
  ["Procione",7.655,5.225,0.4,"Cane Minore"],["Sirio",6.752,-16.716,-1.5,"Cane Maggiore"],["Adhara",6.977,-28.972,1.5,"Cane Maggiore"],["Wezen",7.140,-26.393,1.8,"Cane Maggiore"],
  ["Regolo",10.139,11.967,1.4,"Leone"],["Algieba",10.332,19.841,2.1,"Leone"],["Zosma",11.235,20.524,2.6,"Leone"],["Denebola",11.817,14.572,2.1,"Leone"],
  ["Arturo",14.261,19.182,0.0,"Boote"],["Muphrid",13.912,18.398,2.7,"Boote"],["Izar",14.750,27.074,2.4,"Boote"],["Seginus",14.534,38.308,3.0,"Boote"],
  ["Spica",13.420,-11.161,1.0,"Vergine"],["Porrima",12.694,-1.449,2.7,"Vergine"],["Vindemiatrix",13.036,10.959,2.9,"Vergine"],
  ["Antares",16.490,-26.432,1.0,"Scorpione"],["Dschubba",16.006,-22.622,2.3,"Scorpione"],["Acrab",16.091,-19.805,2.6,"Scorpione"],["Shaula",17.560,-37.104,1.6,"Scorpione"],["Sargas",17.622,-42.998,1.9,"Scorpione"],
  ["Kaus Australis",18.403,-34.385,1.8,"Sagittario"],["Nunki",18.921,-26.297,2.0,"Sagittario"],["Ascella",19.044,-29.880,2.6,"Sagittario"],["Alnasl",18.096,-30.424,3.0,"Sagittario"],
  ["Vega",18.616,38.784,0.0,"Lira"],["Sheliak",18.835,33.363,3.5,"Lira"],["Sulafat",18.982,32.690,3.2,"Lira"],
  ["Deneb",20.690,45.280,1.3,"Cigno"],["Sadr",20.371,40.257,2.2,"Cigno"],["Albireo",19.512,27.960,3.1,"Cigno"],["Fawaris",19.749,45.131,2.9,"Cigno"],["Aljanah",20.770,33.971,2.5,"Cigno"],
  ["Altair",19.846,8.868,0.8,"Aquila"],["Tarazed",19.770,10.613,2.7,"Aquila"],["Alshain",19.922,6.407,3.7,"Aquila"],
  ["Markab",23.079,15.205,2.5,"Pegaso"],["Scheat",23.062,28.083,2.4,"Pegaso"],["Algenib",0.220,15.184,2.8,"Pegaso"],["Alpheratz",0.139,29.091,2.1,"Andromeda"],["Mirach",1.162,35.621,2.1,"Andromeda"],["Almach",2.065,42.330,2.3,"Andromeda"],
  ["Mirfak",3.405,49.861,1.8,"Perseo"],["Algol",3.136,40.956,2.1,"Perseo"],["Atik",3.902,31.884,2.9,"Perseo"],
  ["Alphard",9.460,-8.659,2.0,"Idra"],["Hamal",2.120,23.462,2.0,"Ariete"],["Sheratan",1.911,20.808,2.6,"Ariete"],
  ["Alphecca",15.578,26.715,2.2,"Corona Boreale"],["Rasalhague",17.588,12.560,2.1,"Ofiuco"],["Kornephoros",16.505,21.490,2.8,"Ercole"],
  ["Fomalhaut",22.961,-29.622,1.2,"Pesce Australe"],["Diphda",0.727,-17.987,2.0,"Balena"],["Menkar",3.038,4.090,2.5,"Balena"],
  ["Canopo",6.399,-52.696,-0.7,"Carena"],["Achernar",1.629,-57.237,0.5,"Eridano"],["Alpha Centauri",14.660,-60.835,0.0,"Centauro"],["Hadar",14.064,-60.373,0.6,"Centauro"],["Acrux",12.443,-63.099,0.8,"Croce del Sud"],["Mimosa",12.795,-59.689,1.3,"Croce del Sud"],["Gacrux",12.519,-57.113,1.6,"Croce del Sud"],["Imai",12.252,-58.749,2.8,"Croce del Sud"]
].map(([name, ra, dec, mag, constellation]) => ({ name, ra, dec, mag, constellation, kind: "stella" }));

const LINES = [
  ["Polaris","Kochab"],["Kochab","Pherkad"],
  ["Dubhe","Merak"],["Merak","Phecda"],["Phecda","Megrez"],["Megrez","Dubhe"],["Megrez","Alioth"],["Alioth","Mizar"],["Mizar","Alkaid"],
  ["Caph","Schedar"],["Schedar","Gamma Cassiopeiae"],["Gamma Cassiopeiae","Ruchbah"],["Ruchbah","Segin"],
  ["Betelgeuse","Bellatrix"],["Betelgeuse","Alnitak"],["Bellatrix","Mintaka"],["Mintaka","Alnilam"],["Alnilam","Alnitak"],["Alnitak","Saiph"],["Mintaka","Rigel"],["Saiph","Rigel"],
  ["Capella","Menkalinan"],["Menkalinan","Mahasim"],["Mahasim","Capella"],
  ["Castore","Polluce"],["Polluce","Alhena"],
  ["Regolo","Algieba"],["Algieba","Zosma"],["Zosma","Denebola"],
  ["Arturo","Muphrid"],["Arturo","Izar"],["Izar","Seginus"],["Seginus","Muphrid"],
  ["Acrab","Dschubba"],["Dschubba","Antares"],["Antares","Shaula"],["Shaula","Sargas"],
  ["Alnasl","Kaus Australis"],["Kaus Australis","Ascella"],["Ascella","Nunki"],["Nunki","Kaus Australis"],
  ["Vega","Sheliak"],["Sheliak","Sulafat"],["Sulafat","Vega"],
  ["Deneb","Sadr"],["Sadr","Albireo"],["Fawaris","Sadr"],["Sadr","Aljanah"],
  ["Tarazed","Altair"],["Altair","Alshain"],
  ["Markab","Scheat"],["Scheat","Alpheratz"],["Alpheratz","Algenib"],["Algenib","Markab"],["Alpheratz","Mirach"],["Mirach","Almach"],
  ["Algol","Mirfak"],["Mirfak","Atik"],
  ["Sirio","Adhara"],["Adhara","Wezen"],
  ["Acrux","Gacrux"],["Mimosa","Imai"]
];

// Elementi orbitali approssimati J2000 e variazioni per secolo (metodo
// didattico tipo NASA/JPL): posizioni utili a occhio, non effemeridi precise.
const PLANETS = [
  ["Mercurio",0.38709927,0.00000037,0.20563593,0.00001906,7.00497902,-0.00594749,252.25032350,149472.67411175,77.45779628,0.16047689,48.33076593,-0.12534081,"#cbd5e1"],
  ["Venere",0.72333566,0.00000390,0.00677672,-0.00004107,3.39467605,-0.00078890,181.97909950,58517.81538729,131.60246718,0.00268329,76.67984255,-0.27769418,"#fde68a"],
  ["Terra",1.00000261,0.00000562,0.01671123,-0.00004392,-0.00001531,-0.01294668,100.46457166,35999.37244981,102.93768193,0.32327364,0,0,"#38bdf8"],
  ["Marte",1.52371034,0.00001847,0.09339410,0.00007882,1.84969142,-0.00813131,-4.55343205,19140.30268499,-23.94362959,0.44441088,49.55953891,-0.29257343,"#fb923c"],
  ["Giove",5.20288700,-0.00011607,0.04838624,-0.00013253,1.30439695,-0.00183714,34.39644051,3034.74612775,14.72847983,0.21252668,100.47390909,0.20469106,"#fbbf24"],
  ["Saturno",9.53667594,-0.00125060,0.05386179,-0.00050991,2.48599187,0.00193609,49.95424423,1222.49362201,92.59887831,-0.41897216,113.66242448,-0.28867794,"#fde68a"],
  ["Urano",19.18916464,-0.00196176,0.04725744,-0.00004397,0.77263783,-0.00242939,313.23810451,428.48202785,170.95427630,0.40805281,74.01692503,0.04240589,"#67e8f9"],
  ["Nettuno",30.06992276,0.00026291,0.00859048,0.00005105,1.77004347,0.00035372,-55.12002969,218.45945325,44.96476227,-0.32241464,131.78422574,-0.00508664,"#60a5fa"]
];

function julianDate(date) { return date.getTime() / 86400000 + 2440587.5; }
function gmstDegrees(date) {
  const jd = julianDate(date);
  const t = (jd - 2451545.0) / 36525;
  return norm360(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * t * t - t * t * t / 38710000);
}
function eclipticToRaDec(lonDeg, latDeg) {
  const lon = lonDeg * DEG, lat = latDeg * DEG, eps = 23.4392911 * DEG;
  const x = Math.cos(lat) * Math.cos(lon);
  const y = Math.cos(eps) * Math.cos(lat) * Math.sin(lon) - Math.sin(eps) * Math.sin(lat);
  const z = Math.sin(eps) * Math.cos(lat) * Math.sin(lon) + Math.sin(lat) * Math.cos(eps);
  return { ra: norm360(Math.atan2(y, x) / DEG) / 15, dec: Math.asin(clamp(z, -1, 1)) / DEG };
}
function heliocentric(row, date) {
  const t = (julianDate(date) - 2451545) / 36525;
  const a = row[1] + row[2] * t;
  const e = row[3] + row[4] * t;
  const inc = (row[5] + row[6] * t) * DEG;
  const meanLon = norm360(row[7] + row[8] * t);
  const peri = row[9] + row[10] * t;
  const node = row[11] + row[12] * t;
  const argPeri = (peri - node) * DEG;
  const nodeRad = node * DEG;
  let meanAnomaly = angleDelta(meanLon - peri) * DEG;
  let eccentricAnomaly = meanAnomaly + e * Math.sin(meanAnomaly);
  for (let i = 0; i < 7; i += 1) {
    eccentricAnomaly -= (eccentricAnomaly - e * Math.sin(eccentricAnomaly) - meanAnomaly) / (1 - e * Math.cos(eccentricAnomaly));
  }
  const xp = a * (Math.cos(eccentricAnomaly) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(eccentricAnomaly);
  const cosNode = Math.cos(nodeRad), sinNode = Math.sin(nodeRad);
  const cosArg = Math.cos(argPeri), sinArg = Math.sin(argPeri);
  const cosInc = Math.cos(inc), sinInc = Math.sin(inc);
  return {
    x: (cosArg * cosNode - sinArg * sinNode * cosInc) * xp + (-sinArg * cosNode - cosArg * sinNode * cosInc) * yp,
    y: (cosArg * sinNode + sinArg * cosNode * cosInc) * xp + (-sinArg * sinNode + cosArg * cosNode * cosInc) * yp,
    z: (sinArg * sinInc) * xp + (cosArg * sinInc) * yp
  };
}
function solarSystemObjects(date) {
  const earth = heliocentric(PLANETS[2], date);
  const objects = [];
  const sunLon = norm360(Math.atan2(-earth.y, -earth.x) / DEG);
  const sunLat = Math.atan2(-earth.z, Math.hypot(earth.x, earth.y)) / DEG;
  objects.push({ name: "Sole", kind: "Sole", constellation: "Sistema solare", mag: -26.7, color: "#facc15", ...eclipticToRaDec(sunLon, sunLat) });
  // Luna: formula geocentrica semplificata, precisione didattica.
  const d = julianDate(date) - 2451545;
  const moonLon = norm360(218.316 + 13.176396 * d + 6.289 * Math.sin((134.963 + 13.064993 * d) * DEG));
  const moonLat = 5.128 * Math.sin((93.272 + 13.229350 * d) * DEG);
  objects.push({ name: "Luna", kind: "Luna", constellation: "Sistema solare", mag: -12.7, color: "#e2e8f0", ...eclipticToRaDec(moonLon, moonLat) });
  for (const row of PLANETS) {
    if (row[0] === "Terra") continue;
    const p = heliocentric(row, date);
    const x = p.x - earth.x, y = p.y - earth.y, z = p.z - earth.z;
    const lon = norm360(Math.atan2(y, x) / DEG);
    const lat = Math.atan2(z, Math.hypot(x, y)) / DEG;
    objects.push({ name: row[0], kind: "pianeta", constellation: "Sistema solare", mag: row[0] === "Venere" ? -4 : row[0] === "Giove" ? -2 : 0.5, color: row[13], ...eclipticToRaDec(lon, lat) });
  }
  return objects;
}
function altAz(object, date, lat, lon) {
  const lst = norm360(gmstDegrees(date) + lon);
  const hourAngle = angleDelta(lst - object.ra * 15) * DEG;
  const dec = object.dec * DEG;
  const latitude = lat * DEG;
  const altitude = Math.asin(clamp(Math.sin(dec) * Math.sin(latitude) + Math.cos(dec) * Math.cos(latitude) * Math.cos(hourAngle), -1, 1)) / DEG;
  const azimuth = norm360(Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(latitude) - Math.tan(dec) * Math.cos(latitude)) / DEG + 180);
  return { ...object, altitude, azimuth };
}
function cardinal(azimuth) {
  return ["Nord","Nord-Est","Est","Sud-Est","Sud","Sud-Ovest","Ovest","Nord-Ovest"][Math.round(norm360(azimuth) / 45) % 8];
}

export default function SignalsPlanetarium() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const dragRef = useRef(null);
  const [now, setNow] = useState(() => new Date());
  const [lat, setLat] = useState(41.9028);
  const [lon, setLon] = useState(12.4964);
  const [place, setPlace] = useState("Roma · posizione manuale predefinita");
  const [centerAz, setCenterAz] = useState(180);
  const [centerAlt, setCenterAlt] = useState(35);
  const [sensorOn, setSensorOn] = useState(false);
  const [sensorStatus, setSensorStatus] = useState("Sensori spenti: trascina la mappa o usa i cursori.");
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStatus, setCameraStatus] = useState("Camera spenta. Se la accendi, resta solo come sfondo sul telefono.");
  const [night, setNight] = useState(false);
  const [showLines, setShowLines] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [calibration, setCalibration] = useState(0);
  const [query, setQuery] = useState("");
  const [selectedName, setSelectedName] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (!sensorOn) return undefined;
    let absoluteSeen = false;
    const screenAngle = () => {
      const angle = window.screen?.orientation?.angle ?? window.orientation ?? 0;
      return Number.isFinite(angle) ? angle : 0;
    };
    const handler = (event) => {
      let heading = null;
      if (event.webkitCompassHeading != null && Number.isFinite(event.webkitCompassHeading)) heading = event.webkitCompassHeading;
      else if (event.absolute === true && event.alpha != null && Number.isFinite(event.alpha)) heading = 360 - event.alpha + screenAngle();
      if (heading == null) {
        if (!absoluteSeen) setSensorStatus("Sensore solo relativo: non invento il nord. Usa mappa manuale e calibrazione.");
        return;
      }
      absoluteSeen = true;
      setCenterAz(norm360(heading + calibration));
      if (event.beta != null && Number.isFinite(event.beta)) setCenterAlt(clamp(event.beta - 90, -10, 90));
      setSensorStatus("Sensori attivi: punta il retro del telefono verso il cielo. Calibra a forma di 8 se i nomi sono spostati.");
    };
    window.addEventListener("deviceorientationabsolute", handler, true);
    window.addEventListener("deviceorientation", handler, true);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handler, true);
      window.removeEventListener("deviceorientation", handler, true);
    };
  }, [sensorOn, calibration]);

  const objects = useMemo(() => [...STARS, ...solarSystemObjects(now)].map((object) => altAz(object, now, lat, lon)), [now, lat, lon]);
  const byName = useMemo(() => new Map(objects.map((object) => [object.name, object])), [objects]);
  const selected = selectedName ? byName.get(selectedName) : null;
  const fovX = 78;
  const fovY = 54;
  const project = (object) => {
    const dx = angleDelta(object.azimuth - centerAz) * Math.cos(centerAlt * DEG);
    const dy = object.altitude - centerAlt;
    return { x: 50 + (dx / fovX) * 100, y: 50 - (dy / fovY) * 100, dx, dy };
  };
  const visible = objects.map((object) => ({ object, point: project(object) }))
    .filter(({ point }) => point.x > -8 && point.x < 108 && point.y > -8 && point.y < 108)
    .sort((a, b) => a.object.mag - b.object.mag);
  const searchResults = query.trim() ? objects.filter((object) => `${object.name} ${object.constellation} ${object.kind}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 12) : [];
  const above = objects.filter((object) => object.altitude > 0 && object.kind !== "Sole").sort((a, b) => a.mag - b.mag).slice(0, 10);

  const activateSensors = async () => {
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        const result = await DeviceOrientationEvent.requestPermission();
        if (result !== "granted") { setSensorStatus("Permesso sensori negato: resta la mappa manuale."); return; }
      }
      setSensorOn(true);
      setSensorStatus("Sensori richiesti: muovi lentamente il telefono a forma di 8, lontano da metallo e calamite.");
    } catch {
      setSensorStatus("Browser ha bloccato i sensori: usa mappa manuale.");
    }
  };
  const requestPosition = () => {
    if (!navigator.geolocation) { setPlace("GPS non disponibile: inserisci latitudine e longitudine a mano."); return; }
    setPlace("Posizione richiesta solo per questo calcolo sul telefono…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(Number(position.coords.latitude.toFixed(4)));
        setLon(Number(position.coords.longitude.toFixed(4)));
        setPlace(`Posizione GPS sul telefono · precisione circa ${Math.round(position.coords.accuracy)} m · non inviata`);
      },
      () => setPlace("Posizione negata o non disponibile: mappa manuale con coordinate inserite sotto."),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }
    );
  };
  const toggleCamera = async () => {
    if (cameraOn) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraOn(false);
      setCameraStatus("Camera spenta.");
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera non disponibile in questo browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => {}); }
      setCameraOn(true);
      setCameraStatus("Camera attiva solo come sfondo locale: nessuna immagine viene salvata o inviata.");
    } catch (error) {
      setCameraStatus(error?.name === "NotAllowedError" ? "Permesso camera negato: puoi usare la mappa senza sfondo." : "Camera non avviata: puoi usare la mappa senza sfondo.");
    }
  };
  const chooseObject = (object) => {
    setSelectedName(object.name);
    setQuery(object.name);
    if (!sensorOn) { setCenterAz(object.azimuth); setCenterAlt(clamp(object.altitude, -5, 90)); }
  };
  const onPointerDown = (event) => { dragRef.current = { x: event.clientX, y: event.clientY, az: centerAz, alt: centerAlt }; event.currentTarget.setPointerCapture?.(event.pointerId); };
  const onPointerMove = (event) => {
    if (!dragRef.current || sensorOn) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setCenterAz(norm360(dragRef.current.az - ((event.clientX - dragRef.current.x) / rect.width) * fovX));
    setCenterAlt(clamp(dragRef.current.alt + ((event.clientY - dragRef.current.y) / rect.height) * fovY, -10, 90));
  };
  const accent = night ? "#f87171" : "#67e8f9";
  const labelColor = night ? "#fecaca" : "#e0f2fe";

  return <div className={`space-y-4 ${night ? "text-red-100" : "text-white"}`}>
    <div className={`rounded-2xl border p-4 ${night ? "border-red-500/50 bg-[#1a0505]" : "border-cyan-300/30 bg-[#07111f]"}`}>
      <h4 className="text-lg font-black">🔭 Planetario SpaceSignals</h4>
      <p className="mt-2 text-xs leading-relaxed opacity-85">Punta il retro del telefono verso il cielo: bussola, inclinazione, ora e posizione allineano catalogo locale, costellazioni e pianeti calcolati sul telefono. <b>La camera non riconosce automaticamente ogni stella</b>: è solo lo sfondo; i nomi arrivano da sensori e catalogo, quindi calibrazione e cielo sereno contano.</p>
      <p className="mt-2 text-xs font-bold text-emerald-200">Privacy: camera, posizione e sensori restano sul telefono. Niente viene inviato o salvato sul server.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={toggleCamera} className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-black text-slate-950">{cameraOn ? "Spegni camera" : "📷 Accendi camera cielo"}</button>
        <button type="button" onClick={() => sensorOn ? setSensorOn(false) : activateSensors()} className="rounded-xl border border-cyan-200/60 px-4 py-3 text-sm font-black">{sensorOn ? "Sensori: spegni" : "🧭 Attiva bussola e inclinazione"}</button>
        <button type="button" onClick={requestPosition} className="rounded-xl border border-emerald-200/60 px-4 py-3 text-sm font-black">📍 Usa mia posizione</button>
        <button type="button" onClick={() => setNight((value) => !value)} className="rounded-xl border border-red-300/60 px-4 py-3 text-sm font-black">{night ? "Modalità notte rossa: attiva" : "🔴 Modalità notte rossa"}</button>
      </div>
      <p role="status" className="mt-3 text-xs leading-relaxed opacity-80">{cameraStatus}<br />{sensorStatus}<br />{place}</p>
    </div>

    <div className="relative overflow-hidden rounded-[24px] border border-cyan-200/40 bg-black shadow-2xl" style={{ aspectRatio: "4 / 5", maxHeight: "72dvh" }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }}>
      <video ref={videoRef} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${cameraOn ? "opacity-80" : "opacity-0"}`} />
      {!cameraOn && <div className="absolute inset-0" style={{ background: night ? "radial-gradient(circle at 50% 35%,#450a0a,#120202 70%)" : "radial-gradient(circle at 50% 35%,#12365d,#020617 72%)" }} />}
      <svg viewBox="0 0 100 125" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" role="img" aria-label={`Cielo verso ${cardinal(centerAz)}, altezza ${Math.round(centerAlt)} gradi`}>
        {showLines && LINES.map(([a, b]) => {
          const first = byName.get(a), second = byName.get(b);
          if (!first || !second) return null;
          const p1 = project(first), p2 = project(second);
          if (Math.abs(p1.dx - p2.dx) > 70 || p1.x < -20 || p1.x > 120 || p2.x < -20 || p2.x > 120 || p1.y < -20 || p1.y > 120 || p2.y < -20 || p2.y > 120) return null;
          return <line key={`${a}-${b}`} x1={p1.x} y1={p1.y * 1.25} x2={p2.x} y2={p2.y * 1.25} stroke={accent} strokeWidth="0.28" strokeOpacity="0.55" />;
        })}
        {visible.map(({ object, point }) => {
          const radius = object.kind === "Sole" || object.kind === "Luna" ? 2.4 : object.kind === "pianeta" ? 1.45 : clamp(1.25 - object.mag * 0.22, 0.35, 1.35);
          const isSelected = object.name === selectedName;
          return <g key={object.name}>
            {isSelected && <circle cx={point.x} cy={point.y * 1.25} r="4.2" fill="none" stroke="#facc15" strokeWidth="0.55" />}
            <circle cx={point.x} cy={point.y * 1.25} r={radius} fill={night ? "#fca5a5" : object.color || "#fff"} stroke="rgba(255,255,255,.75)" strokeWidth="0.12" />
            {showLabels && (object.mag < 1.8 || object.kind !== "stella" || isSelected) && <text x={point.x + radius + 0.8} y={point.y * 1.25 - 0.8} fontSize={object.kind === "stella" ? "2.25" : "2.8"} fontWeight="700" fill={labelColor} stroke="rgba(0,0,0,.75)" strokeWidth="0.28" paintOrder="stroke">{object.name}</text>}
          </g>;
        })}
        <circle cx="50" cy="62.5" r="5" fill="none" stroke={accent} strokeWidth="0.35" strokeOpacity="0.8" />
        <line x1="50" y1="54" x2="50" y2="71" stroke={accent} strokeWidth="0.25" strokeOpacity="0.65" />
        <line x1="42" y1="62.5" x2="58" y2="62.5" stroke={accent} strokeWidth="0.25" strokeOpacity="0.65" />
      </svg>
      <div className="absolute left-3 top-3 rounded-xl bg-black/65 px-3 py-2 text-xs font-black text-white">{cardinal(centerAz)} · {Math.round(centerAz)}° · altezza {Math.round(centerAlt)}°</div>
      <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-black/65 px-3 py-2 text-[11px] leading-relaxed text-white/90">{sensorOn ? "Muovi il telefono lentamente: il cerchio centrale è dove stai puntando." : "Trascina il cielo con il dito oppure cerca un oggetto."} {selected ? `Selezionato: ${selected.name}, ${selected.altitude > 0 ? "sopra" : "sotto"} l'orizzonte a ${Math.round(selected.altitude)}°, verso ${cardinal(selected.azimuth)} ${Math.round(selected.azimuth)}°.` : ""}</div>
    </div>

    <div className={`grid gap-3 rounded-2xl border p-4 sm:grid-cols-2 ${night ? "border-red-500/40 bg-[#1a0505]" : "border-cyan-300/25 bg-[#101810]"}`}>
      <label className="text-xs font-bold">Cerca stella, pianeta o costellazione
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Es. Vega, Giove, Orione…" className="mt-2 w-full rounded-xl border border-white/20 bg-black/30 px-3 py-3 text-sm text-white placeholder:text-white/45" />
      </label>
      <div className="flex flex-wrap content-end gap-2">
        <button type="button" onClick={() => setShowLines((value) => !value)} className="rounded-xl border border-white/25 px-3 py-3 text-xs font-black">Linee {showLines ? "ON" : "OFF"}</button>
        <button type="button" onClick={() => setShowLabels((value) => !value)} className="rounded-xl border border-white/25 px-3 py-3 text-xs font-black">Nomi {showLabels ? "ON" : "OFF"}</button>
        <button type="button" onClick={() => { setNow(new Date()); }} className="rounded-xl border border-white/25 px-3 py-3 text-xs font-black">Aggiorna ora</button>
      </div>
      {searchResults.length > 0 && <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
        {searchResults.map((object) => <button key={object.name} type="button" onClick={() => chooseObject(object)} className="rounded-xl bg-white/10 px-3 py-3 text-left text-xs">
          <b>{object.name}</b> · {object.kind} · {object.constellation}<br />
          <span className="opacity-75">{object.altitude > 0 ? "Sopra orizzonte" : "Sotto orizzonte"} {Math.round(object.altitude)}° · {cardinal(object.azimuth)} {Math.round(object.azimuth)}°</span>
        </button>)}
      </div>}
      <label className="text-xs font-bold">Direzione manuale {Math.round(centerAz)}° {cardinal(centerAz)}
        <input type="range" min="0" max="359" value={Math.round(centerAz)} disabled={sensorOn} onChange={(event) => setCenterAz(Number(event.target.value))} className="mt-2 w-full" />
      </label>
      <label className="text-xs font-bold">Altezza manuale {Math.round(centerAlt)}°
        <input type="range" min="-10" max="90" value={Math.round(centerAlt)} disabled={sensorOn} onChange={(event) => setCenterAlt(Number(event.target.value))} className="mt-2 w-full" />
      </label>
      <label className="text-xs font-bold">Calibrazione bussola {calibration > 0 ? "+" : ""}{calibration}°
        <input type="range" min="-45" max="45" value={calibration} onChange={(event) => setCalibration(Number(event.target.value))} className="mt-2 w-full" />
        <span className="mt-1 block font-normal opacity-70">Se i nomi sono spostati a destra/sinistra, correggi qui dopo il movimento a forma di 8.</span>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-bold">Latitudine<input type="number" step="0.0001" value={lat} onChange={(event) => { setLat(clamp(Number(event.target.value) || 0, -90, 90)); setPlace("Posizione manuale inserita da te · resta sul telefono"); }} className="mt-2 w-full rounded-xl border border-white/20 bg-black/30 px-3 py-3 text-sm text-white" /></label>
        <label className="text-xs font-bold">Longitudine<input type="number" step="0.0001" value={lon} onChange={(event) => { setLon(clamp(Number(event.target.value) || 0, -180, 180)); setPlace("Posizione manuale inserita da te · resta sul telefono"); }} className="mt-2 w-full rounded-xl border border-white/20 bg-black/30 px-3 py-3 text-sm text-white" /></label>
      </div>
    </div>

    <div className={`rounded-2xl border p-4 ${night ? "border-red-500/40 bg-[#1a0505]" : "border-amber-300/30 bg-[#101810]"}`}>
      <h4 className="font-black text-amber-200">Più luminosi sopra l'orizzonte adesso</h4>
      <div className="mt-3 flex flex-wrap gap-2">
        {above.map((object) => <button key={object.name} type="button" onClick={() => chooseObject(object)} className="rounded-full bg-white/10 px-3 py-2 text-xs font-bold">{object.name} · {cardinal(object.azimuth)} · {Math.round(object.altitude)}°</button>)}
        {!above.length && <span className="text-xs opacity-75">Nessun oggetto luminoso sopra l'orizzonte con ora e posizione attuali.</span>}
      </div>
      <ol className="mt-4 list-decimal space-y-1 pl-5 text-xs leading-relaxed opacity-85">
        <li>Allontanati da luci forti, metallo, auto e cover magnetiche.</li>
        <li>Calibra bussola con movimento lento a forma di 8 per 10 secondi.</li>
        <li>Accendi camera e sensori, poi punta il retro del telefono verso una stella luminosa conosciuta.</li>
        <li>Se il nome è spostato, usa calibrazione bussola; in città o con nuvole la camera può non vedere stelle deboli.</li>
      </ol>
      <p className="mt-3 text-[11px] leading-relaxed opacity-65">Catalogo locale di stelle luminose e linee principali; Sole, Luna e pianeti calcolati con formule approssimate sul telefono. Precisione a occhio, non per navigazione o puntamento telescopico. Ora usata: {now.toLocaleString("it-IT")}.</p>
    </div>
  </div>;
}
