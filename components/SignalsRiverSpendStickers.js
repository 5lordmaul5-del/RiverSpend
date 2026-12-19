import React, { useState } from 'react';

// Pacchetto RiverSpend Exclusive: 8 famiglie tematiche, gratuito per tutti i tester.
export const RIVERSPEND_EMOJI_FAMILIES = [
  { id: 'originals', label: 'RiverSpend Originals', icon: '🌊', items: [
    ['river','Fiume','🌊'],['river-r','Logo River','Ｒ'],['boat','Barca','🛶'],['net','Rete','🕸️'],['red-fish','Pesciolino rosso','🐠'],['gold','Pepita d’oro','🪙']
  ]},
  { id: 'chat', label: 'SpaceSignals Chat', icon: '💬', items: [
    ['chat','Messaggio','💬'],['voice','Voce','🎙️'],['video','Videochiamata','📹'],['call','Chiamata','📞'],['mail','Messaggio per te','💌'],['bell','Segnale','🔔']
  ]},
  { id: 'emotions', label: 'Emozioni', icon: '❤️', items: [
    ['love','Amore','❤️'],['joy','Felicità','😄'],['wow','Wow','🤩'],['hug','Abbraccio','🤗'],['wink','Complicità','😉'],['thanks','Grazie','🙏']
  ]},
  { id: 'nature', label: 'Avventura e Natura', icon: '🏞️', items: [
    ['mountain','Montagne','🏔️'],['waterfall','Cascata','💦'],['bamboo','Bambù','🎋'],['camp','Campeggio','⛺'],['compass','Bussola','🧭'],['rocket','Esplorazione','🚀']
  ]},
  { id: 'market', label: 'Shopping & Market', icon: '🛍️', items: [
    ['shop','Negozio','🏪'],['cart','Carrello','🛒'],['package','Pacco','📦'],['delivery','Consegna','🚚'],['gift','Regalo','🎁'],['deal','Occasione','🏷️']
  ]},
  { id: 'money', label: 'RiverMoney & RSP', icon: '🪙', items: [
    ['money','RiverMoney','Ｒ'],['rsp','Punti RSP','🏅'],['coin','Moneta','🪙'],['piggy','Risparmio','🐷'],['growth','Crescita','📈'],['treasure','Tesoro','💎']
  ]},
  { id: 'community', label: 'Community', icon: '🤝', items: [
    ['team','Squadra','👥'],['handshake','Insieme','🤝'],['friend','Amicizia','🫶'],['world','Mondo','🌍'],['support','Supporto','🫂'],['star','Stella','⭐']
  ]},
  { id: 'special', label: 'SpaceSignals Special', icon: '✨', items: [
    ['nova','Nova AI','🤖'],['shield','Protezione','🛡️'],['crown','Reale','👑'],['party','Festa','🥳'],['spark','Energia','✨'],['diamond','Diamante speciale','💠']
  ]}
];

export const RIVERSPEND_STICKERS = RIVERSPEND_EMOJI_FAMILIES.flatMap(family =>
  family.items.map(([id, label, glyph]) => ({ id, label, glyph, family: family.id }))
);

export function RiverSpendSticker({ id, size = 88, className = '' }) {
  const item = RIVERSPEND_STICKERS.find(sticker => sticker.id === id);
  if (!item) return null;
  const colors = {
    originals: ['#67e8f9','#075985'], chat: ['#c4b5fd','#5b21b6'],
    emotions: ['#fda4af','#be123c'], nature: ['#86efac','#166534'],
    market: ['#f9a8d4','#9d174d'], money: ['#fde68a','#a16207'],
    community: ['#93c5fd','#1e40af'], special: ['#fef08a','#7e22ce']
  }[item.family] || ['#67e8f9','#075985'];
  const gradientId = 'rs-emoji-' + id.replace(/[^a-z0-9]/gi, '');
  return <svg className={className} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={'Emoji RiverSpend: ' + item.label}>
    <defs>
      <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={colors[0]} /><stop offset="100%" stopColor={colors[1]} /></linearGradient>
      <filter id={gradientId + '-shadow'} x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#001827" floodOpacity=".35" /></filter>
    </defs>
    <circle cx="50" cy="50" r="46" fill={'url(#' + gradientId + ')'} stroke="#e0fbff" strokeWidth="3" filter={'url(#' + gradientId + '-shadow)'} />
    <circle cx="50" cy="50" r="39" fill="#062b40" fillOpacity=".18" stroke="#ffffff" strokeOpacity=".5" strokeWidth="1.5" />
    <text x="50" y={item.glyph === 'Ｒ' ? '68' : '67'} textAnchor="middle" fontSize={item.glyph === 'Ｒ' ? '58' : '49'} fontFamily="system-ui, Apple Color Emoji, Segoe UI Emoji" fontWeight="800" fill="#ffffff" stroke="#073b4c" strokeWidth=".8" paintOrder="stroke">{item.glyph}</text>
    <path d="M17 77 Q50 88 83 77" fill="none" stroke="#ffffff" strokeOpacity=".65" strokeWidth="2" strokeLinecap="round" />
    <circle cx="79" cy="20" r="9" fill="#facc15" stroke="#fff7c2" strokeWidth="2" />
    <text x="79" y="24" textAnchor="middle" fontSize="10" fontWeight="900" fill="#713f12">R</text>
  </svg>;
}

export default function RiverSpendStickerPicker({ onSelect }) {
  const [familyId, setFamilyId] = useState('originals');
  const family = RIVERSPEND_EMOJI_FAMILIES.find(item => item.id === familyId) || RIVERSPEND_EMOJI_FAMILIES[0];
  return <div className="flex flex-col gap-2">
    <div className="grid grid-cols-2 gap-1" role="tablist" aria-label="Famiglie emoji RiverSpend">
      {RIVERSPEND_EMOJI_FAMILIES.map(item => <button key={item.id} type="button" role="tab" aria-selected={familyId === item.id} onClick={() => setFamilyId(item.id)} className={'rounded-lg border px-2 py-2 text-left text-[11px] font-bold transition ' + (familyId === item.id ? 'border-cyan-400 bg-cyan-50 text-cyan-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}>
        <span className="mr-1 text-base">{item.icon}</span>{item.label}
      </button>)}
    </div>
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="tabpanel" aria-label={family.label}>
      {family.items.map(([id, label]) => <button key={id} type="button" onClick={() => onSelect(id)} aria-label={'Invia emoji ' + label} title={label} className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-cyan-100 bg-slate-50 p-2 text-slate-700 transition active:scale-95 hover:border-cyan-400 hover:bg-cyan-50">
        <RiverSpendSticker id={id} size={54} />
        <span className="w-full truncate text-[10px] font-semibold">{label}</span>
      </button>)}
    </div>
  </div>;
}
