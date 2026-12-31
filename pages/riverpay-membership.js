import Head from 'next/head';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const APP_NAMES = [
  ['RiverSSAI', 'Intelligenza artificiale e ricerca'],
  ['SpaceSignals', 'Chat e comunicazioni'],
  ['ScrollChat', 'Video e contenuti social'],
  ['RiverSpend Social Network', 'Community e rete sociale'],
  ['RiverSpendShop', 'Marketplace']
];

export default function RiverPayMembership() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('Pagamenti non attivi: questa è un’anteprima del servizio.');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/membership/plans')
      .then((response) => response.json())
      .then((data) => { if (alive) setPlans(data.plans || []); })
      .catch(() => { if (alive) setNotice('Catalogo in preparazione.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  async function startCheckout(planId) {
    setNotice('Checkout non attivo: nessun pagamento verrà eseguito.');
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) {
      setNotice('Accedi al tuo account RiverSpend per continuare.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/membership/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ planId })
      });
      const result = await response.json();
      if (response.ok && result.url) window.location.assign(result.url);
      else setNotice(result.error || 'Checkout di prova non disponibile.');
    } catch {
      setNotice('Servizio temporaneamente non disponibile.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Head>
        <title>RiverSpend Pay | Abbonamenti</title>
        <meta name="description" content="Gestione centralizzata degli abbonamenti RiverSpend." />
      </Head>
      <main style={{ minHeight: '100vh', background: 'linear-gradient(160deg,#071b2b,#0b3443 58%,#071b2b)', color: '#f3fbff', padding: '32px 18px 56px' }}>
        <div style={{ maxWidth: 980, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', padding: '24px 0 30px' }}>
            <div style={{ color: '#70ded7', letterSpacing: 4, fontSize: 12, fontWeight: 800 }}>RIVERSPEND ECOSYSTEM</div>
            <h1 style={{ fontSize: 'clamp(34px,6vw,58px)', margin: '12px 0 8px' }}>RiverSpend Pay</h1>
            <p style={{ color: '#b8d5df', fontSize: 17, margin: 0 }}>Un account. Le tue applicazioni. I tuoi abbonamenti.</p>
          </div>

          <section style={{ border: '1px solid #286273', background: '#0c2b3b', borderRadius: 18, padding: 22, marginBottom: 22 }}>
            <strong style={{ color: '#70ded7' }}>Anteprima – pagamenti disattivati</strong>
            <p style={{ color: '#c4dbe3', marginBottom: 0 }}>{notice}</p>
          </section>

          <h2 style={{ fontSize: 24 }}>Un unico accesso ai servizi</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 12, margin: '16px 0 30px' }}>
            {APP_NAMES.map(([name, description]) => (
              <div key={name} style={{ border: '1px solid #285365', background: '#0a2636', borderRadius: 14, padding: 17 }}>
                <strong>{name}</strong>
                <p style={{ color: '#a9c8d4', margin: '7px 0 0', fontSize: 13 }}>{description}</p>
              </div>
            ))}
          </div>

          <h2 style={{ fontSize: 24 }}>Piani disponibili</h2>
          {loading ? <p style={{ color: '#b8d5df' }}>Caricamento catalogo…</p> :
            plans.length === 0 ? (
              <div style={{ border: '1px dashed #477180', borderRadius: 14, padding: 22, color: '#c1d9e1' }}>
                I piani e i relativi prezzi sono in fase di definizione. Nessun abbonamento è acquistabile al momento.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 14 }}>
                {plans.map((plan) => (
                  <article key={plan.id} style={{ border: '1px solid #347184', background: '#0a2636', borderRadius: 16, padding: 20 }}>
                    <div style={{ color: '#70ded7', fontSize: 12, fontWeight: 700 }}>{plan.app_code}</div>
                    <h3 style={{ fontSize: 21 }}>{plan.name}</h3>
                    <p style={{ color: '#b8d5df' }}>{plan.description}</p>
                    <strong style={{ fontSize: 25 }}>{(Number(plan.amount_cents) / 100).toLocaleString('it-IT',{style:'currency',currency:plan.currency || 'EUR'})}</strong>
                    <p style={{ color: '#9dbac6', fontSize: 12 }}>/{plan.billing_interval === 'year' ? 'anno' : 'mese'}</p>
                    <button disabled={!plan.checkout_enabled || busy} onClick={() => startCheckout(plan.id)} style={{ width: '100%', border: 0, borderRadius: 10, padding: 13, background: '#65d8d1', color: '#062432', fontWeight: 800, opacity: plan.checkout_enabled ? 1 : .55 }}>
                      {plan.checkout_enabled ? 'Prova abbonamento' : 'Prossimamente'}
                    </button>
                  </article>
                ))}
              </div>
            )}
          <p style={{ color: '#91b2bf', fontSize: 12, marginTop: 32 }}>I dati della carta sono gestiti esclusivamente dal fornitore di pagamento. RiverSpend non memorizza numeri di carta o codici di sicurezza.</p>
        </div>
      </main>
    </>
  );
}
