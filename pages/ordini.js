import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { orderStatusLabel, paymentStatusLabel, formatOrderMoney, formatOrderDate } from '../lib/river-orders.mjs';

const PAYMENT_METHOD_LABELS = {
  cash_on_delivery: 'Contrassegno',
  postepay: 'PostePay (in attesa di verifica)',
  bank_transfer: 'Bonifico (in attesa di verifica)',
  paypal: 'PayPal',
};

const DELIVERY_METHOD_LABELS = {
  home_delivery: 'Consegna a domicilio',
  seller_shop: 'Ritiro al punto vendita',
  river_hub: 'RiverSpend Hub',
  pickup_point: 'Punto di ritiro',
  locker: 'Locker',
  seller_pickup: 'Ritiro presso venditore',
  scheduled_delivery: 'Consegna programmata',
  rs_local: 'RS Local · consegna concordata',
};

async function fetchOrdersForBuyer(userId) {
  const { data, error } = await supabase
    .from('orders')
    .select('id,created_at,status,payment_status,payment_method,delivery_method,delivery_status,total,currency')
    .eq('buyer_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return { orders: [], error, itemError: null };

  const orders = Array.isArray(data) ? data : [];
  if (!orders.length) return { orders: [], error: null, itemError: null };
  const ids = orders.map((order) => order.id).filter(Boolean);
  if (!ids.length) return { orders, error: null, itemError: null };

  const { data: items, error: itemError } = await supabase
    .from('order_items')
    .select('order_id,product_name,variant_name,unit_price,quantity,subtotal')
    .in('order_id', ids);
  const itemsByOrder = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const key = String(item.order_id);
    if (!itemsByOrder.has(key)) itemsByOrder.set(key, []);
    itemsByOrder.get(key).push(item);
  }
  return {
    orders: orders.map((order) => ({ ...order, items: itemsByOrder.get(String(order.id)) || [] })),
    error: null,
    itemError,
  };
}

export default function Ordini() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [itemError, setItemError] = useState('');

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error: authError }) => {
      if (!active) return;
      if (authError && supabaseConfigured) setError(authError.message || 'Impossibile verificare la sessione.');
      setSession(data?.session || null);
      setAuthReady(true);
    }).catch((authError) => {
      if (!active) return;
      setError(authError?.message || 'Impossibile verificare la sessione.');
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession || null);
    });
    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const userId = session?.user?.id;
    if (!authReady) return () => { active = false; };
    if (!userId) {
      setOrders([]);
      setItemError('');
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setError('');
    fetchOrdersForBuyer(userId).then((result) => {
      if (!active) return;
      if (result.error) {
        setError(result.error.message || 'Impossibile caricare gli ordini.');
        setOrders([]);
      } else {
        setOrders(result.orders);
        setItemError(result.itemError?.message || '');
      }
    }).catch((loadError) => {
      if (active) setError(loadError?.message || 'Impossibile caricare gli ordini.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [session?.user?.id, authReady]);

  async function refreshOrders() {
    if (!session?.user?.id || loading) return;
    setLoading(true);
    setError('');
    try {
      const result = await fetchOrdersForBuyer(session.user.id);
      if (result.error) throw result.error;
      setOrders(result.orders);
      setItemError(result.itemError?.message || '');
    } catch (loadError) {
      setError(loadError?.message || 'Impossibile aggiornare gli ordini.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-4xl">
        <Link href="/" className="text-teal-700 underline">← RiverSpendShop</Link>
        <section className="mt-6 rounded-3xl border border-teal-200 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-black uppercase tracking-[0.2em] text-teal-700">RiverSpendShop</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">📦 I miei ordini</h1>
          <p className="mt-3 leading-7 text-slate-600">Consulta gli ordini del tuo account e lo stato di pagamento e consegna. Questa pagina è in sola lettura: non effettua pagamenti, cancellazioni o modifiche agli ordini.</p>

          {!authReady ? <p role="status" className="mt-6 rounded-xl bg-slate-50 p-4">Verifica dell'accesso…</p> : !session?.user ? (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-amber-950">Accedi per vedere i tuoi ordini.</p>
              <p className="mt-2 text-sm text-amber-900">Se non hai ancora effettuato l'accesso, usa il link email del tuo profilo.</p>
              <Link href="/profilo" className="mt-4 inline-block rounded-xl bg-teal-700 px-4 py-3 font-bold text-white">Accedi al profilo</Link>
            </div>
          ) : !supabaseConfigured ? (
            <p role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">Backend non configurato: gli ordini non sono disponibili in questa build.</p>
          ) : (
            <>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600">Account: <strong>{session.user.email || 'autenticato'}</strong> · ultimi 50 ordini</p>
                <button type="button" onClick={refreshOrders} disabled={loading} className="rounded-xl border border-teal-700 px-4 py-2 font-bold text-teal-800 disabled:opacity-50">{loading ? 'Aggiornamento…' : 'Aggiorna ordini'}</button>
              </div>
              {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">{error}</p>}
              {itemError && <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">Gli ordini sono caricati, ma i dettagli degli articoli non sono disponibili: {itemError}</p>}
              {loading && !orders.length ? <p role="status" className="mt-6 rounded-xl bg-slate-50 p-4">Caricamento ordini…</p> : !orders.length && !error ? (
                <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <p className="font-bold">Non risultano ordini per questo account.</p>
                  <Link href="/" className="mt-3 inline-block text-teal-700 underline">Esplora RiverSpendShop</Link>
                </div>
              ) : (
                <div className="mt-6 space-y-4">
                  {orders.map((order) => (
                    <article key={order.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div><h2 className="font-black">Ordine #{String(order.id).slice(0, 8)}</h2><p className="mt-1 text-sm text-slate-500">{formatOrderDate(order.created_at)}</p></div>
                        <strong className="text-lg text-teal-800">{formatOrderMoney(order.total, order.currency || 'EUR')}</strong>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">Ordine: {orderStatusLabel(order.status)}</span>
                        <span className={order.payment_status === 'paid' ? 'rounded-full bg-emerald-100 px-3 py-1 text-emerald-800' : 'rounded-full bg-amber-100 px-3 py-1 text-amber-900'}>Pagamento: {paymentStatusLabel(order.payment_status)}</span>
                        {order.delivery_status && <span className="rounded-full bg-blue-100 px-3 py-1 text-blue-900">Consegna: {orderStatusLabel(order.delivery_status)}</span>}
                      </div>
                      <div className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-700">
                        <p><strong>Pagamento:</strong> {PAYMENT_METHOD_LABELS[order.payment_method] || (order.payment_method ? String(order.payment_method).replace(/[_-]+/g, ' ') : 'Non selezionato')}</p>
                        <p className="mt-1"><strong>Consegna:</strong> {DELIVERY_METHOD_LABELS[order.delivery_method] || (order.delivery_method ? String(order.delivery_method).replace(/[_-]+/g, ' ') : 'Da concordare')}</p>
                      </div>
                      {order.items?.length > 0 && <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                        <h3 className="font-bold">Articoli</h3>
                        {order.items.map((item, index) => <div key={String(order.id) + '-' + index} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{item.product_name || 'Prodotto'}{item.variant_name ? ' · ' + item.variant_name : ''} · × {item.quantity || 1}</span><strong>{formatOrderMoney(item.subtotal ?? Number(item.unit_price || 0) * Number(item.quantity || 1), order.currency || 'EUR')}</strong></div>)}
                      </div>}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
