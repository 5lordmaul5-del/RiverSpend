import Head from 'next/head';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { BOOK_RATES, estimateBook, eur } from '../lib/riverspend-books';

const input = { width: '100%', padding: '11px 12px', borderRadius: 12, border: '1px solid #b8e5e1', fontSize: 16, boxSizing: 'border-box', background: '#fff' };
const card = { background: '#fff', border: '1px solid #c5e8e4', borderRadius: 20, padding: 20 };
const label = { display: 'block', fontWeight: 700, margin: '14px 0 6px', color: '#14555a' };
const FORMAT_MM = { pocket: [110, 180], a5: [148, 210], square: [210, 210], a4: [210, 297] };
const hexRgb = (hex) => { const n = parseInt(String(hex || '#087f83').slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => v.toFixed(3)).join(' '); };
const pdfText = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
const wrap = (v, max) => { const out=[]; String(v||'').split('\n').forEach((para)=>{ let line=''; para.split(/\s+/).filter(Boolean).forEach((w)=>{ if ((line+' '+w).trim().length>max && line){out.push(line);line=w;} else line=(line+' '+w).trim(); }); out.push(line); }); return out; };

function makePdf(title, author, text) {
  const clean = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E\n]/g, ' ');
  const lines = [];
  clean(`${title}\n${author}\n\n${text}`).split('\n').forEach((para) => {
    let rest = para;
    while (rest.length > 88) { lines.push(rest.slice(0, 88)); rest = rest.slice(88); }
    lines.push(rest);
  });
  const pages = [];
  for (let i = 0; i < lines.length; i += 42) pages.push(lines.slice(i, i + 42));
  if (!pages.length) pages.push(['']);
  let pdf = '%PDF-1.4\n'; const offsets = [];
  const add = (body) => { offsets.push(pdf.length); pdf += `${offsets.length} 0 obj\n${body}\nendobj\n`; return offsets.length; };
  const fontId = 3 + pages.length * 2;
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  pages.forEach((pageLines, i) => {
    const contentId = 4 + i * 2;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`);
    const stream = `BT /F1 12 Tf 50 790 Td 16 TL ${pageLines.map((l) => `(${l.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')}) Tj T*`).join(' ')} ET`;
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const xref = pdf.length;
  pdf += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n `).join('\n')}\ntrailer << /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

async function imageJpeg(url) {
  if (!url) return null;
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const b64 = canvas.toDataURL('image/jpeg', 0.92).split(',')[1]; const bin = atob(b64); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, width: canvas.width, height: canvas.height };
  } catch { return null; }
}

