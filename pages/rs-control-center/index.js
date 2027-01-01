import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { LAND_RINGS } from "../../lib/rspc-land";


const COUNTRY_COORDS = { IT:[12.5,42.8],FR:[2.5,46.6],DE:[10.4,51.1],ES:[-3.6,40.2],PT:[-8.2,39.6],GB:[-2.5,53.8],IE:[-8.2,53.2],CH:[8.2,46.8],AT:[14.1,47.6],BE:[4.6,50.6],NL:[5.3,52.2],LU:[6.1,49.8],DK:[10,56.2],SE:[15,62],NO:[9,61.5],FI:[25,63.5],IS:[-18.6,65],PL:[19.4,52.1],CZ:[15.5,49.8],SK:[19.7,48.7],HU:[19.5,47.2],SI:[14.8,46.1],HR:[16.4,45.3],BA:[17.7,43.9],RS:[20.8,44],ME:[19.3,42.7],AL:[20,41.1],MK:[21.7,41.6],BG:[25.5,42.7],RO:[25,45.9],MD:[28.4,47.4],UA:[31.5,49],BY:[27.9,53.7],LT:[23.9,56],LV:[24.6,56.9],EE:[25,58.6],GR:[22,39.1],MT:[14.4,35.9],CY:[33,35.1],TR:[32.9,39],RU:[60,60],US:[-98,39.5],CA:[-106,56.5],MX:[-102,23.6],BR:[-52,-10.8],AR:[-63.6,-38.4],CL:[-70.7,-33.4],CO:[-74,4.6],PE:[-75.2,-9.2],VE:[-66.6,7.1],EG:[30.8,26.8],MA:[-7.1,31.8],TN:[9.6,33.9],DZ:[2.6,28],NG:[8.7,9.6],KE:[37.9,0.5],ZA:[24.7,-29],ET:[40.5,9.1],CN:[104.2,35.9],JP:[138.3,36.2],KR:[127.9,36.4],IN:[78.9,21.1],PK:[69.3,30.4],BD:[90.4,23.7],ID:[107,-6.2],TH:[101,15.9],VN:[106.3,16.2],PH:[122,12.9],MY:[102.2,4.2],SG:[103.8,1.35],AU:[134.5,-25.3],NZ:[172.8,-41.8],AE:[54.3,24.2],SA:[45.1,23.9],IL:[34.9,31],IR:[53.7,32.4],IQ:[43.7,33.2] };


