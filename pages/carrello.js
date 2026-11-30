import { useEffect, useState } from 'react';
import Link from 'next/link';
import { readRiverCart, writeRiverCart, updateRiverCartQuantity, removeRiverCartItem, riverCartSubtotal } from '../lib/river-cart.mjs';

export default function Carrello() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const local = readRiverCart(localStorage);
      setItems(local.length ? local : readRiverCart(sessionStorage));
    } catch {
      setItems([]);
    }
  }, []);

  function persist(next) {
    setError('');
    try {
      const saved = writeRiverCart(localStorage, next);
      writeRiverCart(sessionStorage, saved);
      setItems(saved);
    } catch {
      setError('Non è stato possibile salvare il carrello su questo dispositivo.');
    }
  }

  function changeQuantity(item, delta) {
    persist(updateRiverCartQuantity(items, item.id, item.variantName, Number(item.quantity || 1) + delta));
  }

  function remove(item) {
    persist(removeRiverCartItem(items, item.id, item.variantName));
  }

  const total = riverCartSubtotal(items);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-teal-700 underline">← Torna al RiverSpendShop</Link>
        <header className="mt-6">
          <p className="text-sm font-black uppercase tracking-[.2em] text-teal-700">RiverSpendShop</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">🛒 Il mio carrello</h1>
          <p className="mt-2 text-slate-600">{items.reduce((sum, item) => sum + item.quantity, 0)} pezzi · Subtotale prodotti € {total.toFixed(2)}</p>
        </header>

        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">{error}</p>}

        {!items.length ? (
          <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
            <h2 className="text-lg font-bold">Il carrello è vuoto</h2>
            <p className="mt-2 text-sm text-slate-600">Aggiungi prodotti dal RiverSpendShop. Gli articoli nella Rete e nei Desideri restano separati.</p>
            <Link href="/" className="mt-5 inline-flex rounded-xl bg-teal-600 px-5 py-3 font-bold text-white">Esplora prodotti</Link>
          </section>
        ) : (
          <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
            <section className="space-y-4">
              {items.map((item) => (
                <article key={String(item.id) + '::' + String(item.variantName || '')} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="grid gap-4 p-4 sm:grid-cols-[120px_1fr]">
                    {item.image ? <img src={item.image} alt={item.title || 'Prodotto'} className="h-32 w-full rounded-xl object-cover sm:w-28" /> : <div className="flex h-32 items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500 sm:w-28">Foto non disponibile</div>}
                    <div>
                      <h2 className="font-bold">{item.title || 'Prodotto'}</h2>
                      {item.variantName && <p className="mt-1 text-sm font-semibold text-teal-800">Variante: {item.variantName}</p>}
                      <p className="mt-2 text-sm text-slate-600">€ {Number(item.price || 0).toFixed(2)} / pezzo</p>
                      <div className="mt-3 flex items-center gap-3">
                        <button type="button" aria-label="Diminuisci quantità" disabled={item.quantity <= 1} onClick={() => changeQuantity(item, -1)} className="rounded-lg border px-3 py-2 text-lg font-black disabled:opacity-40">−</button>
                        <span className="min-w-8 text-center font-black">{item.quantity}</span>
                        <button type="button" aria-label="Aumenta quantità" disabled={Number(item.stock) > 0 && item.quantity >= Number(item.stock)} onClick={() => changeQuantity(item, 1)} className="rounded-lg border px-3 py-2 text-lg font-black disabled:opacity-40">+</button>
                      </div>
                      <p className="mt-2 font-black text-teal-700">Subtotale: € {(Number(item.price || 0) * item.quantity).toFixed(2)}</p>
                      <button type="button" onClick={() => remove(item)} className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700">Rimuovi</button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
            <aside className="h-fit rounded-2xl border border-teal-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-black">Riepilogo</h2>
              <div className="mt-3 flex justify-between gap-4 text-sm"><span>Prodotti</span><strong>€ {total.toFixed(2)}</strong></div>
              <p className="mt-2 text-xs leading-5 text-slate-500">Spedizione e modalità di consegna vengono confermate prima del pagamento.</p>
              <Link href="/checkout" className="mt-5 flex min-h-12 items-center justify-center rounded-xl bg-teal-600 px-5 py-3 text-center font-extrabold text-white">Vai al Checkout</Link>
              <Link href="/" className="mt-3 block text-center text-sm font-semibold text-teal-700 underline">Continua a comprare</Link>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
