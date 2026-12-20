import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../../lib/supabase';

export default function CompanyReviewPage() {
  const [session, setSession] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = async (activeSession) => {
    setLoading(true);
    setMessage('');
    try {
      const response = await fetch('/api/rivercloud/companies/review', {
        headers: { Authorization: 'Bearer ' + activeSession.access_token }
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Caricamento non riuscito.');
      setCompanies(payload.companies || []);
    } catch (error) {
      setMessage(error.message || 'Errore nel caricamento.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (data.session) {
        setSession(data.session);
        load(data.session);
      } else {
        setLoading(false);
        setMessage('Accedi prima con un account amministratore RiverSpend.');
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!alive) return;
      setSession(next);
      if (next) load(next);
      else {
        setCompanies([]);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const review = async (companyId, status) => {
    if (!session) return;
    setBusy(companyId);
    setMessage('');
    try {
      const response = await fetch('/api/rivercloud/companies/review', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ company_id: companyId, status })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Aggiornamento non riuscito.');
      setCompanies(current => current.filter(company => company.id !== companyId));
      setMessage(status === 'active' ? 'Azienda approvata. Ora può pubblicare come professionista.' : 'Richiesta aziendale respinta.');
    } catch (error) {
      setMessage(error.message || 'Aggiornamento non riuscito.');
    } finally {
      setBusy('');
    }
  };

  return (
    <main style={{ minHeight: '100vh', background: '#eef8f7', color: '#14343a', padding: '28px 16px', fontFamily: 'Arial, sans-serif' }}>
      <div style={{ maxWidth: 850, margin: '0 auto' }}>
        <Link href="/azienda" style={{ color: '#117b80' }}>← Area aziende</Link>
        <h1 style={{ marginBottom: 8 }}>Verifica aziende RiverCloud</h1>
        <p style={{ color: '#45636a', lineHeight: 1.6 }}>Area riservata agli amministratori. Le decisioni vengono autorizzate dal server usando il ruolo amministratore presente nei metadati protetti dell’account Supabase.</p>
        {loading ? <p>Caricamento richieste…</p> : companies.length === 0 ? <section style={card}>Nessuna richiesta in attesa di verifica.</section> : companies.map(company => (
          <section key={company.id} style={card}>
            <h2 style={{ marginTop: 0 }}>{company.display_name}</h2>
            <p><strong>Ragione sociale:</strong> {company.legal_name}</p>
            <p><strong>Indirizzo:</strong> riverspend.com/{company.slug}</p>
            <p><strong>Tipo:</strong> {company.company_type} · {company.country_code}</p>
            <p><strong>Partita IVA:</strong> {company.vat_number || 'Non indicata'}</p>
            <p><strong>Registrata:</strong> {new Date(company.created_at).toLocaleString('it-IT')}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button disabled={!!busy} onClick={() => review(company.id, 'active')} style={approve}>{busy === company.id ? 'Attendi…' : 'Approva azienda'}</button>
              <button disabled={!!busy} onClick={() => review(company.id, 'rejected')} style={reject}>Respingi richiesta</button>
            </div>
          </section>
        ))}
        {message && <p role="status" style={card}>{message}</p>}
      </div>
    </main>
  );
}

const card = { background: '#fff', border: '1px solid #d6e8e6', borderRadius: 16, padding: 20, marginTop: 16, lineHeight: 1.6 };
const approve = { border: 0, borderRadius: 10, padding: '12px 16px', background: '#117b80', color: '#fff', fontWeight: 700, cursor: 'pointer' };
const reject = { border: '1px solid #a34a4a', borderRadius: 10, padding: '12px 16px', background: '#fff', color: '#8a3333', fontWeight: 700, cursor: 'pointer' };