async function makePrintPdf(o) {
  const mm = 72 / 25.4, bleed = 3 * mm, [fw, fh] = FORMAT_MM[o.format].map((v) => v * mm);
  const spine = Math.max(3, o.pages * (o.paperWeight / 100) * 0.045) * mm;
  const coverW = bleed * 2 + fw * 2 + spine, coverH = bleed * 2 + fh;
  const img = await imageJpeg(o.coverUrl);
  const chars = Math.max(28, Math.floor((FORMAT_MM[o.format][0] - o.margin * 2) / (o.fontSize * 0.19)));
  const rawLines = wrap(o.text || o.description || '', chars);
  const perPage = Math.max(12, Math.floor((FORMAT_MM[o.format][1] - o.margin * 2 - 12) / (o.fontSize * o.lineHeight * 0.36)));
  const interior = []; for (let i = 0; i < rawLines.length; i += perPage) interior.push(rawLines.slice(i, i + perPage)); if (!interior.length) interior.push(['']);
  const streams = [];
  const frontX = bleed + fw + spine, titleY = o.titlePos === 'top' ? coverH - bleed - 58 : o.titlePos === 'bottom' ? bleed + 105 : coverH / 2 + 45;
  let c = `${hexRgb(o.coverBg)} rg 0 0 ${coverW} ${coverH} re f `;
  c += `0 0 0 rg /GS12 gs ${bleed + fw} ${bleed} ${spine} ${fh} re f /GS100 gs `;
  if (img) c += `q ${frontX} ${bleed} ${fw} ${fh} re W n ${fw} 0 0 ${fh} ${frontX} ${bleed} cm /Im1 Do Q `;
  c += `${hexRgb(o.coverBg)} rg /GS28 gs ${frontX} ${bleed} ${fw} ${fh} re f /GS100 gs ${hexRgb(o.coverText)} rg `;
  wrap(o.title, 22).slice(0, 4).forEach((l, i) => { const size = 30; c += `BT /F1 ${size} Tf ${frontX + fw / 2 - l.length * size * 0.27} ${titleY - i * 34} Td (${pdfText(l)}) Tj ET `; });
  if (o.subtitle) c += `BT /F1 14 Tf ${frontX + fw / 2 - o.subtitle.length * 3.8} ${titleY - 105} Td (${pdfText(o.subtitle)}) Tj ET `;
  c += `BT /F1 16 Tf ${frontX + fw / 2 - o.author.length * 4.4} ${bleed + 34} Td (${pdfText(o.author)}) Tj ET `;
  wrap(o.backText || o.description, 38).slice(0, 18).forEach((l, i) => { c += `BT /F1 11 Tf ${bleed + 24} ${coverH - bleed - 48 - i * 16} Td (${pdfText(l)}) Tj ET `; });
  c += `BT /F1 9 Tf 0 1 -1 0 ${bleed + fw + spine / 2 + 3} ${coverH / 2 - (o.title.length + o.author.length) * 2.4} Tm (${pdfText(`${o.title}  ${o.author}`)}) Tj ET `;
  c += `0 0 0 RG 0.5 w ${bleed} 0 m ${bleed} ${bleed * 0.7} l S ${bleed} ${coverH} m ${bleed} ${coverH - bleed * 0.7} l S ${coverW - bleed} 0 m ${coverW - bleed} ${bleed * 0.7} l S ${coverW - bleed} ${coverH} m ${coverW - bleed} ${coverH - bleed * 0.7} l S`;
  streams.push({ w: coverW, h: coverH, stream: c });
  interior.forEach((lines, pi) => {
    let x = `${hexRgb(o.pageBg)} rg 0 0 ${fw + bleed * 2} ${fh + bleed * 2} re f 0.12 0.18 0.2 rg `;
    if (o.showHeader && o.header) x += `BT /F1 8 Tf ${bleed + o.margin * mm} ${fh + bleed - o.margin * mm * 0.55} Td (${pdfText(o.header)}) Tj ET `;
    lines.forEach((l, i) => { const chapter = /^(capitolo|chapter|#)/i.test(l); const size = chapter ? o.fontSize * 1.55 : o.fontSize; x += `BT /F1 ${size} Tf ${bleed + o.margin * mm} ${fh + bleed - o.margin * mm - 18 - i * o.fontSize * o.lineHeight} Td (${pdfText(l.replace(/^#\\s*/, ''))}) Tj ET `; });
    if (o.pageNumbers !== 'none') { const nx = o.pageNumbers === 'outer' && pi % 2 ? fw + bleed - o.margin * mm : o.pageNumbers === 'center' ? fw / 2 + bleed : bleed + o.margin * mm; x += `BT /F1 9 Tf ${nx} ${bleed + o.margin * mm * 0.55} Td (${pi + 1}) Tj ET `; }
    streams.push({ w: fw + bleed * 2, h: fh + bleed * 2, stream: x });
  });
  const enc = new TextEncoder(); const objects = [];
  const fontId = 3, imageId = img ? 4 : 0, firstPage = img ? 5 : 4;
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${streams.map((_, i) => `${firstPage + i * 2} 0 R`).join(' ')}] /Count ${streams.length} >>`;
  objects[fontId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
  if (img) objects[imageId] = { dict: `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>`, stream: img.bytes };
  streams.forEach((pg, i) => { const pid = firstPage + i * 2, cid = pid + 1; objects[pid] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pg.w.toFixed(2)} ${pg.h.toFixed(2)}] /TrimBox [${bleed} ${bleed} ${(pg.w - bleed).toFixed(2)} ${(pg.h - bleed).toFixed(2)}] /Contents ${cid} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> ${img ? `/XObject << /Im1 ${imageId} 0 R >>` : ''} /ExtGState << /GS12 << /Type /ExtGState /ca 0.12 >> /GS28 << /Type /ExtGState /ca 0.28 >> /GS100 << /Type /ExtGState /ca 1 >> >> >> >>`; objects[cid] = { dict: `<< /Length ${enc.encode(pg.stream).length} >>`, stream: enc.encode(pg.stream) }; });
  const parts = [enc.encode('%PDF-1.4\n')]; const offsets = [0]; let length = parts[0].length;
  for (let id = 1; id < objects.length; id++) { offsets[id] = length; const head = enc.encode(`${id} 0 obj\n${typeof objects[id] === 'string' ? objects[id] : objects[id].dict}\n`); parts.push(head); length += head.length; if (typeof objects[id] !== 'string') { const st = enc.encode('stream\n'); parts.push(st, objects[id].stream, enc.encode('\nendstream\n')); length += st.length + objects[id].stream.length + 11; } const end = enc.encode('endobj\n'); parts.push(end); length += end.length; }
  const xref = length; parts.push(enc.encode(`xref\n0 ${objects.length}\n0000000000 65535 f \n${offsets.slice(1).map((v) => `${String(v).padStart(10, '0')} 00000 n `).join('\n')}\ntrailer << /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`));
  return new Blob(parts, { type: 'application/pdf' });
}

