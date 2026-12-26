import React from 'react';

export const RIVERSPEND_STICKERS = [
  { id: 'uploaded-emoji-01-06', label: 'Emoji RiverSpend 01-06', image: '/riverspend-emoji/family-01-emoji-06.png', colors: ['#67e8f9','#075985'] },
  { id: 'river', label: 'Fiume', glyph: '🌊', colors: ['#00d9ff','#075985'] },
  { id: 'red-fish', label: 'Pesciolino', glyph: '🐠', colors: ['#fb7185','#be123c'] },
  { id: 'gold', label: 'Pepita', glyph: '🪙', colors: ['#fde68a','#b45309'] },
  { id: 'net', label: 'Rete', glyph: '🕸️', colors: ['#a5f3fc','#0e7490'] },
  { id: 'river-r', label: 'R RiverSpend', glyph: 'Ｒ', colors: ['#67e8f9','#0369a1'] },
  { id: 'robot', label: 'Nova', glyph: '🤖', colors: ['#67e8f9','#164e63'] },
  { id: 'heart', label: 'Cuore', glyph: '💗', colors: ['#f9a8d4','#9d174d'] },
  { id: 'hug', label: 'Abbraccio', glyph: '🤗', colors: ['#fcd34d','#b45309'] },
  { id: 'rocket', label: 'Razzo', glyph: '🚀', colors: ['#7dd3fc','#075985'] },
  { id: 'planet', label: 'Pianeta', glyph: '🪐', colors: ['#a5f3fc','#155e75'] },
  { id: 'shield', label: 'Protezione', glyph: '🛡️', colors: ['#6ee7b7','#065f46'] },
  { id: 'package', label: 'Pacco', glyph: '📦', colors: ['#fcd34d','#92400e'] },
  { id: 'shop', label: 'Market', glyph: '🛍️', colors: ['#67e8f9','#155e75'] },
  { id: 'money', label: 'RiverMoney', glyph: 'Ｒ', colors: ['#fde68a','#a16207'] },
  { id: 'rsp', label: 'Punti RSP', glyph: '🏅', colors: ['#fef08a','#a16207'] },
  { id: 'team', label: 'Community', glyph: '🤝', colors: ['#93c5fd','#1e40af'] },
  { id: 'spark', label: 'Energia', glyph: '✨', colors: ['#fef08a','#a16207'] },
  { id: 'party', label: 'Festa', glyph: '🥳', colors: ['#fcd34d','#92400e'] },
  { id: 'nature', label: 'Natura', glyph: '🍀', colors: ['#86efac','#166534'] },
  { id: 'delivery', label: 'Consegna', glyph: '🚚', colors: ['#7dd3fc','#075985'] },
  { id: 'diamond', label: 'Diamante', glyph: '💎', colors: ['#a5f3fc','#155e75'] },
  { id: 'crown', label: 'Reale', glyph: '👑', colors: ['#fde68a','#92400e'] },
  { id: 'wave-hi', label: 'Ciao!', glyph: '👋', colors: ['#67e8f9','#0e7490'] },
  { id: 'fire', label: 'Fuoco', glyph: '🔥', colors: ['#fdba74','#c2410c'] },
];

