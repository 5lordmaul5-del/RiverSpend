'use client';
import { useEffect, useRef, useState } from 'react';

const initialChats = [
 {id:'team',title:'RiverSpend Team',kind:'group',subtitle:'Spazio di lavoro',messages:[
  {id:1,sender:'NOVA',body:'Benvenuto in SpaceSignals. Questa è l’anteprima libera: puoi esplorare l’interfaccia e provare i messaggi.',time:'09:40'},
  {id:2,sender:'Elena',body:'Qui potremo organizzare conversazioni, gruppi e riunioni.',time:'09:42'}
 ]},
 {id:'nova',title:'NOVA · Assistente',kind:'direct',subtitle:'Assistente RiverSSAI',messages:[
  {id:3,sender:'NOVA',body:'Sono pronta. Scrivi un messaggio per provare la chat dimostrativa.',time:'10:05'}
 ]},
 {id:'idee',title:'Idee e progetti',kind:'group',subtitle:'Gruppo dimostrativo',messages:[
  {id:4,sender:'Marco',body:'Raccogliamo qui le idee per i prossimi sviluppi.',time:'Ieri'}
 ]}
];

export default function Home() {
 const [chats,setChats]=useState(initialChats),[active,setActive]=useState('team');
 const [draft,setDraft]=useState(''),[tab,setTab]=useState('chat'),[notice,setNotice]=useState('');
 const [search,setSearch]=useState('');
 const endRef=useRef(null);
 const current=chats.find(c=>c.id===active);
 useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'});},[active,chats]);
 function sendMessage(e){
  e.preventDefault();
  const body=draft.trim();
  if(!body||!active)return;
  setChats(old=>old.map(c=>c.id===active?{...c,messages:[...c.messages,{id:Date.now(),sender:'Tu',body,time:new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}]}:c));
  setDraft('');
 }
 function createChat(){
  const title=search.trim();
  if(!title){setNotice('Scrivi un nome per creare una conversazione dimostrativa.');return;}
  const id='demo-'+Date.now();
  setChats(old=>[{id,title,kind:'direct',subtitle:'Conversazione dimostrativa',messages:[{id:Date.now()+1,sender:'NOVA',body:'Conversazione di prova pronta. Puoi inviare messaggi in questa anteprima.',time:new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}]},...old]);
  setActive(id);setSearch('');setTab('chat');setNotice('');
 }
 return <main className="shell">
  <header><div className="brand"><span>✦</span><div><b>SpaceSignals</b><small>by RiverSpend</small></div></div><div className="user"><span>Accesso libero</span><span className="ghost">Anteprima</span></div></header>
  <section className="layout"><aside className="sidebar"><div className="side-head"><h2>Messaggi</h2><button className="new" onClick={()=>setTab('new')}>＋</button></div>
   <div className="tabs"><button className={tab==='chat'?'selected':''} onClick={()=>setTab('chat')}>Chat</button><button className={tab==='new'?'selected':''} onClick={()=>setTab('new')}>Nuova chat</button></div>
   {tab==='new'?<div className="searchbox"><input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')createChat();}} placeholder="Nome della conversazione…"/><button className="welcome button" onClick={createChat}>Crea conversazione</button></div>:<div className="chatlist">{chats.map(c=><button key={c.id} className={'chatitem '+(active===c.id?'active':'')} onClick={()=>setActive(c.id)}><span className="avatar">{c.kind==='group'?'◎':'◉'}</span><span><b>{c.title}</b><small>{c.subtitle}</small></span></button>)}</div>}
   <div className="side-footer"><span className="online-dot"/> Modalità libera dimostrativa</div>
  </aside>
  <section className="conversation">{current?<><div className="conv-head"><div><h2>{current.title}</h2><small>{current.subtitle}</small></div><span className="secure">● Demo locale</span></div><div className="messages">{current.messages.map(m=><div key={m.id} className={'message '+(m.sender==='Tu'?'mine':'')}><p>{m.body}</p><small>{m.sender} · {m.time}</small></div>)}<div ref={endRef}/></div><form className="composer" onSubmit={sendMessage}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Scrivi un messaggio di prova…"/><button disabled={!draft.trim()}>Invia ↑</button></form></>:<div className="welcome"><div className="orb">✦</div><h2>Le connessioni prendono forma.</h2><p>Seleziona una conversazione o avviane una nuova.</p><button onClick={()=>setTab('new')}>＋ Nuova conversazione</button></div>}</section></section>
  {notice&&<div className="toast" onClick={()=>setNotice('')}>{notice}　×</div>}
  <footer>SpaceSignals V2 · Anteprima libera · Messaggi dimostrativi non inviati</footer>
 </main>;
}
