import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';

const emptyForm = {
  display_name: '',
  legal_name: '',
  slug: '',
  company_type: 'company',
  country_code: 'IT',
  vat_number: ''
};

function makeSlug(value) {
  return value.toLocaleLowerCase('it')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
}

export default function CompanyRegistrationPage() {
  const [session, setSession] = useState(null);
  const [authMode, setAuthMode] = useState('signup');
  const [emailPending, setEmailPending] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [company, setCompany] = useState(null);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) setMessage(error.message);
      setSession(data.session);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      setSession(nextSession);
      setCompany(null);
      setMessage('');
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const canRegister = useMemo(() =>
    form.display_name.trim().length >= 2 &&
    form.legal_name.trim().length >= 2 &&
    /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(form.slug),
  [form]);

  const setField = (field, value) => {
    setForm(current => ({
      ...current,
      [field]: field === 'slug' ? makeSlug(value) : value
    }));
  };

  const authenticate = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const result = authMode === 'signup'
        ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin + '/azienda' } })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (authMode === 'signup' && !result.data.session) {
        setEmailPending(true);
        setMessage('Account creato. Controlla la tua email e conferma l’indirizzo; poi torna qui per accedere.');
      } else {
        setSession(result.data.session);
        setMessage('Accesso effettuato. Ora puoi registrare l’azienda.');
      }
    } catch (error) {
      setMessage(error?.message || 'Non è stato possibile completare l’accesso.');
    } finally {
      setLoading(false);
    }
  };

  const registerCompany = async (event) => {
    event.preventDefault();
    if (!session?.user?.id) {
      setMessage('Prima accedi con il tuo account RiverSpend.');
      return;
    }
    if (!canRegister) {
      setMessage('Controlla nome, ragione sociale e indirizzo web dell’azienda.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const { data: existing, error: existingError } = await supabase
        .from('rivercloud_company_memberships')
        .select('company_id, role, status, rivercloud_companies(id, display_name, legal_name, slug, status)')
        .eq('user_id', session.user.id)
        .eq('status', 'active');
      if (existingError) throw existingError;
      if (existing?.length) {
        const first = existing[0].rivercloud_companies;
        if (first) {
          setCompany(first);
          setMessage('Hai già un’azienda collegata a questo account.');
          return;
        }
      }

      const { data: created, error: createError } = await supabase
        .from('rivercloud_companies')
        .insert({
          display_name: form.display_name.trim(),
          legal_name: form.legal_name.trim(),
          slug: form.slug,
          company_type: form.company_type,
          country_code: form.country_code.trim().toUpperCase(),
          vat_number: form.vat_number.trim() || null,
          created_by: session.user.id
        })
        .select('id, display_name, legal_name, slug, status')
        .single();
      if (createError) throw createError;

      const { error: ownerError } = await supabase
        .from('rivercloud_company_memberships')
        .insert({ company_id: created.id, user_id: session.user.id, role: 'owner', status: 'active' });
      if (ownerError) {
        setMessage('Azienda creata, ma non è stato possibile completare il ruolo proprietario. Conserva questa schermata e riprova dopo aver verificato l’accesso.');
        throw ownerError;
      }
      setCompany(created);
      setMessage('Registrazione aziendale inviata. L’azienda è in attesa di verifica prima di poter pubblicare come venditore professionale.');
    } catch (error) {
      setMessage(error?.message || 'Registrazione aziendale non riuscita.');
    } finally {
      setLoading(false);
    }
  };

  const resendConfirmation = async () => {
    if (!email.trim()) {
      setMessage('Inserisci prima l’indirizzo email usato per la registrazione.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: window.location.origin + '/azienda' } });
      if (error) throw error;
      setMessage('Nuova email di conferma richiesta. Controlla anche Spam e Promozioni.');
    } catch (error) {
      setMessage(error?.message || 'Non è stato possibile reinviare la conferma.');
    } finally {
      setLoading(false);
    }
  };

  const recoverPassword = async () => {
    if (!email.trim()) {
      setMessage('Inserisci l’indirizzo email del tuo account.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + '/azienda' });
      if (error) throw error;
      setMessage('Se l’account esiste, riceverai un link per reimpostare la password. Controlla anche Spam e Promozioni.');
    } catch (error) {
      setMessage(error?.message || 'Non è stato possibile inviare il link di recupero.');
    } finally {
      setLoading(false);
    }
  };

  const saveNewPassword = async (event) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setMessage('La nuova password deve contenere almeno 8 caratteri.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setRecoveryMode(false);
      setNewPassword('');
      setMessage('Password aggiornata. Ora puoi continuare con il tuo account RiverSpend.');
    } catch (error) {
      setMessage(error?.message || 'Non è stato possibile aggiornare la password.');
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setCompany(null);
  };

  return (
    <main style={{ minHeight: '100vh', background: '#eef8f7', color: '#14343a', padding: '32px 16px', fontFamily: 'Arial, sans-serif' }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <Link href="/" style={{ color: '#126b70', textDecoration: 'none' }}>← Torna a RiverSpendShop</Link>
        <header style={{ margin: '28px 0 22px' }}>
          <div style={{ color: '#13868a', fontWeight: 800, letterSpacing: 2 }}>RIVER CLOUD • COMPANY</div>
          <h1 style={{ fontSize: 34, margin: '8px 0' }}>Registra la tua azienda</h1>
          <p style={{ lineHeight: 1.6, color: '#45636a' }}>Un solo account aziendale per gestire collaboratori e vendere su RiverSpendShop. L’accesso usa il login RiverSpend già esistente.</p>
        </header>

        {!session ? (
          <section style={cardStyle}>
            <h2>{authMode === 'signup' ? 'Crea il tuo account RiverSpend' : 'Accedi a RiverSpend'}</h2>
            <form onSubmit={authenticate}>
              <label style={labelStyle}>Email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} style={inputStyle} /></label>
              <label style={labelStyle}>Password<input required type="password" minLength={8} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} style={inputStyle} /></label>
              <button disabled={loading} style={buttonStyle}>{loading ? 'Attendi…' : authMode === 'signup' ? 'Crea account e invia conferma email' : 'Accedi'}</button>
            </form>
            {emailPending && <button type="button" disabled={loading} onClick={resendConfirmation} style={linkButtonStyle}>Reinvia email di conferma</button>}
            <button type="button" disabled={loading} onClick={recoverPassword} style={linkButtonStyle}>Hai dimenticato la password?</button>
            <button type="button" onClick={() => { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); setEmailPending(false); setMessage(''); }} style={linkButtonStyle}>
              {authMode === 'signup' ? 'Hai già un account? Accedi' : 'Nuovo su RiverSpend? Crea account'}
            </button>
          </section>
        ) : (
          <section style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <div><strong>Account collegato</strong><div style={{ color: '#45636a', marginTop: 4 }}>{session.user.email}</div></div>
              <button type="button" onClick={signOut} style={linkButtonStyle}>Esci</button>
            </div>
            {recoveryMode ? (
              <form onSubmit={saveNewPassword} style={{ marginTop: 22 }}>
                <h2>Imposta una nuova password</h2>
                <label style={labelStyle}>Nuova password<input required type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} style={inputStyle} /></label>
                <button disabled={loading || newPassword.length < 8} style={buttonStyle}>{loading ? 'Aggiornamento…' : 'Salva nuova password'}</button>
              </form>
            ) : company ? (
              <div style={{ marginTop: 22 }}>
                <h2>{company.display_name}</h2>
                <p>Identificativo: <strong>{company.slug}</strong></p>
                <p>Stato: <strong>{company.status === 'active' ? 'Attiva' : 'In attesa di verifica'}</strong></p>
                <p style={{ color: '#45636a', lineHeight: 1.6 }}>Dopo l’attivazione, il titolare potrà gestire i collaboratori e pubblicare prodotti aziendali su RiverSpendShop. Gli annunci privati già esistenti non vengono modificati.</p>
              </div>
            ) : (
              <form onSubmit={registerCompany} style={{ marginTop: 22 }}>
                <h2>Dati dell’azienda</h2>
                <label style={labelStyle}>Nome pubblico<input required minLength={2} maxLength={120} value={form.display_name} onChange={e => { setField('display_name', e.target.value); if (!form.slug) setField('slug', e.target.value); }} style={inputStyle} placeholder="Es. Bottega del Fiume" /></label>
                <label style={labelStyle}>Ragione sociale<input required minLength={2} maxLength={180} value={form.legal_name} onChange={e => setField('legal_name', e.target.value)} style={inputStyle} placeholder="Nome legale dell’attività" /></label>
                <label style={labelStyle}>Indirizzo RiverSpend<input required minLength={3} maxLength={64} value={form.slug} onChange={e => setField('slug', e.target.value)} style={inputStyle} placeholder="nome-azienda" /><small>Solo lettere minuscole, numeri e trattini.</small></label>
                <label style={labelStyle}>Tipo attività<select value={form.company_type} onChange={e => setField('company_type', e.target.value)} style={inputStyle}><option value="company">Società / azienda</option><option value="sole_proprietor">Ditta individuale</option><option value="individual_business">Attività individuale</option><option value="nonprofit">Ente / associazione</option><option value="other">Altro</option></select></label>
                <label style={labelStyle}>Paese (codice ISO a 2 lettere)<input required maxLength={2} value={form.country_code} onChange={e => setField('country_code', e.target.value.toUpperCase())} style={inputStyle} /></label>
                <label style={labelStyle}>Partita IVA (facoltativa in questa fase)<input maxLength={40} value={form.vat_number} onChange={e => setField('vat_number', e.target.value)} style={inputStyle} placeholder="Se disponibile" /></label>
                <button disabled={loading || !canRegister} style={buttonStyle}>{loading ? 'Registrazione…' : 'Registra azienda'}</button>
              </form>
            )}
          </section>
        )}
        {message && <p role="status" style={{ ...cardStyle, marginTop: 16, lineHeight: 1.6 }}>{message}</p>}
        <p style={{ fontSize: 13, color: '#587178', lineHeight: 1.6, marginTop: 18 }}>La registrazione non sostituisce le verifiche legali o fiscali richieste per la vendita professionale. Lo stato iniziale è “in attesa di verifica”.</p>
      </div>
    </main>
  );
}

const cardStyle = { background: '#fff', border: '1px solid #d6e8e6', borderRadius: 18, padding: 22, boxShadow: '0 12px 32px rgba(20,52,58,.06)' };
const labelStyle = { display: 'block', fontWeight: 700, margin: '14px 0', color: '#24464c' };
const inputStyle = { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 7, border: '1px solid #bfd4d2', borderRadius: 10, padding: '12px 13px', fontSize: 16, color: '#14343a', background: '#fbfefe' };
const buttonStyle = { width: '100%', border: 0, borderRadius: 12, background: '#117b80', color: '#fff', padding: '14px 18px', fontWeight: 800, fontSize: 16, marginTop: 12, cursor: 'pointer' };
const linkButtonStyle = { border: 0, background: 'transparent', color: '#117b80', fontWeight: 700, padding: '12px 0', cursor: 'pointer' };
