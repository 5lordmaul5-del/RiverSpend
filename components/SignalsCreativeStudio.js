import { useEffect, useMemo, useRef, useState } from 'react';

const EMOJI_BASES = ['😀','😎','🥰','🤩','🐸','🐱','🐼','👽','🤖','🦊','🐻','🐙'];
const DECORATIONS = ['✨','💖','🌊','🌟','👑','🎀','🔥','🪷','🛸','💎','🌈','🪽'];
const GIFT_PACK = [
  { id:'rose', name:'Rosa River', emoji:'🌹', note:'Un pensiero speciale' },
  { id:'heart', name:'Cuore d’oro', emoji:'💛', note:'Affetto e amicizia' },
  { id:'wave', name:'Onda River', emoji:'🌊', note:'Un saluto dal fiume' },
  { id:'star', name:'Stella brillante', emoji:'🌟', note:'Per celebrare' },
  { id:'rocket', name:'Viaggio stellare', emoji:'🚀', note:'Verso nuove avventure' },
  { id:'diamond', name:'Diamante', emoji:'💎', note:'Un dono prezioso' },
  { id:'lotus', name:'Loto sereno', emoji:'🪷', note:'Calma e armonia' },
  { id:'party', name:'Festa', emoji:'🎉', note:'Oggi si festeggia' },
  { id:'alien', name:'Saluto alieno', emoji:'👽', note:'Dal tuo universo' },
  { id:'dolphin', name:'Delfino', emoji:'🐬', note:'Energia positiva' },
  { id:'crown', name:'Corona', emoji:'👑', note:'Sei speciale' },
  { id:'butterfly', name:'Farfalla', emoji:'🦋', note:'Libertà e bellezza' }
];
const FILTERS = [
  { id:'normal', name:'Originale', css:'none' },
  { id:'warm', name:'Caldo', css:'sepia(.25) saturate(1.25)' },
  { id:'bw', name:'Bianco e nero', css:'grayscale(1)' },
  { id:'vivid', name:'Vivace', css:'saturate(1.65) contrast(1.08)' },
  { id:'soft', name:'Morbido', css:'brightness(1.08) saturate(.82)' },
  { id:'cool', name:'Freddo', css:'hue-rotate(15deg) saturate(1.12)' }
];

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function drawEmojiCanvas(base, decoration, background) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background; ctx.beginPath(); ctx.arc(256,256,238,0,Math.PI*2); ctx.fill();
  ctx.font = '300px system-ui, Apple Color Emoji, Segoe UI Emoji'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(base,256,270);
  ctx.font = '120px system-ui, Apple Color Emoji, Segoe UI Emoji'; ctx.fillText(decoration,390,125);
  return canvas;
}

