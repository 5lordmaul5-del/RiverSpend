import Head from 'next/head';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { BOOK_RATES, estimateBook, eur } from '../lib/riverspend-books';

const input = { width: '100%', padding: '11px 12px', borderRadius: 12, border: '1px solid #b8e5e1', fontSize: 16, boxSizing: 'border-box', background: '#fff' };
const card = { background: '#fff', border: '1px solid #c5e8e4', borderRadius: 20, padding: 20 };
const label = { display: 'block', fontWeight: 700, margin: '14px 0 6px', color: '#14555a' };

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

  useEffect(() => { supabase.auth.getUser().then(({ data }) => setUser(data?.user || null)).catch(() => {}); }, []);
  const realAccount = Boolean(user?.email && !user?.is_anonymous);
  const est = useMemo(() => estimateBook({ qty, pages, format, color, cover, binding, ebook, sponsorDays: sponsor ? sponsorDays : 0 }), [qty, pages, format, color, cover, binding, ebook, sponsor, sponsorDays]);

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

  function saveDraft() {
    if (!realAccount) { setMessage('Per preparare la bozza Shop serve un account vero RiverSpend (email), non ospite.'); return; }
    if (!rights) { setMessage('Conferma prima diritti d’autore: libro tuo o con licenza.'); return; }
    const draft = { title, author, genre, description, isbn, qty, pages, format, color, cover, binding, ebook, ebookPrice, sponsor, sponsorDays, pdfMeta, coverName, estimate: est, status: 'bozza-shop-non-pubblicata', savedAt: new Date().toISOString() };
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
            <input style={input} type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setCoverName(f.name); setCoverUrl(URL.createObjectURL(f)); } }} />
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
              <div>Costo per copia: <strong>{eur(est.perCopy)}</strong>{est.discount ? ` (sconto quantità ${Math.round(est.discount * 100)}%)` : ''}</div>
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
        <footer style={{ marginTop: 24, color: '#54777b', fontSize: 13, lineHeight: 1.6 }}>RiverSpend Libri · stampa, PDF, download e RS Sponsor saranno attivati con pagamenti veri e revisione legale/fiscale. Anteprima bozza: {title}{author ? ` di ${author}` : ''}.</footer>
      </div>
    </main>
  </>;
}
