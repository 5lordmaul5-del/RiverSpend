import { useEffect, useRef, useState } from 'react';

const starter = [
  { id: 'team', title: 'RiverSpend Team', subtitle: 'Spazio di lavoro', messages: [
    { id: 1, sender: 'NOVA', body: 'Benvenuto in SpaceSignals. L’accesso è libero: puoi esplorare e provare questa anteprima.', time: '09:40' },
    { id: 2, sender: 'Elena', body: 'Qui potremo organizzare conversazioni, gruppi e riunioni.', time: '09:42' }
  ]},
  { id: 'nova', title: 'NOVA · Assistente', subtitle: 'Assistente RiverSSAI', messages: [
    { id: 3, sender: 'NOVA', body: 'Sono pronta. Scrivi un messaggio per provare la chat dimostrativa.', time: '10:05' }
  ]},
  { id: 'idee', title: 'Idee e progetti', subtitle: 'Gruppo dimostrativo', messages: [
    { id: 4, sender: 'Marco', body: 'Raccogliamo qui le idee per i prossimi sviluppi.', time: 'Ieri' }
  ]}
];

export default function RiverSpaceSignals() {
  const [chats, setChats] = useState(starter);
  const [active, setActive] = useState('team');
  const [draft, setDraft] = useState('');
  const [newName, setNewName] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [notice, setNotice] = useState('');
  const endRef = useRef(null);
  const current = chats.find(chat => chat.id === active);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [active, chats]);
  function sendMessage(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !current) return;
    setChats(old => old.map(chat => chat.id === active ? {
      ...chat, messages: [...chat.messages, {
        id: Date.now(), sender: 'Tu', body,
        time: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      }]
    } : chat));
    setDraft('');
  }
  function createChat(event) {
    event.preventDefault();
    const title = newName.trim();
    if (!title) return;
    const id = 'demo-' + Date.now();
    setChats(old => [{ id, title, subtitle: 'Conversazione dimostrativa', messages: [] }, ...old]);
    setActive(id);
    setNewName('');
    setShowNew(false);
  }
  return <main className="ss-free">
    <style jsx>{\`
      .ss-free{min-height:100vh;background:#071b2a;color:#eaf7fb;font-family:Arial,sans-serif;padding:0;display:flex;flex-direction:column}
      .ss-free *{box-sizing:border-box}.ss-head{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;background:#0b293b;border-bottom:1px solid #21465a}
      .ss-brand{font-size:21px;font-weight:800;letter-spacing:.2px}.ss-brand span{color:#54d5cb;margin-right:9px}
      .ss-state{font-size:12px;color:#7fe0d4;border:1px solid #286d70;border-radius:20px;padding:7px 11px}
      .ss-layout{width:min(1120px,100%);margin:22px auto;padding:0 16px;display:grid;grid-template-columns:300px 1fr;gap:14px;flex:1;min-height:480px}
      .ss-side,.ss-chat{background:#0d2a3c;border:1px solid #21465a;border-radius:16px;overflow:hidden}
      .ss-side h2,.ss-chat h2{font-size:17px;margin:0}.ss-side-top,.ss-chat-top{padding:18px;border-bottom:1px solid #21465a;display:flex;justify-content:space-between;align-items:center}
      .ss-btn{background:#087e8b;color:white;border:0;border-radius:10px;padding:10px 13px;font-weight:700;cursor:pointer}
      .ss-item{width:100%;display:flex;gap:12px;align-items:center;text-align:left;background:transparent;color:inherit;border:0;border-bottom:1px solid #1b3d50;padding:15px;cursor:pointer}
      .ss-item.active{background:#16475a}.ss-avatar{width:38px;height:38px;display:grid;place-items:center;border-radius:50%;background:#155c69;color:#a6f2e8;font-size:19px;flex-shrink:0}
      .ss-item b,.ss-item small{display:block}.ss-item small,.ss-muted{color:#9bb8c6;font-size:12px;margin-top:4px}
      .ss-list{max-height:58vh;overflow:auto}.ss-side-foot{padding:14px;color:#8fb4c2;font-size:12px}
      .ss-chat{display:flex;flex-direction:column;min-height:520px}.ss-chat-top small{display:block;color:#9bb8c6;margin-top:5px}
      .ss-messages{padding:20px;display:flex;flex-direction:column;gap:12px;flex:1;overflow:auto}
      .ss-msg{align-self:flex-start;max-width:82%;background:#173d50;border-radius:14px 14px 14px 4px;padding:11px 14px}
      .ss-msg.mine{align-self:flex-end;background:#086b70;border-radius:14px 14px 4px 14px}
      .ss-msg p{margin:0;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}.ss-msg small{display:block;color:#b5d3dc;font-size:11px;margin-top:7px}
      .ss-compose{display:flex;gap:9px;padding:14px;border-top:1px solid #21465a}.ss-compose input,.ss-new input{min-width:0;flex:1;background:#071b2a;color:white;border:1px solid #31566a;border-radius:10px;padding:12px;font-size:15px}
      .ss-compose button:disabled{opacity:.45;cursor:not-allowed}.ss-new{display:flex;gap:8px;padding:14px}.ss-notice{margin:0 auto 15px;color:#a6f2e8;font-size:12px}
      .ss-foot{text-align:center;color:#789aa9;font-size:11px;padding:14px 10px 20px}
      @media(max-width:700px){.ss-layout{grid-template-columns:1fr;margin:12px auto;min-height:0}.ss-side{max-height:250px}.ss-list{max-height:150px}.ss-chat{min-height:440px}.ss-head{padding:13px 15px}.ss-brand{font-size:18px}}
    \`}</style>
    <header className="ss-head"><div className="ss-brand"><span>✦</span>SpaceSignals <small className="ss-muted">by RiverSpend</small></div><div className="ss-state">ACCESSO LIBERO · DEMO</div></header>
    <section className="ss-layout">
      <aside className="ss-side">
        <div className="ss-side-top"><h2>Conversazioni</h2><button className="ss-btn" onClick={() => setShowNew(v => !v)}>＋</button></div>
        {showNew && <form className="ss-new" onSubmit={createChat}><input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Nome conversazione" aria-label="Nome conversazione"/><button className="ss-btn" type="submit">Crea</button></form>}
        <div className="ss-list">{chats.map(chat => <button key={chat.id} className={'ss-item ' + (active === chat.id ? 'active' : '')} onClick={() => setActive(chat.id)}><span className="ss-avatar">✦</span><span><b>{chat.title}</b><small>{chat.subtitle}</small></span></button>)}</div>
        <div className="ss-side-foot">● Modalità libera dimostrativa</div>
      </aside>
      <section className="ss-chat">
        {current ? <>
          <div className="ss-chat-top"><div><h2>{current.title}</h2><small>{current.subtitle}</small></div><span className="ss-state">ANTEPRIMA</span></div>
          <div className="ss-messages">{current.messages.map(message => <article key={message.id} className={'ss-msg ' + (message.sender === 'Tu' ? 'mine' : '')}><p>{message.body}</p><small>{message.sender} · {message.time}</small></article>)}<div ref={endRef}/></div>
          <form className="ss-compose" onSubmit={sendMessage}><input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Scrivi un messaggio di prova…" aria-label="Messaggio"/><button className="ss-btn" disabled={!draft.trim()}>Invia ↑</button></form>
        </> : <div className="ss-messages">Seleziona una conversazione.</div>}
      </section>
    </section>
    {notice && <p className="ss-notice">{notice}</p>}
    <footer className="ss-foot">SpaceSignals · Accesso senza email e senza OTP · Messaggi dimostrativi solo su questo dispositivo; non vengono inviati.</footer>
  </main>;
}