export default function Libri() {
  const [user, setUser] = useState(null);
  const [title, setTitle] = useState('Il mio libro');
  const [author, setAuthor] = useState('');
  const [description, setDescription] = useState('');
  const [isbn, setIsbn] = useState('');
  const [genre, setGenre] = useState('Romanzo');
  const [qty, setQty] = useState(10);
  const [pages, setPages] = useState(120);
  const [format, setFormat] = useState('a5');
  const [color, setColor] = useState('bw');
  const [cover, setCover] = useState('soft');
  const [binding, setBinding] = useState('glue');
  const [ebook, setEbook] = useState(true);
  const [ebookPrice, setEbookPrice] = useState(4.99);
  const [sponsor, setSponsor] = useState(false);
  const [sponsorDays, setSponsorDays] = useState(7);
  const [rights, setRights] = useState(false);
  const [text, setText] = useState('');
  const [pdfMeta, setPdfMeta] = useState(null);
  const [coverUrl, setCoverUrl] = useState('');
  const [coverName, setCoverName] = useState('');
  const [message, setMessage] = useState('');
  const [subtitle, setSubtitle] = useState(''); const [backText, setBackText] = useState('');
  const [coverBg, setCoverBg] = useState('#087f83'); const [coverText, setCoverText] = useState('#ffffff'); const [pageBg, setPageBg] = useState('#ffffff');
  const [titlePos, setTitlePos] = useState('center'); const [paper, setPaper] = useState('matte'); const [paperWeight, setPaperWeight] = useState(80); const [coverFinish, setCoverFinish] = useState('matte');
  const [margin, setMargin] = useState(18); const [fontSize, setFontSize] = useState(11); const [lineHeight, setLineHeight] = useState(1.45);
  const [header, setHeader] = useState(''); const [showHeader, setShowHeader] = useState(true); const [pageNumbers, setPageNumbers] = useState('outer');
  const [coverMeta, setCoverMeta] = useState(null); const [rotate, setRotate] = useState(-18);

  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUser(data?.user || null)).catch(() => {}); }, []);
  const realAccount = Boolean(user?.email && !user?.is_anonymous);
  const est = useMemo(() => estimateBook({ qty, pages, format, color, cover, binding, paper, paperWeight, coverFinish, ebook, sponsorDays: sponsor ? sponsorDays : 0 }), [qty, pages, format, color, cover, binding, paper, paperWeight, coverFinish, ebook, sponsor, sponsorDays]);

  async function onPdf(file) {
    if (!file) return;
    let detected = null;
    try {
      const buf = await file.slice(0, 2000000).text();
      const matches = buf.match(/\/Type\s*\/Page[^s]/g);
      if (matches?.length) detected = matches.length;
    } catch {}
    setPdfMeta({ name: file.name, size: file.size, pages: detected });
    if (detected) setPages(Math.min(1000, detected));
  }

  function downloadPdf() {
    const blob = makePdf(title, author, text || description);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'libro'}.pdf`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  const spineMm = Math.max(3, pages * (paperWeight / 100) * 0.045);
  const coverDpi = coverMeta ? Math.round(coverMeta.width / (FORMAT_MM[format][0] / 25.4)) : null;
  const warnings = [coverDpi && coverDpi < 200 ? `Immagine copertina circa ${coverDpi} DPI: per stampa nitida servono almeno 200-300 DPI.` : null, pages % 2 ? 'Pagine dispari: la tipografia può aggiungere una pagina bianca finale.' : null, margin < 12 ? 'Margini sotto 12 mm: testo troppo vicino al taglio/rilegatura.' : null, spineMm < 5 ? 'Dorso sottile: testo sul dorso potrebbe non essere leggibile.' : null, 'Abbondanza inclusa: 3 mm per lato; tieni testi importanti ad almeno 5 mm dal taglio.'].filter(Boolean);
  async function downloadPrintPdf() { const blob = await makePrintPdf({ title, author, subtitle, backText, description, text, format, pages, paperWeight, coverBg, coverText, pageBg, titlePos, coverUrl, margin, fontSize, lineHeight, header: header || title, showHeader, pageNumbers }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'libro'}-stampa.pdf`; a.click(); URL.revokeObjectURL(a.href); }
  function saveDraft() {
    if (!realAccount) { setMessage('Per preparare la bozza Shop serve un account vero RiverSpend (email), non ospite.'); return; }
    if (!rights) { setMessage('Conferma prima diritti d’autore: libro tuo o con licenza.'); return; }
    const draft = { title, author, genre, description, isbn, qty, pages, format, color, cover, binding, layout: { subtitle, backText, coverBg, coverText, pageBg, titlePos, paper, paperWeight, coverFinish, margin, fontSize, lineHeight, header, showHeader, pageNumbers, spineMm }, ebook, ebookPrice, sponsor, sponsorDays, pdfMeta, coverName, coverMeta, estimate: est, status: 'bozza-shop-non-pubblicata', savedAt: new Date().toISOString() };
    try { localStorage.setItem('riverspend-book-draft', JSON.stringify(draft)); } catch {}
    setMessage('Bozza Shop salvata su questo dispositivo. Non è ancora in vendita: pagamenti/download si attivano solo con circuiti veri, partita IVA e revisione diritti.');
  }

  return <>
    <Head><title>Libri | RiverSpend</title><meta name="description" content="Stampa libri, crea PDF, vendi su RiverSpendShop con RS Sponsor." /></Head>
    <main style={{ minHeight: '100vh', background: 'linear-gradient(180deg,#fff3d6,#e8fbfa 430px,#fff)', color: '#173b43', fontFamily: 'Arial,Helvetica,sans-serif', padding: '22px 14px 50px' }}>
      <div style={{ maxWidth: 980, margin: 'auto' }}>
        <a href="/" style={{ color: '#087f83', fontWeight: 800, textDecoration: 'none' }}>← RiverSpend</a>
        <header style={{ ...card, marginTop: 14, background: 'rgba(255,255,255,.94)' }}>
          <div style={{ fontSize: 12, letterSpacing: 2, fontWeight: 900, color: '#b7791f' }}>📚 RIVERSPEND LIBRI · RS SPONSOR</div>
          <h1 style={{ margin: '8px 0' }}>Stampa il tuo libro o vendilo in PDF</h1>
          <p style={{ lineHeight: 1.6 }}>Collegata a <a href="/riverspend-sprint">RiverSpend sPrint</a>, la stampa esistente: nessun doppione. Preventivo trasparente da <strong>1 a 100 copie</strong> e <strong>1 a 1000 pagine</strong>: il costo cresce con pagine, formato, colore, copertina e rilegatura. Puoi anche creare il PDF, preparare la vendita su <strong>RiverSpendShop</strong> e sponsorizzarlo con <strong>RS Sponsor</strong>.</p>
          <p style={{ background: '#fff8e1', border: '1px solid #f2d492', borderRadius: 14, padding: 12, lineHeight: 1.55 }}><strong>Stima, non prezzo definitivo.</strong> Tariffe base configurabili da confermare con tipografia e costi reali. Nessun pagamento attivo finché circuiti veri, partita IVA e revisione legale/fiscale non sono pronti. Il libro resta tuo: <a href="/diritti-autore">diritti d’autore</a>.</p>
        </header>

        <nav style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:16}}>{[['🛒 Compra libri','/categorie'],['🏷️ Vendi un libro','/vendi'],['🖨️ RiverSpend sPrint','/riverspend-sprint'],['📣 RS Sponsor','/rs-spons']].map(([t,h])=><a key={h} href={h} style={{background:'#087f83',color:'#fff',padding:'12px 16px',borderRadius:999,fontWeight:900,textDecoration:'none'}}>{t}</a>)}</nav>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,320px),1fr))', gap: 16, marginTop: 16 }}>
          <section style={card}>
            <h2>1 · Libro e copertina</h2>
            <label style={label}>Titolo</label><input style={input} value={title} onChange={(e) => setTitle(e.target.value)} />
            <label style={label}>Autore</label><input style={input} value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Nome autore" />
            <label style={label}>Descrizione</label><textarea style={input} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
            <label style={label}>Genere</label><select style={input} value={genre} onChange={(e) => setGenre(e.target.value)}>{['Romanzo','Giallo','Fantasy','Fantascienza','Horror','Amore','Biografia','Storia','Scienza','Bambini','Fumetti e manga','Poesia','Cucina','Sport','Scuola','Altro'].map(g=><option key={g}>{g}</option>)}</select>
            <label style={label}>ISBN (facoltativo)</label><input style={input} value={isbn} onChange={(e) => setIsbn(e.target.value)} />
            <label style={label}>PDF del libro</label>
            <input style={input} type="file" accept="application/pdf" onChange={(e) => onPdf(e.target.files?.[0])} />
            {pdfMeta && <p>📄 {pdfMeta.name} · {(pdfMeta.size / 1024 / 1024).toFixed(2)} MB{pdfMeta.pages ? ` · circa ${pdfMeta.pages} pagine rilevate` : ' · pagine da confermare sotto'}</p>}
            <label style={label}>Copertina (immagine)</label>
            <input style={input} type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) { const url = URL.createObjectURL(f); setCoverName(f.name); setCoverUrl(url); const i = new Image(); i.onload = () => setCoverMeta({ width: i.naturalWidth, height: i.naturalHeight, size: f.size }); i.src = url; } }} />
            {coverUrl && <img src={coverUrl} alt="Anteprima copertina" style={{ width: 180, maxWidth: '100%', borderRadius: 14, marginTop: 12, boxShadow: '0 10px 28px rgba(0,0,0,.18)' }} />}
            <label style={label}>Oppure scrivi qui e crea il PDF</label>
            <textarea style={input} rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Capitolo 1…" />
            <button onClick={downloadPdf} style={{ marginTop: 12, padding: '12px 16px', border: 0, borderRadius: 999, background: '#087f83', color: '#fff', fontWeight: 800 }}>⬇️ Crea e scarica PDF</button>
          </section>

          <section style={card}>
            <h2>2 · Stampa e preventivo</h2>
            <label style={label}>Copie: {qty} (1–100)</label>
            <input style={{ width: '100%' }} type="range" min="1" max="100" value={qty} onChange={(e) => setQty(Number(e.target.value))} />
            <input style={input} type="number" min="1" max="100" value={qty} onChange={(e) => setQty(Math.min(100, Math.max(1, Number(e.target.value) || 1)))} />
            <label style={label}>Pagine: {pages} (1–1000)</label>
            <input style={{ width: '100%' }} type="range" min="1" max="1000" value={pages} onChange={(e) => setPages(Number(e.target.value))} />
            <input style={input} type="number" min="1" max="1000" value={pages} onChange={(e) => setPages(Math.min(1000, Math.max(1, Number(e.target.value) || 1)))} />
            <label style={label}>Formato</label>
            <select style={input} value={format} onChange={(e) => setFormat(e.target.value)}><option value="pocket">Tascabile</option><option value="a5">A5</option><option value="square">Quadrato</option><option value="a4">A4 grande</option></select>
            <label style={label}>Interno</label>
            <select style={input} value={color} onChange={(e) => setColor(e.target.value)}><option value="bw">Bianco e nero</option><option value="color">Colori</option></select>
            <label style={label}>Copertina</label>
            <select style={input} value={cover} onChange={(e) => setCover(e.target.value)}><option value="soft">Morbida</option><option value="hard">Rigida</option><option value="dust">Rigida con sovraccoperta</option></select>
            <label style={label}>Rilegatura</label>
            <select style={input} value={binding} onChange={(e) => setBinding(e.target.value)}><option value="glue">Brossura incollata</option><option value="spiral">Spirale</option><option value="sewn">Cucita</option></select>

            <div style={{ background: '#eefaf9', borderRadius: 16, padding: 16, marginTop: 18, lineHeight: 1.7 }}>
              <div>Pagine per copia: <strong>{eur(est.pageCost)}</strong></div>
              <div>Finitura copertina per copia: <strong>{eur(est.finishCost)}</strong></div><div>Costo per copia: <strong>{eur(est.perCopy)}</strong>{est.discount ? ` (sconto quantità ${Math.round(est.discount * 100)}%)` : ''}</div>
              <div>Preparazione stampa: <strong>{eur(est.setupPrint)}</strong></div>
              <div>Stampa {est.qty} copie: <strong>{eur(est.printTotal)}</strong></div>
              {ebook && <div>Preparazione PDF/download: <strong>{eur(est.ebookTotal)}</strong></div>}
              {sponsor && <div>RS Sponsor {sponsorDays} giorni: <strong>{eur(est.sponsorTotal)}</strong></div>}
              <div style={{ fontSize: 24, fontWeight: 900, color: '#087f83' }}>Totale stimato {eur(est.total)}</div>
              <small>Spedizione, IVA e costi tipografia definitivi esclusi finché non confermati.</small>
            </div>
          </section>

          <section style={card}>
            <h2>3 · Vendita Shop, download e sponsor</h2>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 700 }}><input type="checkbox" checked={ebook} onChange={(e) => setEbook(e.target.checked)} /> Vendita PDF con download su RiverSpendShop</label>
            <label style={label}>Prezzo download (€)</label>
            <input style={input} type="number" min="0" step="0.01" value={ebookPrice} onChange={(e) => setEbookPrice(Number(e.target.value) || 0)} />
            <p style={{ lineHeight: 1.6 }}>Divisione proposta a ogni vendita: autore <strong>{Math.round(BOOK_RATES.authorShare * 100)}%</strong> ({eur(ebookPrice * BOOK_RATES.authorShare)}), RiverSpend <strong>40%</strong>. Nessuna promessa di vendita.</p>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 700 }}><input type="checkbox" checked={sponsor} onChange={(e) => setSponsor(e.target.checked)} /> RS Sponsor: metti in evidenza il libro</label>
            {sponsor && <><label style={label}>Giorni sponsor</label><input style={input} type="number" min="1" max="90" value={sponsorDays} onChange={(e) => setSponsorDays(Math.min(90, Math.max(1, Number(e.target.value) || 1)))} /></>}
            <p style={{ lineHeight: 1.6 }}>Sponsor solo con tuo consenso, etichetta “Sponsorizzato”, niente vendita di dati personali. <a href="/rs-spons">RS Sponsor</a> · <a href="/guadagni-creatori">Guadagni creatori</a></p>
            <label style={{ display: 'flex', gap: 10, lineHeight: 1.5 }}><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} /> Confermo: il libro e la copertina sono miei o ho licenza per stamparli e venderli.</label>
            <p>{realAccount ? `✅ Account vero: ${user.email}` : '⚠️ Per la bozza Shop serve account vero RiverSpend, non ospite.'}</p>
            <button onClick={saveDraft} style={{ padding: '13px 18px', border: 0, borderRadius: 999, background: '#b7791f', color: '#fff', fontWeight: 900 }}>📚 Prepara bozza RiverSpendShop</button>
            {message && <p style={{ background: '#eefaf9', borderRadius: 14, padding: 12, lineHeight: 1.55 }}>{message}</p>}
          </section>
        </div>

        <section style={{ ...card, marginTop: 16 }}>
          <h2>🎨 Crea layout stampa: copertina e pagine</h2>
          <p style={{ lineHeight: 1.6 }}>Editor RiverSpend sPrint: fronte, dorso e retro, interno con margini/capitoli/numeri pagina, carta e finiture. Anteprima 2D/3D e PDF stampa con <strong>abbondanza 3 mm</strong> e segni di taglio.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 18 }}>
            <div>
              <label style={label}>Sottotitolo</label><input style={input} value={subtitle} onChange={(e)=>setSubtitle(e.target.value)} />
              <label style={label}>Testo retro copertina</label><textarea style={input} rows={4} value={backText} onChange={(e)=>setBackText(e.target.value)} placeholder="Sinossi, citazione, prezzo…" />
              <label style={label}>Posizione titolo</label><select style={input} value={titlePos} onChange={(e)=>setTitlePos(e.target.value)}><option value="top">Alto</option><option value="center">Centro</option><option value="bottom">Basso</option></select>
              <div style={{display:'flex',gap:14,flexWrap:'wrap'}}><label style={label}>Sfondo copertina <input type="color" value={coverBg} onChange={(e)=>setCoverBg(e.target.value)} /></label><label style={label}>Testo copertina <input type="color" value={coverText} onChange={(e)=>setCoverText(e.target.value)} /></label><label style={label}>Sfondo pagina <input type="color" value={pageBg} onChange={(e)=>setPageBg(e.target.value)} /></label></div>
              <label style={label}>Carta interno</label><select style={input} value={paper} onChange={(e)=>setPaper(e.target.value)}><option value="matte">Opaca</option><option value="glossy">Lucida</option><option value="recycled">Riciclata</option><option value="cream">Avorio</option></select>
              <label style={label}>Grammatura carta</label><select style={input} value={paperWeight} onChange={(e)=>setPaperWeight(Number(e.target.value))}>{[80,100,120,150].map(g=><option key={g} value={g}>{g} g/m²</option>)}</select>
              <label style={label}>Finitura copertina</label><select style={input} value={coverFinish} onChange={(e)=>setCoverFinish(e.target.value)}><option value="none">Nessuna</option><option value="matte">Opaca</option><option value="glossy">Lucida</option><option value="softtouch">Soft touch vellutata</option></select>
            </div>
            <div>
              <label style={label}>Margini interno: {margin} mm</label><input style={{width:'100%'}} type="range" min="10" max="30" value={margin} onChange={(e)=>setMargin(Number(e.target.value))} />
              <label style={label}>Dimensione testo: {fontSize} pt</label><input style={{width:'100%'}} type="range" min="9" max="16" step="0.5" value={fontSize} onChange={(e)=>setFontSize(Number(e.target.value))} />
              <label style={label}>Interlinea: {lineHeight}</label><input style={{width:'100%'}} type="range" min="1.1" max="1.9" step="0.05" value={lineHeight} onChange={(e)=>setLineHeight(Number(e.target.value))} />
              <label style={label}>Intestazione pagine</label><input style={input} value={header} onChange={(e)=>setHeader(e.target.value)} placeholder={title} />
              <label style={{display:'flex',gap:10,marginTop:12,fontWeight:700}}><input type="checkbox" checked={showHeader} onChange={(e)=>setShowHeader(e.target.checked)} /> Mostra intestazione</label>
              <label style={label}>Numeri pagina</label><select style={input} value={pageNumbers} onChange={(e)=>setPageNumbers(e.target.value)}><option value="outer">Esterno</option><option value="center">Centro</option><option value="inner">Interno</option><option value="none">Nascosti</option></select>
              <p>📐 Formato {FORMAT_MM[format][0]}×{FORMAT_MM[format][1]} mm · dorso stimato <strong>{spineMm.toFixed(1)} mm</strong>{coverMeta ? ` · immagine ${coverMeta.width}×${coverMeta.height}px, circa ${coverDpi} DPI` : ''}</p>
              <div style={{background:'#fff8e1',borderRadius:14,padding:12,lineHeight:1.55}}><strong>Controlli stampa</strong>{warnings.map(w=><div key={w}>⚠️ {w}</div>)}</div>
              <button onClick={downloadPrintPdf} style={{marginTop:14,padding:'13px 18px',border:0,borderRadius:999,background:'#087f83',color:'#fff',fontWeight:900}}>⬇️ Esporta PDF stampa copertina + interno</button>
            </div>
            <div>
              <strong>Anteprima 2D · retro | dorso | fronte</strong>
              <div style={{display:'flex',height:300,marginTop:10,borderRadius:12,overflow:'hidden',boxShadow:'0 14px 34px rgba(0,0,0,.2)',background:coverBg,color:coverText}}>
                <div style={{flex:1,padding:16,fontSize:13,lineHeight:1.5}}>{backText || description || 'Retro copertina'}</div>
                <div style={{width:Math.max(18,spineMm*2),background:'rgba(0,0,0,.22)',writingMode:'vertical-rl',textAlign:'center',padding:'12px 2px',fontSize:12,fontWeight:800}}>{title} · {author}</div>
                <div style={{flex:1,padding:18,textAlign:'center',display:'flex',flexDirection:'column',justifyContent:titlePos==='top'?'flex-start':titlePos==='bottom'?'flex-end':'center',backgroundImage:coverUrl?`linear-gradient(rgba(0,0,0,.18),rgba(0,0,0,.18)),url(${coverUrl})`:'none',backgroundSize:'cover',backgroundPosition:'center'}}><div style={{fontSize:28,fontWeight:900,lineHeight:1.15}}>{title}</div>{subtitle&&<div style={{marginTop:10}}>{subtitle}</div>}<div style={{marginTop:28,fontWeight:800}}>{author}</div></div>
              </div>
              <strong style={{display:'block',marginTop:18}}>Anteprima 3D</strong>
              <div style={{perspective:700,padding:'24px 0 8px',textAlign:'center'}}><div style={{width:190,height:270,margin:'auto',borderRadius:'4px 14px 14px 4px',background:coverUrl?`linear-gradient(rgba(0,0,0,.15),rgba(0,0,0,.15)),url(${coverUrl}) center/cover`:coverBg,color:coverText,transform:`rotateY(${rotate}deg) rotateX(4deg)`,boxShadow:'-18px 22px 34px rgba(0,0,0,.28)',display:'flex',flexDirection:'column',justifyContent:'center',padding:18,boxSizing:'border-box'}}><b style={{fontSize:25}}>{title}</b><span>{author}</span><small>{coverFinish==='glossy'?'✨ Lucida':coverFinish==='softtouch'?'🤲 Soft touch':coverFinish==='matte'?'Opaca':'Senza finitura'}</small></div></div>
              <input style={{width:'100%'}} type="range" min="-45" max="45" value={rotate} onChange={(e)=>setRotate(Number(e.target.value))} aria-label="Ruota anteprima 3D" />
              <div style={{background:pageBg,border:'1px solid #ddd',borderRadius:10,padding:margin,lineHeight:lineHeight,fontSize:fontSize+3,minHeight:150}}><small>{showHeader?(header||title):''}</small><h3>Capitolo 1</h3><p>{(text||description||'Anteprima pagina interna con margini, intestazione e numero pagina.').slice(0,420)}</p><div style={{textAlign:pageNumbers==='center'?'center':pageNumbers==='inner'?'left':'right'}}>{pageNumbers!=='none'?'1':''}</div></div>
            </div>
          </div>
        </section>
        <footer style={{ marginTop: 24, color: '#54777b', fontSize: 13, lineHeight: 1.6 }}>RiverSpend Libri · stampa, PDF, download e RS Sponsor saranno attivati con pagamenti veri e revisione legale/fiscale. Anteprima bozza: {title}{author ? ` di ${author}` : ''}.</footer>
      </div>
    </main>
  </>;
}