// --- Grafica mappamondo stile Google Earth (procedurale, nessuna texture esterna) ---
const seeded = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const STARS = Array.from({ length: 170 }, (_, i) => [seeded(i + 1), seeded(i + 501), 0.4 + seeded(i + 901) * 1.3, 0.25 + seeded(i + 1301) * 0.75]);
// Terre: poligoni costieri reali Natural Earth (lib/rspc-land.js), vettori unitari
// precalcolati con centro e raggio angolare per scartare in fretta gli anelli nascosti.
const toVec = (lon, lat) => { const lo = lon * Math.PI / 180, la = lat * Math.PI / 180; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; };
const LAND = LAND_RINGS.map(ring => {
  const pts = ring.map(([lon, lat]) => toVec(lon, lat));
  let cx = 0, cy = 0, cz = 0;
  pts.forEach(v => { cx += v[0]; cy += v[1]; cz += v[2]; });
  const len = Math.hypot(cx, cy, cz) || 1;
  const center = [cx / len, cy / len, cz / len];
  let cosR = 1;
  pts.forEach(v => { const d = v[0] * center[0] + v[1] * center[1] + v[2] * center[2]; if (d < cosR) cosR = d; });
  return { pts, center, sinR: Math.sqrt(Math.max(0, 1 - cosR * cosR)) };
});
// Fasce di colore naturale per latitudine, disegnate sopra le terre ritagliate.
const LAT_BANDS = [
  [66, 90, "rgba(244,248,251,0.95)"], [55, 66, "rgba(163,186,138,0.55)"],
  [38, 55, "rgba(110,175,92,0.50)"], [23, 38, "rgba(222,196,138,0.62)"],
  [10, 23, "rgba(196,190,110,0.50)"], [-10, 10, "rgba(62,170,96,0.55)"],
  [-23, -10, "rgba(196,190,110,0.50)"], [-38, -23, "rgba(222,196,138,0.55)"],
  [-55, -38, "rgba(110,175,92,0.50)"], [-66, -55, "rgba(163,186,138,0.55)"],
  [-90, -66, "rgba(244,248,251,0.95)"],
];
const BAND_RINGS = LAT_BANDS.map(([a, b]) => {
  const ring = [];
  for (let lon = -180; lon <= 180; lon += 6) ring.push(toVec(lon, b));
  for (let lon = 180; lon >= -180; lon -= 6) ring.push(toVec(lon, a));
  return ring;
});
function Globe({ geo, appFilter, selected, onSelect }) {
  const canvasRef = React.useRef(null);
  const rotRef = React.useRef({ lon: 12, lat: 25, vLon: 0.15, vLat: 0, dragging: false, moved: 0, lastX: 0, lastY: 0, zoom: 1, panX: 0, panY: 0, pointers: {}, pinchDist: 0, lastTap: 0, lastTapX: 0, lastTapY: 0 });
  const clampZoom = z => Math.max(1, Math.min(4, z));
  const zoomAt = (factor, px, py) => { const rot = rotRef.current; const canvas = canvasRef.current; if (!canvas) return; const rect = canvas.getBoundingClientRect(); const scale = canvas.width / rect.width; const x = (px - rect.left) * scale, y = (py - rect.top) * scale; const old = rot.zoom; rot.zoom = clampZoom(old * factor); const k = rot.zoom / old; rot.panX = x - canvas.width / 2 - (x - canvas.width / 2 - rot.panX) * k; rot.panY = y - canvas.height / 2 - (y - canvas.height / 2 - rot.panY) * k; if (rot.zoom <= 1.01) { rot.zoom = 1; rot.panX = 0; rot.panY = 0; } };
  const points = (geo || []).filter(g => COUNTRY_COORDS[g.country]).map(g => ({ ...g, value: appFilter === "all" ? g.total : (g[appFilter] || 0) })).filter(g => g.value > 0);
  React.useEffect(() => { if (selected && COUNTRY_COORDS[selected]) { rotRef.current.lon = COUNTRY_COORDS[selected][0]; rotRef.current.lat = Math.max(-60, Math.min(60, COUNTRY_COORDS[selected][1])); } }, [selected]);
  React.useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); let raf;
    const draw = () => {
      const W = canvas.width, H = canvas.height;
      const rot = rotRef.current;
      const R = (Math.min(W, H) / 2 - 8) * rot.zoom;
      rot.panX = Math.max(-R * 0.8, Math.min(R * 0.8, rot.panX)); rot.panY = Math.max(-R * 0.8, Math.min(R * 0.8, rot.panY));
      const cx = W / 2 + rot.panX, cy = H / 2 + rot.panY;
      if (!rot.dragging) { rot.lon += rot.vLon; rot.lat += rot.vLat; rot.vLon *= 0.96; rot.vLat *= 0.96; if (Math.abs(rot.vLon) < 0.02) rot.vLon = 0.02; rot.lat = Math.max(-65, Math.min(65, rot.lat)); }
      const t = performance.now() / 1000;
      // Spazio profondo con stelle
      ctx.clearRect(0, 0, W, H);
      const space = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
      space.addColorStop(0, "#173f6b"); space.addColorStop(0.55, "#0b2748"); space.addColorStop(1, "#04122b");
      ctx.fillStyle = space; ctx.fillRect(0, 0, W, H);
      STARS.forEach(([sx, sy, sr, sa]) => { ctx.beginPath(); ctx.arc(sx * W, sy * H, sr, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255," + (sa * (0.65 + 0.35 * Math.sin(t * 1.7 + sx * 40))) + ")"; ctx.fill(); });
      // Alone atmosferico azzurro attorno al pianeta
      const atmo = ctx.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * 1.14);
      atmo.addColorStop(0, "rgba(96,180,255,0.55)"); atmo.addColorStop(0.35, "rgba(64,140,255,0.28)"); atmo.addColorStop(1, "rgba(64,140,255,0)");
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.14, 0, Math.PI * 2); ctx.fillStyle = atmo; ctx.fill();
      const project = (lon, lat) => {
        const lo = (lon - rot.lon) * Math.PI / 180, la = lat * Math.PI / 180, la0 = rot.lat * Math.PI / 180;
        const x = Math.cos(la) * Math.sin(lo);
        const y = Math.cos(la0) * Math.sin(la) - Math.sin(la0) * Math.cos(la) * Math.cos(lo);
        const z = Math.sin(la0) * Math.sin(la) + Math.cos(la0) * Math.cos(la) * Math.cos(lo);
        return [cx + R * x, cy - R * y, z];
      };
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
      // Oceani: blu profondo da satellite
      const ocean = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.5, R * 0.1, cx, cy, R * 1.25);
      ocean.addColorStop(0, "#8fd0f7"); ocean.addColorStop(0.35, "#4aa3e4"); ocean.addColorStop(0.7, "#257fc9"); ocean.addColorStop(1, "#1763a8");
      ctx.fillStyle = ocean; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      // Continenti veri: poligoni costieri ritagliati sull'orizzonte della sfera.
      const lo0 = rot.lon * Math.PI / 180, la0 = rot.lat * Math.PI / 180;
      const view = [Math.cos(la0) * Math.cos(lo0), Math.cos(la0) * Math.sin(lo0), Math.sin(la0)];
      const right = [-Math.sin(lo0), Math.cos(lo0), 0];
      const up = [-Math.sin(la0) * Math.cos(lo0), -Math.sin(la0) * Math.sin(lo0), Math.cos(la0)];
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const clipRing = pts => {
        let poly = pts.map(v => [dot(v, right), dot(v, up), dot(v, view)]);
        const clipped = [];
        for (let i = 0; i < poly.length; i++) {
          const cur = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
          const curIn = cur[2] >= 0, prevIn = prev[2] >= 0;
          if (curIn !== prevIn) {
            const t = prev[2] / (prev[2] - cur[2]);
            clipped.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t, 0]);
          }
          if (curIn) clipped.push(cur);
        }
        return clipped;
      };
      const tracePath = (path, poly) => {
        if (poly.length < 3) return;
        poly.forEach((p, i) => {
          const x = cx + R * p[0], y = cy - R * p[1];
          if (i === 0) { path.moveTo(x, y); return; }
          const prev = poly[i - 1];
          // Tratto sull'orizzonte: segui l'arco del bordo del pianeta, non la corda.
          if (Math.abs(prev[2]) < 0.0001 && Math.abs(p[2]) < 0.0001) {
            let a0 = Math.atan2(prev[1], prev[0]), a1 = Math.atan2(p[1], p[0]);
            let da = a1 - a0;
            while (da > Math.PI) da -= Math.PI * 2;
            while (da < -Math.PI) da += Math.PI * 2;
            const steps = Math.floor(Math.abs(da) / 0.12);
            for (let k = 1; k <= steps; k++) {
              const a = a0 + da * k / (steps + 1);
              path.lineTo(cx + R * Math.cos(a), cy - R * Math.sin(a));
            }
          }
          path.lineTo(x, y);
        });
        path.closePath();
      };
      const landPath = new Path2D();
      LAND.forEach(ring => {
        if (dot(ring.center, view) < -ring.sinR) return;
        tracePath(landPath, clipRing(ring.pts));
      });
      ctx.fillStyle = "#7cb85f"; ctx.fill(landPath);
      ctx.save(); ctx.clip(landPath);
      LAT_BANDS.forEach(([, , color], i) => {
        const bandPath = new Path2D();
        tracePath(bandPath, clipRing(BAND_RINGS[i]));
        ctx.fillStyle = color; ctx.fill(bandPath);
      });
      ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 1.1; ctx.stroke(landPath);
      ctx.strokeStyle = "rgba(38,90,52,0.35)"; ctx.lineWidth = 0.6; ctx.stroke(landPath);
      // Calotte polari
      [[90, 1], [-90, -1]].forEach(([poleLat]) => {
        const [, py, pz] = project(rot.lon, poleLat);
        if (pz > -0.25) { const g = ctx.createRadialGradient(cx, py, 2, cx, py, R * 0.34); g.addColorStop(0, "rgba(255,255,255,0.95)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2); }
      });
      // Nuvole leggere in movimento lento
      CLOUDS.forEach(([lon, lat, size, alpha]) => {
        const [x, y, z] = project(lon + t * 0.55, lat); if (z <= 0.08) return;
        const cg = ctx.createRadialGradient(x, y, 1, x, y, size * (0.5 + z * 0.7));
        cg.addColorStop(0, "rgba(255,255,255," + (alpha * z) + ")"); cg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.save(); ctx.translate(x, y); ctx.scale(1.9, 0.62); ctx.translate(-x, -y);
        ctx.beginPath(); ctx.arc(x, y, size * (0.5 + z * 0.7), 0, Math.PI * 2); ctx.fillStyle = cg; ctx.fill(); ctx.restore();
      });
      // Riflesso luminoso del sole sugli oceani
      const spec = ctx.createRadialGradient(cx - R * 0.42, cy - R * 0.48, 2, cx - R * 0.42, cy - R * 0.48, R * 0.62);
      spec.addColorStop(0, "rgba(255,255,255,0.42)"); spec.addColorStop(0.5, "rgba(210,238,255,0.18)"); spec.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = spec; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      // Ombreggiatura sferica: terminatore giorno/notte morbido
      const shade = ctx.createRadialGradient(cx - R * 0.55, cy - R * 0.6, R * 0.35, cx + R * 0.25, cy + R * 0.3, R * 1.45);
      shade.addColorStop(0, "rgba(0,0,0,0)"); shade.addColorStop(0.7, "rgba(10,35,70,0.04)"); shade.addColorStop(0.92, "rgba(10,35,70,0.16)"); shade.addColorStop(1, "rgba(8,30,62,0.30)");
      ctx.fillStyle = shade; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.restore();
      // Bordo luminoso dell'atmosfera
      ctx.beginPath(); ctx.arc(cx, cy, R - 0.75, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(140,205,255,0.85)"; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R + 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(90,165,255,0.30)"; ctx.lineWidth = 5; ctx.stroke();
      const maxV = Math.max(1, ...points.map(g => g.value));
      canvas._dots = [];
      points.forEach(g => {
        const [lon, lat] = COUNTRY_COORDS[g.country]; const [x, y, z] = project(lon, lat);
        if (z <= 0.05) return;
        const r = 5 + 13 * Math.sqrt(g.value / maxV);
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 420 + g.value);
        ctx.beginPath(); ctx.arc(x, y, r + 6 + pulse * 7, 0, Math.PI * 2); ctx.fillStyle = "rgba(239,68,68," + (0.34 - pulse * 0.16) + ")"; ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, r + 3, 0, Math.PI * 2); ctx.fillStyle = "rgba(239,68,68,0.45)"; ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = selected === g.country ? "#facc15" : "#ef4444"; ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.font = "bold 11px system-ui"; ctx.textAlign = "center"; ctx.fillText(g.country, x, y - r - 7);
        canvas._dots.push({ country: g.country, x, y, r: Math.max(22, r + 8) });
      });
      raf = requestAnimationFrame(draw);
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [geo, appFilter, selected]);
  const pos = e => { const rect = canvasRef.current.getBoundingClientRect(); return [(e.clientX - rect.left) * (canvasRef.current.width / rect.width), (e.clientY - rect.top) * (canvasRef.current.height / rect.height)]; };
  const btn = { width: 46, height: 46, borderRadius: 14, border: "1px solid rgba(255,255,255,0.35)", background: "rgba(6,42,72,0.88)", color: "#fff", fontSize: 24, fontWeight: 900, cursor: "pointer", lineHeight: 1 };
  return <div style={{ position: "relative", width: "100%", maxWidth: 430, margin: "0 auto" }}>
    <canvas ref={canvasRef} width={640} height={640}
    style={{ width: "100%", aspectRatio: "1", display: "block", touchAction: "none", cursor: "grab", borderRadius: 18, background: "#04122b", boxShadow: "0 0 42px rgba(90,170,255,0.45)" }}
    onWheel={e => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.18 : 0.85, e.clientX, e.clientY); }}
    onPointerDown={e => { const rot = rotRef.current; rot.pointers[e.pointerId] = [e.clientX, e.clientY]; const pts = Object.values(rot.pointers); if (pts.length === 2) { rot.pinchDist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]); rot.moved = 99; } rot.dragging = true; if (pts.length === 1) rot.moved = 0; rot.lastX = e.clientX; rot.lastY = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
    onPointerMove={e => { const rot = rotRef.current; if (!rot.dragging || !rot.pointers[e.pointerId]) return; rot.pointers[e.pointerId] = [e.clientX, e.clientY]; const pts = Object.values(rot.pointers);
      if (pts.length === 2) { const d = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]); if (rot.pinchDist > 0) zoomAt(d / rot.pinchDist, (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2); rot.pinchDist = d; return; }
      const dx = e.clientX - rot.lastX, dy = e.clientY - rot.lastY; rot.moved += Math.abs(dx) + Math.abs(dy);
      if (rot.zoom > 1.6) { const rect = canvasRef.current.getBoundingClientRect(); const scale = canvasRef.current.width / rect.width; rot.panX += dx * scale; rot.panY += dy * scale; }
      rot.lon -= dx * 0.45 / rot.zoom; rot.lat = Math.max(-65, Math.min(65, rot.lat + dy * 0.35 / rot.zoom)); rot.vLon = -dx * 0.12 / rot.zoom; rot.vLat = dy * 0.08 / rot.zoom; rot.lastX = e.clientX; rot.lastY = e.clientY; }}
    onPointerUp={e => { const rot = rotRef.current; delete rot.pointers[e.pointerId]; if (Object.keys(rot.pointers).length === 0) rot.dragging = false;
      if (rot.moved < 6) { const now = performance.now(); const isDouble = now - rot.lastTap < 350 && Math.hypot(e.clientX - rot.lastTapX, e.clientY - rot.lastTapY) < 48;
        if (isDouble) { if (rot.zoom > 3.4) { rot.zoom = 1; rot.panX = 0; rot.panY = 0; } else zoomAt(1.9, e.clientX, e.clientY); rot.lastTap = 0; return; }
        rot.lastTap = now; rot.lastTapX = e.clientX; rot.lastTapY = e.clientY;
        const [x, y] = pos(e); const dots = canvasRef.current._dots || []; const hit = dots.find(d => Math.hypot(d.x - x, d.y - y) <= d.r); if (hit) onSelect(hit.country); } }}
    onPointerCancel={e => { const rot = rotRef.current; delete rot.pointers[e.pointerId]; rot.dragging = false; }} />
    <div style={{ position: "absolute", right: 10, bottom: 10, display: "grid", gap: 8 }}>
      <button aria-label="Zoom avanti" style={btn} onClick={() => { const r = canvasRef.current.getBoundingClientRect(); zoomAt(1.45, r.left + r.width / 2, r.top + r.height / 2); }}>+</button>
      <button aria-label="Zoom indietro" style={btn} onClick={() => { const r = canvasRef.current.getBoundingClientRect(); zoomAt(0.69, r.left + r.width / 2, r.top + r.height / 2); }}>−</button>
      <button aria-label="Vista intera" style={{ ...btn, fontSize: 19 }} onClick={() => { const rot = rotRef.current; rot.zoom = 1; rot.panX = 0; rot.panY = 0; }}>🌍</button>
    </div>
  </div>;
}

