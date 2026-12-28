'use client';
import { useEffect, useState } from 'react';

// Personalizzazione stile Facebook, ma solo con consenso "Personalizzazione e pubblicità".
// Interessi salvati sul dispositivo: ricerche e categorie guardate. Nessun dato venduto.
const CONSENT_KEY = 'riverspend-cookie-preferences-v1';
const INTERESTS_KEY = 'riverspend-interests-v1';

function adsAllowed() {
  try { return JSON.parse(localStorage.getItem(CONSENT_KEY) || '{}')?.ads === true; } catch { return false; }
}
function loadInterests() {
  try { return JSON.parse(localStorage.getItem(INTERESTS_KEY) || '[]'); } catch { return []; }
}
function saveInterest(word) {
  const w = String(word || '').trim().toLowerCase();
  if (!w || w.length < 3) return;
  const list = loadInterests().filter(x => x !== w);
  list.unshift(w);
  try { localStorage.setItem(INTERESTS_KEY, JSON.stringify(list.slice(0, 12))); } catch {}
}

export default function RecommendedForYou() {
  const [items, setItems] = useState([]);
  const [interests, setInterests] = useState([]);

  useEffect(() => {
    if (!adsAllowed()) return;
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) saveInterest(q);
    const onClick = e => {
      const el = e.target.closest('a,button');
      if (!el) return;
      const href = el.getAttribute && el.getAttribute('href');
      if (href && href.includes('category=')) saveInterest(decodeURIComponent(href.split('category=')[1].split('&')[0]));
    };
    document.addEventListener('click', onClick);
    const mine = loadInterests();
    setInterests(mine);
    fetch('/api/products').then(r => r.json()).then(data => {
      const products = Array.isArray(data) ? data : (data.products || []);
      const scored = products.map(p => {
        const text = ((p.name || '') + ' ' + (p.category || '') + ' ' + (p.description || '')).toLowerCase();
        const score = mine.reduce((s, w) => s + (text.includes(w) ? 1 : 0), 0);
        return { p, score };
      }).sort((a, b) => b.score - a.score);
      setItems(scored.slice(0, 8).map(x => x.p));
    }).catch(() => {});
    return () => document.removeEventListener('click', onClick);
  }, []);

  if (!items.length) return null;
  return (
    <section aria-label="Consigliati per te" className="mx-auto max-w-6xl px-2 py-4 sm:px-4">
      <h2 className="text-2xl font-bold">🎯 Per te{interests.length ? ' — in base a ciò che guardi' : ''}</h2>
      <div style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: '12px 2px' }}>
        {items.map(p => (
          <a key={p.id} href={'/prodotto/' + p.id} style={{ minWidth: 170, maxWidth: 170, textDecoration: 'none', color: 'inherit', background: '#fff', borderRadius: 14, padding: 10, boxShadow: '0 2px 10px rgba(0,0,0,.12)' }}>
            {p.image ? <img src={p.image} alt={p.name || ''} style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 10 }} /> : null}
            <div style={{ fontWeight: 700, marginTop: 8 }}>{p.name}</div>
            <div>{p.price != null ? Number(p.price).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }) : ''}</div>
          </a>
        ))}
      </div>
    </section>
  );
}
