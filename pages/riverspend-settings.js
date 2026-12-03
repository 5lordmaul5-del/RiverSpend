import Head from 'next/head';
import { useEffect, useState } from 'react';

const KEY = 'riverspend-settings-v1';
const defaults = { theme: 'system', language: 'it', reduceMotion: false, notifications: false, mediaAutoplay: false, dataSaver: false };

export default function RiverSpendSettings() {
  const [settings, setSettings] = useState(defaults);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      setSettings({ ...defaults, ...saved });
    } catch { setSettings(defaults); }
    setReady(true);
  }, []);

  function update(key, value) {
    setSettings(current => {
      const next = { ...current, [key]: value };
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    setNotice('Preferenza salvata su questo dispositivo.');
  }

  async function enableNotifications(value) {
    if (!value) { update('notifications', false); return; }
    if (!('Notification' in window)) { setNotice('Le notifiche non sono supportate da questo browser.'); return; }
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission === 'granted') update('notifications', true);
    else { update('notifications', false); setNotice('Permesso notifiche non concesso. Puoi modificarlo nelle impostazioni del dispositivo.'); }
  }

  const groups = [
    { title: 'Aspetto e chat', items: [
      { label: 'Tema', detail: 'Preferenza visiva di RiverSpend', type: 'select', key: 'theme', options: [['system','Come il dispositivo'],['dark','Scuro'],['light','Chiaro']] },
      { label: 'Riduci animazioni', detail: 'Riduce gli effetti non essenziali', type: 'toggle', key: 'reduceMotion' },
      { label: 'Riproduzione automatica media', detail: 'Consenti l’avvio automatico dei media', type: 'toggle', key: 'mediaAutoplay' }
    ]},
    { title: 'Avvisi e notifiche', items: [
      { label: 'Notifiche del browser', detail: 'Richiede il permesso del sistema', type: 'toggle', key: 'notifications', action: enableNotifications }
    ]},
    { title: 'Dati e prestazioni', items: [
      { label: 'Risparmio dati', detail: 'Preferenza locale per ridurre il consumo dei dati', type: 'toggle', key: 'dataSaver' }
    ]},
    { title: 'Lingua e traduzione', items: [
      { label: 'Lingua preferita', detail: 'Preferenza per le funzioni RiverSpend compatibili', type: 'select', key: 'language', options: [['it','Italiano'],['en','English'],['es','Español'],['fr','Français'],['de','Deutsch']] }
    ]}
  ];

  const dark = settings.theme === 'dark' || (settings.theme === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const bg = dark ? '#071a2b' : '#f1f5f9', card = dark ? '#102b40' : '#ffffff', fg = dark ? '#f8fafc' : '#0f172a', muted = dark ? '#a9bdcc' : '#64748b';

  return <>
    <Head><title>Impostazioni RiverSpend</title><meta name="description" content="Preferenze personali RiverSpend" /><meta name="theme-color" content={dark ? '#071a2b' : '#f1f5f9'} /></Head>
    <main style={{ minHeight:'100vh', background:bg, color:fg, padding:'24px 16px 48px', transition:'background .2s' }}>
      <div style={{ maxWidth:760, margin:'0 auto' }}>
        <a href="/app" style={{ color:'#0891b2', fontWeight:700, textDecoration:'none' }}>← Torna alle app</a>
        <header style={{ padding:'26px 0 20px' }}>
          <div style={{ color:'#0e9ca8', fontWeight:800, letterSpacing:3, fontSize:12 }}>RIVERSPEND · CONTROL CENTER</div>
          <h1 style={{ fontSize:34, fontWeight:900, margin:'8px 0' }}>Impostazioni</h1>
          <p style={{ color:muted, lineHeight:1.6, margin:0 }}>Gestisci le preferenze di questa installazione RiverSpend.</p>
        </header>
        {!ready ? <p>Caricamento preferenze…</p> : groups.map(group => <section key={group.title} style={{ background:card, borderRadius:20, padding:'8px 18px', marginBottom:16, boxShadow:'0 8px 24px rgba(0,0,0,.06)' }}>
          <h2 style={{ color:'#0e9ca8', fontSize:13, fontWeight:800, letterSpacing:1, padding:'12px 0 4px' }}>{group.title.toUpperCase()}</h2>
          {group.items.map(item => <div key={item.key} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:16, padding:'15px 0', borderTop:'1px solid '+(dark?'#25445a':'#e2e8f0') }}>
            <div style={{ minWidth:0 }}><div style={{ fontWeight:700 }}>{item.label}</div><div style={{ color:muted, fontSize:13, marginTop:4 }}>{item.detail}</div></div>
            {item.type === 'toggle' ? <input aria-label={item.label} type="checkbox" checked={Boolean(settings[item.key])} onChange={e => item.action ? item.action(e.target.checked) : update(item.key,e.target.checked)} style={{ width:22,height:22,accentColor:'#0891b2',flexShrink:0 }} /> :
              <select aria-label={item.label} value={settings[item.key]} onChange={e=>update(item.key,e.target.value)} style={{ maxWidth:170,background:dark?'#18374d':'#f8fafc',color:fg,border:'1px solid '+(dark?'#456176':'#cbd5e1'),borderRadius:10,padding:'9px 10px' }}>{item.options.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>}
          </div>)}
        </section>)}
        {notice && <p role="status" style={{ background:dark?'#123e4a':'#cffafe',color:dark?'#cffafe':'#155e75',borderRadius:12,padding:12 }}>{notice}</p>}
        <section style={{ border:'1px solid '+(dark?'#365267':'#cbd5e1'),borderRadius:16,padding:16,color:muted,fontSize:13,lineHeight:1.6 }}>
          **Nota:** queste preferenze sono salvate localmente su questo dispositivo. Non modificano ancora le impostazioni del server, degli altri dispositivi o dei singoli account. Le funzioni non ancora collegate non vengono presentate come attive.
        </section>
      </div>
    </main>
  </>;
}