export function RiverSpendSticker({ id, size = 88, className = '' }) {
  const item = RIVERSPEND_STICKERS.find(sticker => sticker.id === id);
  if (!item) return null;
  if (item.image) return <img src={item.image} width={size} height={size} alt={item.label} className={className} style={{ objectFit: 'contain' }} />;
  const gradientId = 'rs-' + id.replace(/[^a-z0-9]/gi, '');
  return <svg className={className} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={'Sticker RiverSpend: ' + item.label}>
    <defs>
      <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={item.colors[0]} /><stop offset="100%" stopColor={item.colors[1]} /></linearGradient>
      <filter id={gradientId + '-shadow'} x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#001827" floodOpacity=".35" /></filter>
    </defs>
    <circle cx="50" cy="50" r="46" fill={'url(#' + gradientId + ')'} stroke="#e0fbff" strokeWidth="3" filter={'url(#' + gradientId + '-shadow)'} />
    <circle cx="50" cy="50" r="39" fill="#062b40" fillOpacity=".22" stroke="#ffffff" strokeOpacity=".48" strokeWidth="1.5" />
    <text x="50" y={item.id === 'river-r' || item.id === 'money' ? '67' : '66'} textAnchor="middle" fontSize={item.glyph === 'Ｒ' ? '54' : '48'} fontFamily="system-ui, Apple Color Emoji, Segoe UI Emoji" fontWeight="800" fill="#ffffff" stroke="#073b4c" strokeWidth=".8" paintOrder="stroke">{item.glyph}</text>
    <path d="M17 76 Q50 88 83 76" fill="none" stroke="#ffffff" strokeOpacity=".65" strokeWidth="2" strokeLinecap="round" />
    <circle cx="78" cy="21" r="10" fill="#facc15" stroke="#fff7c2" strokeWidth="2" />
    <text x="78" y="25" textAnchor="middle" fontSize="11" fontWeight="900" fill="#713f12">R</text>
  </svg>;
}

export default function RiverSpendStickerPicker({ onSelect }) {
  return <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
    {RIVERSPEND_STICKERS.map(item => <button key={item.id} type="button" onClick={() => onSelect(item.id)} aria-label={'Invia sticker ' + item.label} title={item.label} className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-cyan-100 bg-slate-50 p-2 text-slate-700 transition active:scale-95 hover:border-cyan-400 hover:bg-cyan-50">
      <RiverSpendSticker id={item.id} size={58} />
      <span className="w-full truncate text-[10px] font-semibold">{item.label}</span>
    </button>)}
  </div>;
}


