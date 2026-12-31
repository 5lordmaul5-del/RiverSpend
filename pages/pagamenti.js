import { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { supabase } from '../lib/supabase';

const TERMS_VERSION = 'riverpay-global-v1';

export default function Pagamenti() {
  const [session, setSession] = useState(null);
  const [methods, setMethods] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [plans, setPlans] = useState([]);
  const [history, setHistory] = useState([]);
  const [selectedMethod, setSelectedMethod] = useState('');
  const [selectedPlan, setSelectedPlan] = useState('');
  const [cardConsent, setCardConsent] = useState(false);
  const [recurringConsent, setRecurringConsent] = useState(false);
  const [elements, setElements] = useState(null);
  const [stripe, setStripe] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const paymentElementRef = useRef(null);
  const mountedElementRef = useRef(null);

  async function api(path, method = 'GET', body) {
    const token = session?.access_token;
    if (!token) throw new Error('Accedi a RiverSpend per gestire i pagamenti.');
    const response = await fetch(path, {
      method,
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Operazione RiverPay non riuscita.');
    return data;
  }

  async function refresh() {
    try {
      const [cards, subs, availablePlans, payments] = await Promise.all([
        api('/api/pay/stripe/payment-methods'),
        api('/api/pay/stripe/subscriptions'),
        api('/api/pay/stripe/plans'),
        api('/api/pay/stripe/invoices')
      ]);
      setMethods(cards.methods || []);
      setSubscriptions(subs.subscriptions || []);
      setPlans(availablePlans.plans || []);
      setHistory(payments.history || []);
      setSelectedMethod(current => cards.methods?.some(item => item.id === current) ? current : (cards.methods?.find(item => item.isDefault)?.id || cards.methods?.[0]?.id || ''));
      setSelectedPlan(current => availablePlans.plans?.some(item => item.priceId === current) ? current : (availablePlans.plans?.[0]?.priceId || ''));
    } catch (err) {
      setError(err.message || 'RiverPay non è ancora disponibile in modalità test.');
    }
  }

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setSession(data?.session || null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession);
    });
    if (!document.querySelector('script[data-riverpay-stripe]')) {
      const script = document.createElement('script');
      script.src = 'https://js.stripe.com/v3/';
      script.async = true;
      script.dataset.riverpayStripe = 'true';
      document.head.appendChild(script);
    }
    const timer = setInterval(() => {
      if (window.Stripe && process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) {
        setStripe(window.Stripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY));
        clearInterval(timer);
      }
    }, 250);
    const params = new URLSearchParams(window.location.search);
    if (params.get('setup') === 'success') setMessage('Carta verificata e registrata. Aggiorno i metodi di pagamento.');
    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
      clearInterval(timer);
      mountedElementRef.current?.unmount?.();
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);

  async function beginCardSetup() {
    setError(''); setMessage('');
    if (!cardConsent) return setError('Conferma prima il consenso al salvataggio della carta.');
    if (!stripe) return setError('Modulo carta non disponibile: manca la chiave pubblica Stripe di test.');
    setBusy(true);
    try {
      const requestId = window.crypto?.randomUUID?.() || ('rs-' + Date.now() + '-' + Math.random().toString(36).slice(2));
      const data = await api('/api/pay/stripe/setup-intent', 'POST', {
        consentAccepted: true, termsVersion: TERMS_VERSION, requestId
      });
      const nextElements = stripe.elements({ clientSecret: data.clientSecret });
      const paymentElement = nextElements.create('payment');
      setElements(nextElements);
      window.setTimeout(() => {
        if (paymentElementRef.current) {
          mountedElementRef.current?.unmount?.();
          paymentElement.mount(paymentElementRef.current);
          mountedElementRef.current = paymentElement;
        }
      }, 0);
      setMessage('Inserisci la carta nel modulo protetto Stripe, poi premi “Conferma e salva carta”.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function confirmCardSetup() {
    if (!stripe || !elements) return setError('Prima avvia la registrazione della carta.');
    setBusy(true); setError('');
    try {
      const result = await stripe.confirmSetup({
        elements,
        confirmParams: { return_url: window.location.origin + '/pagamenti?setup=success' }
      });
      if (result.error) setError(result.error.message || 'Verifica della carta non riuscita.');
      else {
        setMessage('Carta verificata. Aggiorno l’elenco dei metodi salvati.');
        setElements(null);
        mountedElementRef.current?.unmount?.();
        mountedElementRef.current = null;
        await refresh();
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function setDefault(id) {
    setBusy(true); setError(''); setMessage('');
    try { await api('/api/pay/stripe/payment-methods', 'POST', { action: 'default', paymentMethodId: id }); setMessage('Carta preferita aggiornata.'); await refresh(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function removeCard(id) {
    if (!window.confirm('Vuoi rimuovere questa carta dal tuo account RiverSpend?')) return;
    setBusy(true); setError(''); setMessage('');
    try { await api('/api/pay/stripe/payment-methods', 'DELETE', { paymentMethodId: id }); setMessage('Carta rimossa.'); await refresh(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function subscribe() {
    setBusy(true); setError(''); setMessage('');
    try {
      if (!recurringConsent) throw new Error('Devi accettare esplicitamente il rinnovo automatico del piano.');
      if (!selectedMethod || !selectedPlan) throw new Error('Seleziona un piano e una carta.');
      const data = await api('/api/pay/stripe/subscriptions', 'POST', {
        priceId: selectedPlan, paymentMethodId: selectedMethod,
        serviceCode: plans.find(plan => plan.priceId === selectedPlan)?.serviceCode,
        consentAccepted: true, termsVersion: TERMS_VERSION,
        idempotencyKey: window.crypto?.randomUUID?.() || ('rs-sub-' + Date.now() + '-' + Math.random().toString(36).slice(2))
      });
      if (data.requiresAction && data.paymentIntentClientSecret) {
        const confirmation = await stripe.confirmCardPayment(data.paymentIntentClientSecret);
        if (confirmation.error) throw new Error(confirmation.error.message || 'Autenticazione bancaria non completata.');
      }
      setMessage('Richiesta abbonamento inviata. Lo stato sarà aggiornato dopo la conferma Stripe.');
      setRecurringConsent(false);
      await refresh();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function cancelSubscription(id) {
    if (!window.confirm('Confermi la disdetta? Il servizio resterà attivo fino alla fine del periodo già pagato.')) return;
    setBusy(true); setError(''); setMessage('');
    try { await api('/api/pay/stripe/subscriptions', 'DELETE', { subscriptionId: id }); setMessage('Rinnovo automatico disattivato.'); await refresh(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const money = (minor, currency) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: currency || 'EUR' }).format((minor || 0) / 100);
  const date = value => value ? new Date(value).toLocaleDateString('it-IT') : '—';

  return (
    <>
      <Head><title>RiverPay · Metodi di pagamento</title><meta name="description" content="Gestisci le carte e gli abbonamenti del tuo account RiverSpend." /></Head>
      <main style={{ minHeight: '100vh', background: 'linear-gradient(145deg,#041c2b,#073b4b 55%,#071827)', color: '#eefcff', padding: '28px 16px 56px' }}>
        <div style={{ maxWidth: 760, margin: '0 auto' }}>
          <Link href="/" style={{ color: '#8de8e7', textDecoration: 'none' }}>← RiverSpend</Link>
          <header style={{ margin: '24px 0' }}>
            <div style={{ color: '#78d9d4', letterSpacing: 3, fontSize: 12, fontWeight: 800 }}>RIVERSPEND PAY</div>
            <h1 style={{ fontSize: 32, margin: '8px 0' }}>I tuoi pagamenti</h1>
            <p style={{ color: '#b7d5df', lineHeight: 1.6 }}>Registra una carta una sola volta e usala per gli acquisti e per gli abbonamenti dei servizi RiverSpend. I dati della carta vengono gestiti direttamente da Stripe.</p>
          </header>
          {!session && <section style={panel}><h2>Accedi al tuo account</h2><p>Per proteggere carte e abbonamenti devi prima accedere a RiverSpend.</p><Link href="/auth" style={linkButton}>Accedi</Link></section>}
          {session && <>
            <section style={panel}>
              <h2 style={h2}>Carte registrate</h2>
              {methods.length === 0 && <p style={muted}>Nessuna carta registrata su questo account.</p>}
              {methods.map(card => <div key={card.id} style={cardRow}>
                <div><strong>{String(card.brand).toUpperCase()} •••• {card.last4}</strong><div style={muted}>Scadenza {String(card.expMonth).padStart(2,'0')}/{card.expYear}</div></div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {card.isDefault ? <span style={defaultPill}>Preferita</span> : <button style={smallButton} disabled={busy} onClick={() => setDefault(card.id)}>Imposta preferita</button>}
                  <button style={removeButton} disabled={busy} onClick={() => removeCard(card.id)}>Rimuovi</button>
                </div>
              </div>)}
              <div style={{ marginTop: 18, borderTop: '1px solid #285064', paddingTop: 18 }}>
                <label style={checkLabel}><input type="checkbox" checked={cardConsent} onChange={event => setCardConsent(event.target.checked)} /> Acconsento a salvare questa carta nel mio account per riutilizzarla nei futuri acquisti e nei servizi RiverSpend, secondo le condizioni indicate.</label>
                <button style={primaryButton} disabled={busy || !cardConsent || !stripe} onClick={beginCardSetup}>{busy ? 'Attendi…' : '＋ Registra una carta'}</button>
                <div ref={paymentElementRef} style={{ marginTop: 14 }} />
                {elements && <button style={primaryButton} disabled={busy} onClick={confirmCardSetup}>Conferma e salva carta</button>}
              </div>
            </section>
            <section style={panel}>
              <h2 style={h2}>Storico pagamenti e ricevute</h2>
              {history.length === 0 && <p style={muted}>Non ci sono ancora pagamenti registrati.</p>}
              {history.map(item => <div key={item.kind + '-' + item.id} style={cardRow}>
                <div><strong>{item.kind === 'purchase' ? 'Acquisto' : 'Abbonamento'} · {item.reference}</strong><div style={muted}>{item.status} · {money(item.amountMinor, item.currency)} · {date(item.createdAt)}</div></div>
                {item.receiptUrl && <a href={item.receiptUrl} target="_blank" rel="noreferrer" style={smallButton}>Apri ricevuta</a>}
              </div>)}
            </section>
            <section style={panel}>
              <h2 style={h2}>Abbonamenti RiverSpend</h2>
              {subscriptions.length === 0 && <p style={muted}>Non risultano abbonamenti attivi.</p>}
              {subscriptions.map(sub => <div key={sub.id} style={cardRow}>
                <div><strong>{sub.service_code} · {sub.plan_code || 'Piano'}</strong><div style={muted}>{sub.status} · {sub.amount_minor != null ? money(sub.amount_minor, sub.currency) : ''} · rinnovo {date(sub.current_period_end)}</div></div>
                {!['canceled','incomplete_expired'].includes(sub.status) && !sub.cancel_at_period_end && <button style={removeButton} disabled={busy} onClick={() => cancelSubscription(sub.provider_subscription_id)}>Disattiva rinnovo</button>}
                {sub.cancel_at_period_end && <span style={defaultPill}>Rinnovo disattivato</span>}
              </div>)}
              <div style={{ marginTop: 18, borderTop: '1px solid #285064', paddingTop: 18 }}>
                <h3 style={{ margin: '0 0 12px' }}>Attiva un abbonamento</h3>
                {plans.length === 0 ? <p style={muted}>Nessun piano ricorrente è ancora configurato nel catalogo Stripe di test.</p> : <>
                  <select value={selectedPlan} onChange={event => setSelectedPlan(event.target.value)} style={field}>
                    {plans.map(plan => <option key={plan.priceId} value={plan.priceId}>{plan.name} · {money(plan.amountMinor, plan.currency)} / {plan.intervalCount > 1 ? plan.intervalCount + ' ' : ''}{plan.interval}</option>)}
                  </select>
                  <select value={selectedMethod} onChange={event => setSelectedMethod(event.target.value)} style={field}>
                    {methods.map(card => <option key={card.id} value={card.id}>{card.brand} •••• {card.last4}{card.isDefault ? ' · preferita' : ''}</option>)}
                  </select>
                  <label style={checkLabel}><input type="checkbox" checked={recurringConsent} onChange={event => setRecurringConsent(event.target.checked)} /> Accetto il prezzo, la periodicità e il rinnovo automatico fino alla disdetta.</label>
                  <button style={primaryButton} disabled={busy || !stripe || !recurringConsent || !selectedPlan || !selectedMethod} onClick={subscribe}>Conferma abbonamento</button>
                </>}
              </div>
            </section>
          </>}
          {message && <p role="status" style={{ color: '#9af0c1', background: '#0c3b39', padding: 12, borderRadius: 12 }}>{message}</p>}
          {error && <p role="alert" style={{ color: '#ffd0d0', background: '#512b35', padding: 12, borderRadius: 12 }}>{error}</p>}
          <p style={{ ...muted, marginTop: 24 }}>Ambiente di prova: nessun pagamento reale viene attivato da questa pagina. Gli addebiti ricorrenti richiedono un consenso separato e verifiche bancarie quando richieste.</p>
        </div>
      </main>
    </>
  );
}

const panel = { background: 'rgba(7,38,54,.92)', border: '1px solid #23566a', borderRadius: 18, padding: 20, marginBottom: 18, boxShadow: '0 16px 40px rgba(0,0,0,.18)' };
const h2 = { margin: '0 0 14px', fontSize: 21 };
const muted = { color: '#aac6d1', fontSize: 13, lineHeight: 1.5 };
const cardRow = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '14px 0', borderBottom: '1px solid #20485b' };
const primaryButton = { border: 0, borderRadius: 12, padding: '13px 18px', background: 'linear-gradient(90deg,#16b6a8,#1686aa)', color: 'white', fontWeight: 800, marginTop: 12, cursor: 'pointer' };
const smallButton = { border: '1px solid #347a91', borderRadius: 10, padding: '8px 10px', background: 'transparent', color: '#d8f8ff' };
const removeButton = { border: '1px solid #9a5662', borderRadius: 10, padding: '8px 10px', background: 'transparent', color: '#ffc6cd' };
const defaultPill = { borderRadius: 99, background: '#0b5149', color: '#a8f4dc', padding: '6px 10px', fontSize: 12, fontWeight: 800 };
const checkLabel = { display: 'flex', gap: 10, alignItems: 'flex-start', color: '#d0e7ed', fontSize: 13, lineHeight: 1.5, marginTop: 14 };
const field = { display: 'block', width: '100%', padding: 12, borderRadius: 10, margin: '10px 0', color: '#102d3a', background: '#f0fbff', border: '1px solid #7da6b6' };
const linkButton = { display: 'inline-block', padding: '10px 16px', background: '#159c9c', color: 'white', borderRadius: 10, textDecoration: 'none' };