export default function SignalsCreativeStudio({ open, onClose, onSendGift, onAttachFile, onRequirePremium }) {
  const [tab,setTab] = useState('gifts');
  const [base,setBase] = useState('😀');
  const [decoration,setDecoration] = useState('✨');
  const [background,setBackground] = useState('#d9f7f2');
  const [photoUrl,setPhotoUrl] = useState('');
  const [photoFile,setPhotoFile] = useState(null);
  const [filter,setFilter] = useState('normal');
  const [avatarFace,setAvatarFace] = useState('🧑‍🚀');
  const [avatarColor,setAvatarColor] = useState('#a5f3fc');
  const [avatarName,setAvatarName] = useState('Il mio avatar');
  const [busy,setBusy] = useState(false);
  const photoRef = useRef(null);
  const photoImageRef = useRef(null);
  const selectedFilter = useMemo(()=>FILTERS.find(x=>x.id===filter)||FILTERS[0],[filter]);

  useEffect(()=>{
    if(!photoFile){setPhotoUrl('');return;}
    const url=URL.createObjectURL(photoFile);setPhotoUrl(url);
    return ()=>URL.revokeObjectURL(url);
  },[photoFile]);

  if(!open) return null;

  function exportEmoji(send=false) {
    const canvas=drawEmojiCanvas(base,decoration,background);
    canvas.toBlob(blob=>{
      if(!blob)return;
      const file=new File([blob],'riversignals-emoji.png',{type:'image/png'});
      if(send && onAttachFile) onAttachFile(file);
      else downloadBlob(blob,'riversignals-emoji.png');
    },'image/png');
  }
  function exportAvatar(send=false) {
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=640;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=avatarColor;ctx.beginPath();ctx.arc(320,320,290,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.55)';ctx.beginPath();ctx.arc(210,190,80,0,Math.PI*2);ctx.fill();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='300px system-ui, Apple Color Emoji, Segoe UI Emoji';ctx.fillText(avatarFace,320,300);
    ctx.font='bold 34px system-ui';ctx.fillStyle='#073b4c';ctx.fillText(avatarName.slice(0,24),320,535);
    canvas.toBlob(blob=>{
      if(!blob)return;
      if(send && onAttachFile) onAttachFile(new File([blob],'river-avatar.png',{type:'image/png'}));
      else downloadBlob(blob,'river-avatar.png');
    },'image/png');
  }
  async function exportPhoto(send=false) {
    const image=photoImageRef.current;
    if(!image||busy)return;
    setBusy(true);
    try{
      const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      const ctx=canvas.getContext('2d');ctx.filter=selectedFilter.css;ctx.drawImage(image,0,0);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
      if(!blob)throw new Error('Esportazione foto non riuscita.');
      const file=new File([blob],'riversignals-foto-modificata.jpg',{type:'image/jpeg'});
      if(send && onAttachFile)onAttachFile(file);else downloadBlob(blob,'riversignals-foto-modificata.jpg');
    }catch(e){window.alert(e.message||'Errore durante la modifica della foto.');}
    finally{setBusy(false);}
  }
  function sendGift(gift){
    if(onSendGift)onSendGift(gift.emoji);
  }

  return <div className="fixed inset-0 z-[118] grid place-items-center bg-slate-950/75 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="signals-creative-title">
    <section className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-teal-200 bg-white shadow-2xl">
      <header className="flex items-center justify-between bg-gradient-to-r from-[#073b4c] to-[#087e8b] px-4 py-3 text-white">
        <div><div className="text-[10px] font-bold uppercase tracking-[.2em] text-teal-100">RiverSpaceSignals</div><h2 id="signals-creative-title" className="text-lg font-black">🎨 Creative Studio</h2></div>
        <button type="button" onClick={onClose} aria-label="Chiudi" className="rounded-full border border-white/40 px-3 py-1 text-xl">×</button>
      </header>
      <nav className="flex gap-2 overflow-x-auto border-b border-slate-200 p-3">
        {[['gifts','🎁 Gift'],['emoji','😊 Emoji'],['avatar','🧑‍🚀 Avatar'],['photo','🖼️ Foto']].map(([id,label])=><button key={id} type="button" onClick={()=>setTab(id)} className={'shrink-0 rounded-full px-4 py-2 text-xs font-bold '+(tab===id?'bg-[#073b4c] text-white':'bg-slate-100 text-slate-700')}>{label}</button>)}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab==='gifts'&&<div className="space-y-3">
          <p className="text-sm text-slate-600">Scegli un dono digitale, invialo nella chat oppure scarica il disegno per conservarlo.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{GIFT_PACK.map(g=><article key={g.id} className="rounded-2xl border border-slate-200 p-3 text-center shadow-sm"><div className="grid aspect-square place-items-center rounded-xl bg-gradient-to-br from-amber-50 to-teal-50 text-6xl">{g.emoji}</div><div className="mt-2 text-sm font-bold text-slate-800">{g.name}</div><div className="text-[11px] text-slate-500">{g.note}</div><div className="mt-2 grid grid-cols-2 gap-2"><button type="button" onClick={()=>sendGift(g)} className="rounded-lg bg-[#087e8b] px-2 py-2 text-xs font-bold text-white">Invia</button><button type="button" onClick={()=>{const canvas=drawEmojiCanvas(g.emoji,'✨','#fff2cc');canvas.toBlob(blob=>{if(blob)downloadBlob(blob,'gift-'+g.id+'.png');});}} className="rounded-lg border border-slate-300 px-2 py-2 text-xs font-bold">Scarica</button></div></article>)}</div>
        </div>}
        {tab==='emoji'&&<div className="space-y-4">
          <p className="text-sm text-slate-600">Combina una faccina, una decorazione e uno sfondo per creare la tua emoji personalizzata.</p>
          <div className="mx-auto grid h-44 w-44 place-items-center rounded-full text-7xl shadow-inner" style={{background}}><span className="relative">{base}<span className="absolute -right-7 -top-5 text-4xl">{decoration}</span></span></div>
          <div><div className="mb-2 text-xs font-bold text-slate-700">Scegli la faccina</div><div className="flex flex-wrap gap-2">{EMOJI_BASES.map(x=><button key={x} type="button" onClick={()=>setBase(x)} className={'rounded-xl p-2 text-3xl '+(base===x?'bg-teal-100 ring-2 ring-teal-500':'bg-slate-100')}>{x}</button>)}</div></div>
          <div><div className="mb-2 text-xs font-bold text-slate-700">Decorazione</div><div className="flex flex-wrap gap-2">{DECORATIONS.map(x=><button key={x} type="button" onClick={()=>setDecoration(x)} className={'rounded-xl p-2 text-2xl '+(decoration===x?'bg-amber-100 ring-2 ring-amber-400':'bg-slate-100')}>{x}</button>)}</div></div>
          <label className="block text-xs font-bold text-slate-700">Colore sfondo<input type="color" value={background} onChange={e=>setBackground(e.target.value)} className="ml-3 h-9 w-14 align-middle"/></label>
          <div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>exportEmoji(false)} className="rounded-xl border border-slate-300 px-3 py-3 text-sm font-bold">Scarica PNG</button><button type="button" onClick={()=>exportEmoji(true)} className="rounded-xl bg-[#087e8b] px-3 py-3 text-sm font-bold text-white">Invia in chat</button></div>
        </div>}
        {tab==='avatar'&&<div className="space-y-4">
          <p className="text-sm text-slate-600">Crea un avatar illustrato e scaricalo come immagine PNG. È un avatar grafico, non una fotografia realistica.</p>
          <div className="mx-auto grid h-48 w-48 place-items-center rounded-full text-8xl shadow-inner" style={{background:avatarColor}}>{avatarFace}</div>
          <input value={avatarName} maxLength={24} onChange={e=>setAvatarName(e.target.value)} placeholder="Nome avatar" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-sm"/>
          <div className="flex flex-wrap gap-2">{['🧑‍🚀','👩‍🚀','👨‍🚀','🧙','🧝','🦸','👽','🤖','🐼','🦊','🐱','🐉'].map(x=><button key={x} type="button" onClick={()=>setAvatarFace(x)} className={'rounded-xl p-2 text-3xl '+(avatarFace===x?'bg-teal-100 ring-2 ring-teal-500':'bg-slate-100')}>{x}</button>)}</div>
          <label className="block text-xs font-bold text-slate-700">Colore avatar<input type="color" value={avatarColor} onChange={e=>setAvatarColor(e.target.value)} className="ml-3 h-9 w-14 align-middle"/></label>
          <div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>exportAvatar(false)} className="rounded-xl border border-slate-300 px-3 py-3 text-sm font-bold">Scarica avatar PNG</button><button type="button" onClick={()=>exportAvatar(true)} className="rounded-xl bg-[#087e8b] px-3 py-3 text-sm font-bold text-white">Invia in chat</button></div>
        </div>}
        {tab==='photo'&&<div className="space-y-4">
          <p className="text-sm text-slate-600">Carica una foto, applica un filtro e scarica la copia modificata oppure allegala alla chat. L'originale non viene sovrascritto.</p>
          <label className="block cursor-pointer rounded-xl border-2 border-dashed border-teal-300 bg-teal-50 p-4 text-center text-sm font-bold text-teal-900">📷 Scegli una foto<input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={e=>{setPhotoFile(e.target.files?.[0]||null);setFilter('normal');}}/></label>
          {photoUrl&&<><img ref={photoImageRef} src={photoUrl} alt="Anteprima foto da modificare" className="mx-auto max-h-72 max-w-full rounded-xl object-contain shadow" style={{filter:selectedFilter.css}}/><div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{FILTERS.map(f=><button key={f.id} type="button" onClick={()=>setFilter(f.id)} className={'rounded-lg border px-2 py-2 text-xs font-semibold '+(filter===f.id?'border-teal-600 bg-teal-50 text-teal-900':'border-slate-200')}>{f.name}</button>)}</div><div className="grid grid-cols-2 gap-2"><button type="button" disabled={busy} onClick={()=>exportPhoto(false)} className="rounded-xl border border-slate-300 px-3 py-3 text-sm font-bold disabled:opacity-50">{busy?'Elaboro…':'Scarica foto'}</button><button type="button" disabled={busy} onClick={()=>exportPhoto(true)} className="rounded-xl bg-[#087e8b] px-3 py-3 text-sm font-bold text-white disabled:opacity-50">Allega alla chat</button></div></>}
        </div>}
      </div>
      <footer className="border-t border-slate-100 px-4 py-3 text-[11px] text-slate-500">Le immagini create restano sul dispositivo finché non scegli di scaricarle o inviarle.</footer>
    </section>
  </div>;
}