// RiverSpendEmoji v1.0 — shared original sticker/emoji catalogue.
export const RIVERSPEND_EMOJI_VERSION = '1.1.0';
export const RIVERSPEND_EMOJI = [
  { id: 'wave', label: 'Onda', glyph: '🌊', category: 'River' },
  { id: 'fish', label: 'Pesce rosso', glyph: '🐠', category: 'River' },
  { id: 'gold', label: 'Pepita', glyph: '🪙', category: 'River' },
  { id: 'net', label: 'Rete', glyph: '🕸️', category: 'River' },
  { id: 'nova', label: 'Nova', glyph: '🤖', category: 'River' },
  { id: 'heart', label: 'Cuore', glyph: '💗', category: 'Emozioni' },
  { id: 'hug', label: 'Abbraccio', glyph: '🤗', category: 'Emozioni' },
  { id: 'smile', label: 'Sorriso', glyph: '😁', category: 'Emozioni' },
  { id: 'laugh', label: 'Risata', glyph: '🤣', category: 'Emozioni' },
  { id: 'cool', label: 'Occhiali', glyph: '😎', category: 'Emozioni' },
  { id: 'spark', label: 'Scintille', glyph: '✨', category: 'Energia' },
  { id: 'rocket', label: 'Razzo', glyph: '🚀', category: 'Energia' },
  { id: 'fire', label: 'Fuoco', glyph: '🔥', category: 'Energia' },
  { id: 'planet', label: 'Pianeta', glyph: '🪐', category: 'Energia' },
  { id: 'shield', label: 'Protezione', glyph: '🛡️', category: 'RiverSpend' },
  { id: 'package', label: 'Pacco', glyph: '📦', category: 'RiverSpend' },
  { id: 'shop', label: 'Market', glyph: '🛍️', category: 'RiverSpend' },
  { id: 'money', label: 'RiverMoney', glyph: '💰', category: 'RiverSpend' },
  { id: 'medal', label: 'Punti RSP', glyph: '🏅', category: 'RiverSpend' },
  { id: 'team', label: 'Community', glyph: '🤝', category: 'Community' },
  { id: 'nature', label: 'Natura', glyph: '🍀', category: 'Community' },
  { id: 'delivery', label: 'Consegna', glyph: '🚚', category: 'RiverSpend' },
  { id: 'diamond', label: 'Diamante', glyph: '💎', category: 'RiverSpend' },
  { id: 'crown', label: 'Reale', glyph: '👑', category: 'RiverSpend' },
  { id: 'smile-soft', label: 'Sorriso dolce', glyph: '😊', category: 'Emozioni' },
  { id: 'grin', label: 'Sorriso grande', glyph: '😃', category: 'Emozioni' },
  { id: 'joy', label: 'Lacrime di gioia', glyph: '😂', category: 'Emozioni' },
  { id: 'wink', label: 'Occhiolino', glyph: '😉', category: 'Emozioni' },
  { id: 'blush', label: 'Guance rosse', glyph: '☺️', category: 'Emozioni' },
  { id: 'kiss', label: 'Bacio', glyph: '😘', category: 'Emozioni' },
  { id: 'thinking', label: 'Ci penso', glyph: '🤔', category: 'Emozioni' },
  { id: 'wow', label: 'Stupore', glyph: '😮', category: 'Emozioni' },
  { id: 'shy', label: 'Timidezza', glyph: '😳', category: 'Emozioni' },
  { id: 'sleepy', label: 'Sonnolenza', glyph: '😴', category: 'Emozioni' },
  { id: 'cry', label: 'Tristezza', glyph: '😢', category: 'Emozioni' },
  { id: 'strong', label: 'Forza', glyph: '💪', category: 'Emozioni' },
  { id: 'clap', label: 'Applauso', glyph: '👏', category: 'Emozioni' },
  { id: 'hands', label: 'Grazie', glyph: '🙏', category: 'Emozioni' },
  { id: 'dance', label: 'Ballo', glyph: '💃', category: 'Emozioni' },
  { id: 'party-hat', label: 'Festeggia', glyph: '🎉', category: 'Energia' },
  { id: 'star', label: 'Stella', glyph: '⭐', category: 'Energia' },
  { id: 'comet', label: 'Cometa', glyph: '☄️', category: 'Energia' },
  { id: 'lightning', label: 'Fulmine', glyph: '⚡', category: 'Energia' },
  { id: 'rainbow', label: 'Arcobaleno', glyph: '🌈', category: 'Energia' },
  { id: 'sun', label: 'Sole', glyph: '☀️', category: 'River' },
  { id: 'moon', label: 'Luna', glyph: '🌙', category: 'River' },
  { id: 'cloud', label: 'Nuvola', glyph: '☁️', category: 'River' },
  { id: 'rain', label: 'Pioggia', glyph: '🌧️', category: 'River' },
  { id: 'snow', label: 'Neve', glyph: '❄️', category: 'River' },
  { id: 'water-drop', label: 'Goccia', glyph: '💧', category: 'River' },
  { id: 'sailboat', label: 'Barca', glyph: '⛵', category: 'River' },
  { id: 'anchor', label: 'Ancora', glyph: '⚓', category: 'River' },
  { id: 'dolphin', label: 'Delfino', glyph: '🐬', category: 'River' },
  { id: 'turtle', label: 'Tartaruga', glyph: '🐢', category: 'River' },
  { id: 'whale', label: 'Balena', glyph: '🐳', category: 'River' },
  { id: 'octopus', label: 'Polpo', glyph: '🐙', category: 'River' },
  { id: 'crab', label: 'Granchio', glyph: '🦀', category: 'River' },
  { id: 'shell', label: 'Conchiglia', glyph: '🐚', category: 'River' },
  { id: 'frog', label: 'Rana', glyph: '🐸', category: 'Community' },
  { id: 'butterfly', label: 'Farfalla', glyph: '🦋', category: 'Community' },
  { id: 'flower', label: 'Fiore', glyph: '🌸', category: 'Community' },
  { id: 'tree', label: 'Albero', glyph: '🌳', category: 'Community' },
  { id: 'leaf', label: 'Foglia', glyph: '🍃', category: 'Community' },
  { id: 'mountain', label: 'Montagna', glyph: '🏔️', category: 'Community' },
  { id: 'camp', label: 'Campeggio', glyph: '🏕️', category: 'Community' },
  { id: 'paw', label: 'Zampa', glyph: '🐾', category: 'Community' },
  { id: 'bird', label: 'Uccellino', glyph: '🐦', category: 'Community' },
  { id: 'bee', label: 'Ape', glyph: '🐝', category: 'Community' },
  { id: 'coffee', label: 'Caffè', glyph: '☕', category: 'Community' },
  { id: 'pizza', label: 'Pizza', glyph: '🍕', category: 'Community' },
  { id: 'apple', label: 'Mela', glyph: '🍎', category: 'Community' },
  { id: 'strawberry', label: 'Fragola', glyph: '🍓', category: 'Community' },
  { id: 'watermelon', label: 'Anguria', glyph: '🍉', category: 'Community' },
  { id: 'cake', label: 'Torta', glyph: '🎂', category: 'Community' },
  { id: 'gift', label: 'Regalo', glyph: '🎁', category: 'RiverSpend' },
  { id: 'cart', label: 'Carrello', glyph: '🛒', category: 'RiverSpend' },
  { id: 'tag', label: 'Etichetta', glyph: '🏷️', category: 'RiverSpend' },
  { id: 'wallet', label: 'Portafoglio', glyph: '👛', category: 'RiverSpend' },
  { id: 'card', label: 'Carta', glyph: '💳', category: 'RiverSpend' },
  { id: 'receipt', label: 'Ricevuta', glyph: '🧾', category: 'RiverSpend' },
  { id: 'truck', label: 'Camion', glyph: '🚛', category: 'RiverSpend' },
  { id: 'parcel', label: 'Pacco regalo', glyph: '🎁', category: 'RiverSpend' },
  { id: 'lock', label: 'Lucchetto', glyph: '🔒', category: 'RiverSpend' },
  { id: 'key', label: 'Chiave', glyph: '🔑', category: 'RiverSpend' },
  { id: 'bell', label: 'Campanella', glyph: '🔔', category: 'RiverSpend' },
  { id: 'check', label: 'Confermato', glyph: '✅', category: 'RiverSpend' },
  { id: 'idea', label: 'Idea', glyph: '💡', category: 'Energia' },
  { id: 'target', label: 'Obiettivo', glyph: '🎯', category: 'Energia' },
  { id: 'game', label: 'Gioco', glyph: '🎮', category: 'Community' },
  { id: 'music', label: 'Musica', glyph: '🎵', category: 'Community' },
  { id: 'camera', label: 'Fotocamera', glyph: '📸', category: 'Community' },
  { id: 'book', label: 'Libro', glyph: '📚', category: 'Community' },
  { id: 'document', label: 'Documento', glyph: '📄', category: 'Community' },
  { id: 'globe', label: 'Mondo', glyph: '🌍', category: 'Community' },
  { id: 'chat', label: 'Conversazione', glyph: '💬', category: 'Community' },
  { id: 'megaphone', label: 'Voce', glyph: '📣', category: 'Community' },
  { id: 'rocketship', label: 'Decollo', glyph: '🛸', category: 'Energia' },
  { id: 'meditation', label: 'Pace', glyph: '🧘', category: 'Emozioni' },
  { id: 'fox', label: 'Volpe', glyph: '🦊', category: 'Community' },
  { id: 'owl', label: 'Gufo', glyph: '🦉', category: 'Community' },
];

export function RiverSpendEmojiPicker({ onSelect }) {
  return <div className="grid grid-cols-6 gap-2 sm:grid-cols-8" aria-label="RiverSpendEmoji">
    {RIVERSPEND_EMOJI.map((item) => <button key={item.id} type="button" onClick={() => onSelect(item.glyph)} title={item.label} aria-label={item.label} className="grid aspect-square place-items-center rounded-xl border border-cyan-200/20 bg-[#0b526b] text-2xl transition hover:border-amber-300/70 hover:bg-[#116b83] active:scale-95">{item.glyph}</button>)}
  </div>;
}