export default function RSPC() {
  const [state, setState] = useState("Verifica accesso CEO…");
  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);
  const [rolesData, setRolesData] = useState(null);
  const [selUser, setSelUser] = useState("");
  const [selRole, setSelRole] = useState("collaborator");
  const [selCat, setSelCat] = useState("general");
  const [roleMsg, setRoleMsg] = useState("");
  const [form, setForm] = useState({ type: "expense", name: "", amount: "", extra: "", note: "", start: "", end: "" });
  const [formMsg, setFormMsg] = useState("");
  const [tab, setTab] = useState("panoramica");
  const [appFilter, setAppFilter] = useState("all");
  const [selCountry, setSelCountry] = useState(null);
  async function submitForm() {
    const r = await fetch("/api/rspc/manage", { method: "POST", headers: await authHeaders(), body: JSON.stringify(form) });
    const body = await r.json().catch(() => ({}));
    setFormMsg(r.ok ? "✅ Salvato. Aggiorno i dati…" : (body.error || "Non riuscito."));
    if (r.ok) { setForm({ ...form, name: "", amount: "", extra: "", note: "", start: "", end: "" }); load(); }
  }
  async function authHeaders() {
    const { data: { session } } = await supabase.auth.getSession();
    return { Authorization: "Bearer " + (session?.access_token || ""), "x-ceo-code": sessionStorage.getItem("riverssai-ceo-code") || "", "Content-Type": "application/json" };
  }
  async function loadRoles() {
    const r = await fetch("/api/rspc/roles", { headers: await authHeaders() });
    const body = await r.json().catch(() => ({}));
    if (r.ok) setRolesData(body);
  }
  async function assignRole(role) {
    if (!selUser) { setRoleMsg("Scegli prima un utente."); return; }
    const r = await fetch("/api/rspc/roles", { method: "POST", headers: await authHeaders(), body: JSON.stringify({ userId: selUser, role, category: selCat }) });
    const body = await r.json().catch(() => ({}));
    setRoleMsg(r.ok ? "Fatto: ruolo aggiornato e registrato." : (body.error || "Non riuscito."));
    if (r.ok) { loadRoles(); load(); }
  }
  async function load(code) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) { setState("Ospite su questo dominio: accedi prima su RiverSpend con il tuo account CEO, poi torna qui e ricarica."); return; }
    const r = await fetch("/api/rspc/overview", { headers: { Authorization: "Bearer " + session.access_token, "x-ceo-code": code || sessionStorage.getItem("riverssai-ceo-code") || "" } });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) { setState(body.error || "Accesso negato."); return; }
    setData(body); setState(body.viewerRole === "ceo" ? "CEO verificato: " + body.ceo : body.viewerRole === "vice_ceo" ? "Vice CEO: vedi tutto tranne contatti utenti e nomine" : "Collaboratore " + (body.viewerCategory || "") + ": vedi solo la tua sezione"); if (body.viewerRole === "ceo") loadRoles();
  }
  useEffect(() => { load(); }, []);
  const labels = { products: "🛒 Prodotti Shop", profiles: "👥 Profili", orders: "🧾 Ordini", scrollPosts: "📱 Post ScrollChat", conversations: "💬 Conversazioni SpaceSignals", messages: "✉️ Messaggi (solo conteggio)", statuses: "⭕ Stati", roles: "👑 Ruoli assegnati" };
  const money = v => v == null ? "da collegare" : "€ " + Number(v).toFixed(2);
  const num = v => v == null ? "da collegare" : v;
  const m = data?.metrics || {};
  const missing = "Fonte non ancora attiva: la tabella va creata in Supabase con la migration già pronta. Finché non è applicata, qui resta “da collegare”, nessun numero inventato.";
  const reports = [
    ["💶 Incassi pagati", money(m.revenue), "Solo pagamenti veri con stato “paid”: i pagamenti di prova (test_mode) sono esclusi. Fonte: payment_orders."],
    ["🧾 Ordini pagati", num(m.paidOrders), "Ordini pagati veri, prove escluse. Fonte: payment_orders."],
    ["🛒 Ordini Shop", num(m.shopOrders), "Tutti gli ordini Shop registrati. Fonte: orders."],
    ["👥 Nuovi profili 7 giorni", num(m.profiles7d), "Profili creati negli ultimi 7 giorni. Fonte: profiles."],
    ["👥 Nuovi profili 30 giorni", num(m.profiles30d), "Profili creati negli ultimi 30 giorni. Fonte: profiles."],
    ["📈 Ordini 7 giorni", num(m.orders7d), "Ordini di pagamento creati negli ultimi 7 giorni. Fonte: payment_orders."],
    ["📈 Ordini 30 giorni", num(m.orders30d), "Ordini di pagamento creati negli ultimi 30 giorni. Fonte: payment_orders."],
    ["💸 Spese", money(m.expenses), m.expenses == null ? missing : "Totale spese registrate. Fonte: rs_expenses."],
    ["↩️ Resi", num(m.returnsCount), m.returnsCount == null ? missing : "Resi registrati. Fonte: rs_returns."],
    ["🚚 Prodotti in viaggio", num(m.shipments), m.shipments == null ? missing : "Spedizioni registrate con corriere, mezzo (tir/aereo/nave) e nazioni. Fonte: rs_shipments."],
    ["🏭 Fornitori", num(m.suppliers), m.suppliers == null ? missing : "Fornitori registrati. Fonte: rs_suppliers."],
    ["🧑‍💼 Dipendenti", num(m.employees), m.employees == null ? missing : "Dipendenti registrati. Fonte: rs_employees."],
    ["🧾 Buste paga (netto)", money(m.payroll), m.payroll == null ? missing : "Totale netto buste paga registrate. Fonte: rs_payroll."],
    ["🚛 Corrieri, tir e aerei", m.shipments == null ? "da collegare" : "nelle spedizioni", m.shipments == null ? missing : "Mezzo di trasporto registrato su ogni spedizione: corriere, tir, aereo o nave."],
    ["🌍 Nazioni e consegne", m.shipments == null ? "da collegare" : "nelle spedizioni", m.shipments == null ? missing : "Nazione di partenza e di consegna registrate su ogni spedizione."],
    ["🚪 Abbandoni utenti", "da collegare", "Serve il registro eventi (rs_analytics_events) attivo nelle app: finché non raccoglie dati veri, nessun numero inventato."],
  ];
  const card = { background: "#0b3448", borderRadius: 14, padding: 14, color: "#e8f7ff", border: 0, textAlign: "left", cursor: "pointer", font: "inherit" };
  return (
    <main style={{ minHeight: "100vh", background: "#06202e", color: "#e8f7ff", fontFamily: "system-ui", padding: "16px clamp(12px, 3vw, 24px)" }}>
      <header style={{ maxWidth: 920, margin: "0 auto 18px", textAlign: "center" }}>
        <h1 style={{ margin: "8px 0 14px", textAlign: "center", fontSize: "clamp(24px,5vw,34px)", lineHeight: 1.2 }}>👑 RiverSpend Panel Control</h1>
        <div style={{ display: "flex", justifyContent: "center", margin: "0 auto 14px" }}>
          <img src="/icons/rspc-official.png" alt="Logo ufficiale RiverSpend Control Panel" style={{ display: "block", width: "min(100%, 340px)", height: "auto", objectFit: "contain", borderRadius: 18 }} />
        </div>
        <section aria-label="Profilo utente collegato" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, flexWrap: "wrap", padding: "14px 16px", background: "#0b3448", border: "1px solid rgba(245,215,122,.35)", borderRadius: 16, textAlign: "left" }}>
          <div style={{ width: 48, height: 48, borderRadius: 99, display: "grid", placeItems: "center", flexShrink: 0, background: "#14516a", border: "1px solid #f5d77a", fontSize: 24 }}>👤</div>
          <div style={{ minWidth: 0, flex: "1 1 190px" }}>
            <div style={{ fontSize: 12, opacity: .75, letterSpacing: 1, textTransform: "uppercase" }}>Profilo collegato</div>
            <strong style={{ display: "block", fontSize: 17 }}>{data?.viewerName || data?.ceo || "Utente non verificato"}</strong>
            <span style={{ fontSize: 13, opacity: .85 }}>{data?.viewerRole === "ceo" ? "CEO" : data?.viewerRole === "vice_ceo" ? "Vice CEO" : data?.viewerRole === "collaborator" ? "Collaboratore autorizzato" : "Ospite"}{data?.viewerCategory ? " · " + data.viewerCategory : ""}</span>
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, color: data?.viewerRole ? "#86efac" : "#fcd34d" }}>{data?.viewerRole ? "● IDENTITÀ VERIFICATA" : "● IN ATTESA DI VERIFICA"}</span>
        </section>
        <p style={{ opacity: .85, margin: "12px 0" }}>{state}</p>
      </header>
      <button onClick={() => { const code = window.prompt("Parola codice CEO (solo Maurizio):"); if (code) { sessionStorage.setItem("riverssai-ceo-code", code); load(code); } }}
        style={{ border: 0, borderRadius: 12, padding: "12px 16px", background: "#f5d77a", fontWeight: 800, cursor: "pointer" }}>👑 Inserisci parola codice CEO</button>
      {data && <>
        <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "14px 0 4px", WebkitOverflowScrolling: "touch" }}>
          {[["panoramica", "🏠 Panoramica"], ["mappa", "🌍 Mappa"], ["utenti", "👥 Utenti"], ["finanze", "💶 Finanze"], ["consegne", "🚚 Consegne"], ["magazzino", "🏬 Magazzino"], ["nomine", "👑 Nomine"]].filter(([k]) => k !== "nomine" || data.viewerRole === "ceo").filter(([k]) => k !== "utenti" || data.viewerRole !== "collaborator").map(([k, label]) => <button key={k} onClick={() => setTab(k)} style={{ border: 0, whiteSpace: "nowrap", borderRadius: 99, padding: "12px 18px", fontWeight: 800, fontSize: 16, cursor: "pointer", background: tab === k ? "#f5d77a" : "#0e4a66", color: tab === k ? "#06202e" : "#fff" }}>{label}</button>)}
        </div>
        {tab === "panoramica" && <>
        <h2>Servizi</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
          {data.services.map(s => <div key={s.name} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><strong>{s.name}</strong><div>{s.status === 200 ? "✅ attivo" : "⚠️ " + (s.status || "non raggiungibile")}</div></div>)}
        </div>
        <h2>Ecosistema (dati veri)</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {Object.entries(data.counts).map(([k, v]) => <button key={k} onClick={() => setDetail({ title: labels[k] || k, value: v === null ? "da collegare" : v, info: "Conteggio vero dal database RiverSpend, aggiornato a ogni apertura o con Aggiorna dati." })} style={card}><div>{labels[k] || k}</div><strong style={{ fontSize: 28 }}>{v === null ? "da collegare" : v}</strong></button>)}
        </div>
        <h2>Centro comando CEO</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {[["🛒 Shop", "https://www.riverspend.com"], ["🤖 River", "https://www.riverspend.com/river-ai"], ["💬 SpaceSignals", "https://signals.riverspend.com/riverspace-signals"], ["📱 ScrollChat", "https://scrollchat.riverspend.com"]].map(([label, href]) => <a key={label} href={href} style={{ background: "#0e4a66", color: "#fff", borderRadius: 12, padding: "12px 16px", fontWeight: 800, textDecoration: "none" }}>{label}</a>)}
          <button onClick={() => load()} style={{ border: 0, background: "#f5d77a", borderRadius: 12, padding: "12px 16px", fontWeight: 800, cursor: "pointer" }}>🔄 Aggiorna dati</button>
        </div>
        <h2>Grafici ecosistema</h2>
        <div style={{ display: "grid", gap: 10 }}>
          {Object.entries(data.counts).filter(([, v]) => typeof v === "number").map(([k, v]) => { const max = Math.max(1, ...Object.values(data.counts).filter(x => typeof x === "number")); return <div key={k}><div style={{ display: "flex", justifyContent: "space-between" }}><span>{labels[k] || k}</span><strong>{v}</strong></div><div style={{ height: 14, background: "#0b3448", borderRadius: 99 }}><div style={{ height: 14, width: Math.max(3, Math.round(v / max * 100)) + "%", background: "#38bdf8", borderRadius: 99 }} /></div></div>; })}
        </div>
        
        <h3>Andamento ultimi 30 giorni</h3>
        {(() => { const t = data.trend30 || []; const max = Math.max(1, ...t.flatMap(d => [d.profiles, d.orders, d.messages])); const line = key => t.map((d, i) => (i / Math.max(1, t.length - 1) * 600) + "," + (170 - d[key] / max * 150)).join(" "); return <div style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}>
          <svg viewBox="0 0 600 190" style={{ width: "100%", height: "auto" }}>
            <line x1="0" y1="170" x2="600" y2="170" stroke="#ffffff33" />
            <polyline points={line("profiles")} fill="none" stroke="#38bdf8" strokeWidth="3" />
            <polyline points={line("orders")} fill="none" stroke="#f5d77a" strokeWidth="3" />
            <polyline points={line("messages")} fill="none" stroke="#4ade80" strokeWidth="3" />
          </svg>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 14 }}><span style={{ color: "#38bdf8" }}>● Nuovi profili</span><span style={{ color: "#f5d77a" }}>● Ordini</span><span style={{ color: "#4ade80" }}>● Messaggi SpaceSignals</span></div>
          <div style={{ opacity: .8, fontSize: 13 }}>Ultimi 30 giorni, dati veri per giorno. Massimo giornaliero: {max}.</div>
        </div>; })()}
        <h2>Report e controllo (tocca una scheda)</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {reports.map(([title, value, info]) => <button key={title} onClick={() => setDetail(detail?.title === title ? null : { title, value, info })} style={card}><strong>{title}</strong><div style={{ fontSize: 22, fontWeight: 800 }}>{value}</div></button>)}
        </div>
        {detail && <div style={{ background: "#0e4a66", borderRadius: 14, padding: 16, marginTop: 12 }}>
          <strong>{detail.title}: {detail.value}</strong>
          <p style={{ margin: "8px 0 0" }}>{detail.info}</p>
        </div>}
</>}
        {tab === "mappa" && <>
        <h2>🌍 Mappamondo RiverSpend</h2>
        <p style={{ opacity: .85 }}>Gira il globo con il dito da destra a sinistra e dall'alto in basso. Zooma le zone con il pizzico di due dita, con i pulsanti + e − o con doppio tocco; 🌍 torna alla vista intera. I punti rossi sono le nazioni con attività vera: più grande il punto, più attività. Tocca un punto per i dettagli.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {[["all", "🌐 Tutti"], ["shop", "🛒 Shop"], ["scrollchat", "📱 ScrollChat"], ["spacesignals", "💬 SpaceSignals"]].map(([k, label]) => <button key={k} onClick={() => setAppFilter(k)} style={{ border: 0, borderRadius: 99, padding: "10px 16px", fontWeight: 800, cursor: "pointer", background: appFilter === k ? "#ef4444" : "#0e4a66", color: "#fff" }}>{label}</button>)}
        </div>
        <Globe geo={data.geo || []} appFilter={appFilter} selected={selCountry} onSelect={setSelCountry} />
        {!(data.geo || []).length && <p style={{ background: "#0b3448", borderRadius: 14, padding: 16 }}>Ancora nessun dato geografico: i punti rossi appariranno con le prime attività con consenso.</p>}
        {selCountry && (() => { const g = (data.geo || []).find(x => x.country === selCountry); if (!g) return null; const regions = Object.entries(g.regions || {}).sort((a, b) => b[1] - a[1]); return <div style={{ background: "#0e4a66", borderRadius: 14, padding: 16, marginTop: 12 }}>
          <strong style={{ fontSize: 20 }}>🔴 {g.country}</strong>
          <div>🛒 Shop (venditori, consegne, visite): <b>{g.shop}</b></div>
          <div>📱 ScrollChat: <b>{g.scrollchat}</b></div>
          <div>💬 SpaceSignals: <b>{g.spacesignals}</b></div>
          <div>🤖 River: <b>{g.river}</b></div>
          {regions.length > 0 && <div>Regioni: {regions.map(([r, n]) => r + " (" + n + ")").join(", ")}</div>}
        </div>; })()}
        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          {(data.geo || []).map(g => <button key={g.country} onClick={() => setSelCountry(g.country)} style={card}><strong>🔴 {g.country}</strong> · attività {appFilter === "all" ? g.total : (g[appFilter] || 0)} · Shop {g.shop} · ScrollChat {g.scrollchat} · SpaceSignals {g.spacesignals}</button>)}
        </div>
        <p style={{ opacity: .8, fontSize: 13 }}>Solo nazione e regione aggregate, raccolte con consenso cookie. Mai posizione precisa, mai contenuti delle chat.</p>
        </>}
        {tab === "finanze" && <>
        <h2>📜 Registro totale RiverSpend</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 12 }}>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}>
            <strong>Pagine più viste (7 giorni, con consenso)</strong>
            {(data.topPagesList || []).map(p => <div key={p.path} style={{ display: "flex", justifyContent: "space-between" }}><span>{p.path}</span><b>{p.views}</b></div>)}
            {!(data.topPagesList || []).length && <div>Da collegare</div>}
          </div>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 14, maxHeight: 320, overflowY: "auto" }}>
            <strong>Ultimi eventi registrati</strong>
            {(data.recentEvents || []).map((e, i) => <div key={i} style={{ fontSize: 13, opacity: .9 }}>{new Date(e.created_at).toLocaleString("it-IT")} · {e.event_type} · {e.page_path} · {e.device_type || ""}</div>)}
            {!(data.recentEvents || []).length && <div>Da collegare</div>}
          </div>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 14, maxHeight: 320, overflowY: "auto" }}>
            <strong>Azioni su ruoli e collaboratori</strong>
            {(data.roleAudit || []).map((a, i) => <div key={i} style={{ fontSize: 13, opacity: .9 }}>{new Date(a.created_at).toLocaleString("it-IT")} · {a.action || "azione"} · {a.target_role || a.role || ""}</div>)}
            {!(data.roleAudit || []).length && <div>Nessuna azione registrata finora</div>}
          </div>
        </div>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 14, maxHeight: 320, overflowY: "auto", marginTop: 12 }}>
            <strong>©️ Segnalazioni diritti d’autore ({(data.copyrightReports || []).filter(r => r.status === "pending").length} da verificare)</strong>
            {(data.copyrightReports || []).map(r => <div key={r.id} style={{ fontSize: 13, opacity: .95, marginTop: 8 }}>{new Date(r.created_at).toLocaleString("it-IT")} · {r.app_area} · {r.status} · {r.reporter_name} ({r.reporter_email})<br /><span style={{ opacity: .85 }}>{r.content_url} — {r.work_description}</span></div>)}
            {!(data.copyrightReports || []).length && <div style={{ fontSize: 13, opacity: .85, marginTop: 6 }}>Nessuna segnalazione diritti d’autore finora</div>}
          </div>
        <p style={{ opacity: .8, fontSize: 13 }}>Registro lecito: eventi con consenso, azioni collaboratori, vendite e statistiche. Mai contenuti chat private, chiavi E2EE o password.</p>
        <h2>🕵️ Concorrenti sotto osservazione (fonti pubbliche)</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {["Meta", "SpaceX", "Anthropic", "Google", "Amazon", "OpenAI", "TikTok", "Telegram", "Apple", "Microsoft"].map(name => (
            <div key={name} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}>
              <strong>{name}</strong>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <a href={"https://news.google.com/search?q=" + encodeURIComponent(name) + "&hl=it"} target="_blank" rel="noreferrer" style={{ color: "#7dd3fc" }}>Notizie</a>
                <a href={"https://www.google.com/search?q=" + encodeURIComponent(name + " nuovi prodotti prezzi lanci")} target="_blank" rel="noreferrer" style={{ color: "#7dd3fc" }}>Prodotti e prezzi</a>
              </div>
            </div>
          ))}
        </div>
        <p style={{ opacity: .8, fontSize: 13 }}>Solo informazioni pubbliche e legali: notizie, lanci, prezzi, brevetti e annunci ufficiali. Niente accessi non autorizzati.</p>
        <h2>⬇️ Report scaricabili</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {[["daily", "📅 Giornaliero"], ["weekly", "🗓️ Settimanale"], ["monthly", "📆 Mensile"], ["yearly", "🏆 Annuale"]].map(([key, label]) => (
            <button key={key} onClick={() => {
              const p = data.periods?.[key] || {};
              const lines = ["Report RSPC " + label, "Generato;" + new Date().toLocaleString("it-IT"), "Periodo giorni;" + (p.days ?? ""), "Incassi veri EUR;" + (p.revenue ?? "da collegare"), "Ordini;" + (p.orders ?? "da collegare"), "Nuovi profili;" + (p.newProfiles ?? "da collegare"), "Messaggi SpaceSignals (conteggio);" + (p.messages ?? "da collegare"), "Spese EUR;" + (p.expenses ?? "da collegare"), "Utenti registrati;" + (data.users || []).length, "Utenti attivi 7 giorni;" + (data.users || []).filter(u => u.active7d).length, "Consegne effettuate;" + (data.delivery?.delivered ?? 0), "Ordini totali;" + (data.delivery?.total ?? 0)];
              const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
              const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "rspc-report-" + key + ".csv"; a.click(); URL.revokeObjectURL(a.href);
            }} style={{ border: 0, background: "#0e4a66", color: "#fff", borderRadius: 12, padding: "12px 16px", fontWeight: 800, cursor: "pointer" }}>{label}</button>
          ))}
        </div>
        </>}
        {tab === "utenti" && <>
        <h2>📊 Statistiche e utenti</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {[["👥 Utenti registrati", (data.users || []).length], ["🟢 Attivi 7 giorni", (data.users || []).filter(u => u.active7d).length], ["🟢 Attivi 30 giorni", (data.users || []).filter(u => u.active30d).length], ["🌐 Sessioni sito 24h", data.apps?.sessions24h ?? "da collegare"], ["💬 SpaceSignals messaggi 7g", data.apps?.spacesignals?.messages7d ?? "da collegare"], ["📱 ScrollChat post", data.apps?.scrollchat?.posts ?? "da collegare"], ["❤️ ScrollChat like", data.apps?.scrollchat?.likes ?? "da collegare"], ["🌊 RiverSpendSocialNetwork post", data.apps?.socialNetwork?.posts ?? "da collegare"], ["🤖 River esecuzioni", data.apps?.river?.runs ?? "da collegare"]].map(([t, v]) => <div key={t} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><div>{t}</div><strong style={{ fontSize: 26 }}>{v}</strong></div>)}
        </div>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, marginTop: 12, maxHeight: 420, overflowY: "auto" }}>
          <strong>Utenti (nome, età se registrata, contatti, ruolo, ultimo accesso)</strong>
          {(data.users || []).map(u => <div key={u.id} style={{ padding: "8px 0", borderBottom: "1px solid #ffffff22", fontSize: 14 }}>
            <strong>{u.name}</strong> · {u.role}{u.category ? " (" + u.category + ")" : ""}{u.age != null ? " · " + u.age + " anni" : " · età non registrata"}<br />
            <span style={{ opacity: .85 }}>{u.email || "email non registrata"}{u.phone ? " · " + u.phone : ""} · ultimo accesso: {u.lastSignInAt ? new Date(u.lastSignInAt).toLocaleString("it-IT") : "mai"}</span>
          </div>)}
        </div>
        <h2>🧑‍🤝‍🧑 Clienti che comprano di più</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16 }}>
          {(data.customers || []).length === 0 && <span>Nessun ordine registrato.</span>}
          {(data.customers || []).map(c => <div key={c.id} style={{ padding: "6px 0" }}><strong>{c.name}</strong> · {c.orders} ordini</div>)}
        </div>
        </>}
        {tab === "consegne" && <>
        <h2>🚚 Consegne</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {[["📦 Ordini totali", data.delivery?.total ?? 0], ["✅ Consegne effettuate", data.delivery?.delivered ?? 0], ["⏳ In attesa conferma", data.delivery?.pending ?? 0], ["🚛 Spedizioni registrate", m.shipments ?? "da collegare"]].map(([t, v]) => <div key={t} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><div>{t}</div><strong style={{ fontSize: 26 }}>{v}</strong></div>)}
        </div>
        <h2>🎉 Calendario EventDay e promozioni</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, display: "grid", gap: 8 }}>
          {(data.eventdays || []).length === 0 && <span>Nessun EventDay in calendario: quando ne crei uno, qui vedi quando parte, quando finisce e il budget.</span>}
          {(data.eventdays || []).map(e => <div key={e.id}><strong>{e.title}</strong> · {e.status} · parte {new Date(e.starts_at).toLocaleString("it-IT")} · finisce {new Date(e.ends_at).toLocaleString("it-IT")} · budget {money(e.budget_eur)}</div>)}
          <strong>Promozioni / campagne pubblicitarie</strong>
          {(data.campaigns || []).length === 0 && <span>Nessuna promozione in corso.</span>}
          {(data.campaigns || []).map(c => <div key={c.id}><strong>{c.title}</strong> · {c.advertiser_name || ""} · {c.status} · budget {money(c.budget_eur)}</div>)}
        </div>
        </>}
        {tab === "finanze" && <>
        <h2>💶 Finanze: incassi, perdite, buste paga</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {[["💶 Incassi veri", money(data.finance?.revenue)], ["💸 Spese / perdite", money(data.finance?.expenses)], ["↩️ Resi (importo)", money(data.finance?.returnsAmount)], ["🧾 Buste paga netto", money(data.finance?.payrollNet)], ["🏦 Saldo (incassi - spese - resi - buste)", money(data.finance?.balance)]].map(([t, v]) => <div key={t} style={{ background: "#0b3448", borderRadius: 14, padding: 14 }}><div>{t}</div><strong style={{ fontSize: 24 }}>{v}</strong></div>)}
        </div>
        </>}
        {tab === "magazzino" && <>
        <h2>🧑‍💼 Dipendenti e 🏭 fornitori</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 12 }}>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 16 }}>
            <strong>Dipendenti ({(data.hrRows || []).length})</strong>
            {(data.hrRows || []).length === 0 && <div style={{ opacity: .85 }}>Nessun dipendente registrato.</div>}
            {(data.hrRows || []).map(e => <div key={e.id} style={{ padding: "6px 0" }}><strong>{e.full_name}</strong> · {e.job_title || ""} · {e.department || ""} · {e.employment_status || ""}</div>)}
          </div>
          <div style={{ background: "#0b3448", borderRadius: 14, padding: 16 }}>
            <strong>Fornitori ({(data.supplierRows || []).length})</strong>
            {(data.supplierRows || []).length === 0 && <div style={{ opacity: .85 }}>Nessun fornitore registrato.</div>}
            {(data.supplierRows || []).map(s => <div key={s.id} style={{ padding: "6px 0" }}><strong>{s.name}</strong> · {s.country || ""} · {s.contact || ""} · {s.active ? "attivo" : "non attivo"}</div>)}
          </div>
        </div>
        <h2>🏬 Scorte di magazzino</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, display: "grid", gap: 8 }}>
          <div>Quantità totale registrata sui prodotti Shop: <strong>{data.apps?.stockTotal ?? "da collegare"}</strong> · righe magazzino: <strong>{(data.warehouseRows || []).length}</strong></div>
          {(data.warehouseRows || []).map(w => <div key={w.id}><strong>{w.item_name || w.sku}</strong> · quantità {w.quantity} · riservati {w.reserved_quantity} · minimo {w.minimum_quantity}</div>)}
          <strong>⚠️ Prodotti quasi finiti (scorta ≤ 2)</strong>
          {(data.lowStock || []).length === 0 && <span>Nessun prodotto quasi finito.</span>}
          {(data.lowStock || []).map(p => <div key={p.id}><strong>{p.name}</strong> · scorta {p.stock} · {money(p.price)}</div>)}
        </div>
        <h2>➕ Inserisci dati (solo CEO)</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, display: "grid", gap: 10 }}>
          <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }}>
            <option value="expense">💸 Spesa / perdita</option>
            <option value="supplier">🏭 Fornitore</option>
            <option value="employee">🧑‍💼 Dipendente</option>
            <option value="warehouse">🏬 Scorta magazzino</option>
            <option value="eventday">🎉 EventDay / promozione</option>
            <option value="payroll">🧾 Busta paga</option>
            <option value="return">↩️ Reso</option>
            <option value="shipment">🚚 Spedizione</option>
          </select>
          <input placeholder="Nome / titolo / descrizione" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }} />
          <input placeholder="Importo € / quantità" inputMode="decimal" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }} />
          <input placeholder="Categoria / paese / ruolo / periodo / mezzo (courier, truck, plane, ship)" value={form.extra} onChange={e => setForm({ ...form, extra: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }} />
          <input placeholder="Note / contatto / reparto / lordo busta paga / nazione partenza" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} style={{ padding: 12, borderRadius: 10, fontSize: 16 }} />
          <label style={{ fontSize: 14 }}>Inizio EventDay / codice tracking spedizione
            <input type="datetime-local" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} style={{ display: "block", width: "100%", padding: 12, borderRadius: 10, fontSize: 16, marginTop: 6 }} />
          </label>
          <label style={{ fontSize: 14 }}>Fine EventDay
            <input type="datetime-local" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} style={{ display: "block", width: "100%", padding: 12, borderRadius: 10, fontSize: 16, marginTop: 6 }} />
          </label>
          <button onClick={submitForm} style={{ border: 0, background: "#f5d77a", borderRadius: 12, padding: "14px 16px", fontWeight: 800, cursor: "pointer", fontSize: 16 }}>Salva in RSPC</button>
          {formMsg && <p style={{ margin: 0 }}>{formMsg}</p>}
        </div>
        </>}
        {tab === "nomine" && <>
        <h2>👑 Nomine e collaboratori</h2>
        <div style={{ background: "#0b3448", borderRadius: 14, padding: 16, display: "grid", gap: 10 }}>
          <p style={{ margin: 0, opacity: .85 }}>Gerarchia: CEO unico Maurizio → Vice CEO → Collaboratore per categoria → Cliente → Ospite. Ogni nomina e revoca finisce nel registro di controllo.</p>
          <select value={selUser} onChange={e => setSelUser(e.target.value)} style={{ padding: 12, borderRadius: 10, fontSize: 16 }}>
            <option value="">Scegli utente…</option>
            {(rolesData?.profiles || []).map(p => <option key={p.id} value={p.id}>{p.name} · {p.role}{p.category ? " (" + p.category + ")" : ""}</option>)}
          </select>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <select value={selRole} onChange={e => setSelRole(e.target.value)} style={{ padding: 12, borderRadius: 10, fontSize: 16 }}>
              <option value="vice_ceo">Vice CEO</option>
              <option value="collaborator">Collaboratore</option>
              <option value="customer">Cliente</option>
            </select>
            <select value={selCat} onChange={e => setSelCat(e.target.value)} style={{ padding: 12, borderRadius: 10, fontSize: 16 }}>
              <option value="shop">Shop</option>
              <option value="spacesignals">SpaceSignals</option>
              <option value="scrollchat">ScrollChat</option>
              <option value="support">Supporto</option>
              <option value="marketing">Marketing</option>
              <option value="general">Generale</option>
            </select>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button onClick={() => assignRole(selRole)} style={{ border: 0, background: "#f5d77a", borderRadius: 12, padding: "12px 16px", fontWeight: 800, cursor: "pointer" }}>Nomina</button>
            <button onClick={() => assignRole("revoke")} style={{ border: 0, background: "#7f1d1d", color: "#fff", borderRadius: 12, padding: "12px 16px", fontWeight: 800, cursor: "pointer" }}>Revoca ruolo</button>
          </div>
          {roleMsg && <p style={{ margin: 0 }}>{roleMsg}</p>}
          <strong>Registro di controllo (ultime azioni)</strong>
          {(rolesData?.audit || []).length === 0 && <span style={{ opacity: .8 }}>Nessuna nomina ancora.</span>}
          {(rolesData?.audit || []).map((a, i) => <div key={i} style={{ opacity: .9, fontSize: 14 }}>{new Date(a.created_at).toLocaleString("it-IT")} · {a.action === "grant" ? "Nomina" : "Revoca"} {a.role || ""}{a.category ? " (" + a.category + ")" : ""}</div>)}
        </div>
        </>}
        <p style={{ opacity: .7, fontSize: 12 }}>Aggiornato: {new Date(data.generatedAt).toLocaleString("it-IT")} · Solo conteggi, mai contenuti messaggi.</p>
      </>}
    </main>
  );
}
