import React from 'react';

export const RIVERSPEND_STICKERS = [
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

// Regali del Fiume — set esclusivo SpaceSignals by RiverSpend.
// Ogni gift è disegnato da zero in codice SVG: nessun asset esterno,
// nessuna copia di set WhatsApp/Telegram o di altri sticker.
export const RIVERSPEND_GIFTS = [
  { id: 'onda-del-fiume', label: 'Onda del Fiume', category: 'Fiume', shape: 'wave', colors: ['#22d3ee', '#075985'] },
  { id: 'goccia-viva', label: 'Goccia Viva', category: 'Fiume', shape: 'drop', colors: ['#7dd3fc', '#0369a1'] },
  { id: 'pesciolino-rosso', label: 'Pesciolino Rosso', category: 'Fiume', shape: 'fish', colors: ['#fb7185', '#be123c'] },
  { id: 'conchiglia-del-fiume', label: 'Conchiglia del Fiume', category: 'Fiume', shape: 'shell', colors: ['#fda4af', '#9d174d'] },
  { id: 'ancora-sicura', label: 'Ancora Sicura', category: 'Fiume', shape: 'anchor', colors: ['#a5b4fc', '#3730a3'] },
  { id: 'barca-del-fiume', label: 'Barca del Fiume', category: 'Fiume', shape: 'boat', colors: ['#fbbf24', '#92400e'] },
  { id: 'fiore-di-riva', label: 'Fiore di Riva', category: 'Fiume', shape: 'flower', colors: ['#f9a8d4', '#be185d'] },
  { id: 'arcobaleno-sul-fiume', label: 'Arcobaleno sul Fiume', category: 'Fiume', shape: 'rainbow', colors: ['#facc15', '#0369a1'] },
  { id: 'razzo-segnale', label: 'Razzo Segnale', category: 'Spazio', shape: 'rocket', colors: ['#38bdf8', '#1e3a8a'] },
  { id: 'pianeta-river', label: 'Pianeta River', category: 'Spazio', shape: 'planet', colors: ['#2dd4bf', '#134e4a'] },
  { id: 'stella-segnale', label: 'Stella Segnale', category: 'Spazio', shape: 'star', colors: ['#fde047', '#b45309'] },
  { id: 'luna-del-fiume', label: 'Luna del Fiume', category: 'Spazio', shape: 'moon', colors: ['#e0e7ff', '#4338ca'] },
  { id: 'cometa-veloce', label: 'Cometa Veloce', category: 'Spazio', shape: 'comet', colors: ['#67e8f9', '#155e75'] },
  { id: 'satellite-amico', label: 'Satellite Amico', category: 'Spazio', shape: 'satellite', colors: ['#93c5fd', '#1d4ed8'] },
  { id: 'cornetta-spaziale', label: 'Cornetta Spaziale', category: 'Spazio', shape: 'phone', colors: ['#6ee7b7', '#065f46'] },
  { id: 'sole-del-mattino', label: 'Sole del Mattino', category: 'Spazio', shape: 'sun', colors: ['#fdba74', '#c2410c'] },
  { id: 'cuore-azzurro', label: 'Cuore Azzurro', category: 'Festa', shape: 'heart', colors: ['#38bdf8', '#075985'] },
  { id: 'torta-del-fiume', label: 'Torta del Fiume', category: 'Festa', shape: 'cake', colors: ['#f9a8d4', '#9d174d'] },
  { id: 'palloncino-festa', label: 'Palloncino Festa', category: 'Festa', shape: 'balloon', colors: ['#f87171', '#991b1b'] },
  { id: 'nota-del-fiume', label: 'Nota del Fiume', category: 'Festa', shape: 'music', colors: ['#c4b5fd', '#6d28d9'] },
  { id: 'trofeo-del-fiume', label: 'Trofeo del Fiume', category: 'Festa', shape: 'trophy', colors: ['#fde68a', '#92400e'] },
  { id: 'corona-ceo', label: 'Corona CEO', category: 'Festa', shape: 'crown', colors: ['#facc15', '#854d0e'] },
  { id: 'diamante-river', label: 'Diamante River', category: 'Festa', shape: 'diamond', colors: ['#a5f3fc', '#0e7490'] },
  { id: 'fiore-festa', label: 'Fiore Festa', category: 'Festa', shape: 'flower', colors: ['#fda4af', '#be123c'] },
  { id: 'moneta-river', label: 'Moneta River', category: 'Shop', shape: 'coin', colors: ['#fde68a', '#a16207'] },
  { id: 'carrello-river', label: 'Carrello River', category: 'Shop', shape: 'cart', colors: ['#67e8f9', '#155e75'] },
  { id: 'borsa-shop', label: 'Borsa Shop', category: 'Shop', shape: 'bag', colors: ['#6ee7b7', '#065f46'] },
  { id: 'pacco-regalo', label: 'Pacco Regalo', category: 'Shop', shape: 'box', colors: ['#fbbf24', '#92400e'] },
  { id: 'chiave-del-fiume', label: 'Chiave del Fiume', category: 'Shop', shape: 'key', colors: ['#fcd34d', '#b45309'] },
  { id: 'campanella-river', label: 'Campanella River', category: 'Shop', shape: 'bell', colors: ['#fde047', '#a16207'] },
  { id: 'etichetta-river', label: 'Etichetta River', category: 'Shop', shape: 'tag', colors: ['#86efac', '#166534'] },
  { id: 'consegna-lampo', label: 'Consegna Lampo', category: 'Shop', shape: 'truck', colors: ['#7dd3fc', '#075985'] },
];

function riverGiftEmblem(shape, accent, deep) {
  const s = { fill: accent, stroke: '#ffffff', strokeWidth: 2.4, strokeLinejoin: 'round', strokeLinecap: 'round' };
  switch (shape) {
    case 'wave': return <g fill="none" stroke={accent} strokeWidth="7" strokeLinecap="round"><path d="M-26 8 Q-13 -8 0 8 T26 8" /><path d="M-26 22 Q-13 6 0 22 T26 22" opacity=".65" /><circle cx="18" cy="-16" r="6" fill="#fde047" stroke="none" /></g>;
    case 'drop': return <path d="M0 -28 C14 -8 22 4 22 14 A22 22 0 1 1 -22 14 C-22 4 -14 -8 0 -28 Z" {...s} />;
    case 'fish': return <g><path d="M-28 0 Q-6 -20 16 -6 L30 -18 L26 0 L30 18 L16 6 Q-6 20 -28 0 Z" {...s} /><circle cx="-14" cy="-3" r="3.4" fill="#082f49" /></g>;
    case 'shell': return <g><path d="M0 24 L-26 -6 A28 28 0 0 1 26 -6 Z" {...s} /><path d="M0 24 L-14 -18 M0 24 L0 -24 M0 24 L14 -18" stroke="#ffffff" strokeWidth="2.4" fill="none" /></g>;
    case 'anchor': return <g fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round"><circle cx="0" cy="-20" r="7" /><path d="M0 -13 L0 24 M-18 -2 L18 -2 M-24 10 Q-20 26 0 26 Q20 26 24 10 M-24 10 L-28 2 M24 10 L28 2" /></g>;
    case 'boat': return <g><path d="M0 -28 L0 8 L22 8 Z" {...s} /><path d="M-4 -18 L-4 8 L-20 8 Z" fill="#ffffff" stroke={deep} strokeWidth="2.4" strokeLinejoin="round" /><path d="M-28 14 L28 14 L18 28 L-18 28 Z" fill={deep} stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" /></g>;
    case 'flower': return <g>{[0, 72, 144, 216, 288].map(a => <ellipse key={a} cx="0" cy="-15" rx="10" ry="16" fill={accent} stroke="#ffffff" strokeWidth="2" transform={'rotate(' + a + ')'} />)}<circle r="8" fill="#fde047" stroke="#ffffff" strokeWidth="2.4" /></g>;
    case 'rainbow': return <g fill="none" strokeWidth="7" strokeLinecap="round"><path d="M-28 20 A28 28 0 0 1 28 20" stroke="#f87171" /><path d="M-20 20 A20 20 0 0 1 20 20" stroke="#fbbf24" /><path d="M-12 20 A12 12 0 0 1 12 20" stroke="#38bdf8" /><circle cx="-28" cy="22" r="7" fill="#ffffff" stroke="none" /><circle cx="28" cy="22" r="7" fill="#ffffff" stroke="none" /></g>;
    case 'rocket': return <g><path d="M0 -30 C14 -16 16 4 10 18 L-10 18 C-16 4 -14 -16 0 -30 Z" {...s} /><circle cy="-6" r="7" fill="#e0f2fe" stroke={deep} strokeWidth="2.4" /><path d="M-10 8 L-24 24 L-9 22 M10 8 L24 24 L9 22" fill={deep} stroke="#ffffff" strokeWidth="2.2" strokeLinejoin="round" /><path d="M-6 22 Q0 36 6 22 Q0 28 -6 22 Z" fill="#fb923c" /></g>;
    case 'planet': return <g><circle r="19" fill={accent} stroke="#ffffff" strokeWidth="2.4" /><path d="M-19 -4 Q0 4 19 -4 M-16 9 Q0 16 16 9" fill="none" stroke="#ffffff" strokeWidth="2.4" opacity=".8" /><ellipse rx="32" ry="9" fill="none" stroke="#fde047" strokeWidth="4" transform="rotate(-14)" /></g>;
    case 'star': return <polygon points="0,-30 8,-10 29,-9 13,4 18,26 0,13 -18,26 -13,4 -29,-9 -8,-10" {...s} />;
    case 'moon': return <path d="M16 -26 A28 28 0 1 0 16 26 A22 22 0 1 1 16 -26 Z" {...s} />;
    case 'comet': return <g stroke={accent} strokeWidth="5" strokeLinecap="round"><path d="M8 -8 L-28 -26 M12 0 L-26 -6 M8 8 L-24 12" fill="none" /><circle cx="16" cy="0" r="14" fill={accent} stroke="#ffffff" strokeWidth="2.4" /></g>;
    case 'satellite': return <g><rect x="-10" y="-10" width="20" height="20" rx="4" {...s} /><path d="M-10 0 L-30 0 M10 0 L30 0" stroke="#ffffff" strokeWidth="3" /><rect x="-34" y="-12" width="12" height="24" rx="2" fill={deep} stroke="#ffffff" strokeWidth="2" /><rect x="22" y="-12" width="12" height="24" rx="2" fill={deep} stroke="#ffffff" strokeWidth="2" /><path d="M0 10 L0 24" stroke="#fde047" strokeWidth="3" strokeLinecap="round" /><circle cy="28" r="3.5" fill="#fde047" /></g>;
    case 'phone': return <g><path d="M-22 -14 Q-26 16 4 26 L14 14 L2 6 L-6 12 Q-14 2 -12 -8 L-4 -14 Z" {...s} /><path d="M14 -22 Q26 -12 26 2 M20 -28 Q38 -14 38 6" fill="none" stroke="#fde047" strokeWidth="4" strokeLinecap="round" transform="translate(-8 0)" /></g>;
    case 'sun': return <g stroke={accent} strokeWidth="5" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map(a => <line key={a} x1="0" y1="-24" x2="0" y2="-32" transform={'rotate(' + a + ')'} />)}<circle r="18" fill={accent} stroke="#ffffff" strokeWidth="2.4" /><circle cx="-6" cy="-2" r="2.4" fill="#7c2d12" stroke="none" /><circle cx="6" cy="-2" r="2.4" fill="#7c2d12" stroke="none" /><path d="M-7 6 Q0 12 7 6" fill="none" stroke="#7c2d12" strokeWidth="2.6" /></g>;
    case 'heart': return <path d="M0 26 C-30 6 -28 -22 -12 -24 C-4 -25 0 -18 0 -13 C0 -18 4 -25 12 -24 C28 -22 30 6 0 26 Z" {...s} />;
    case 'cake': return <g><rect x="-26" y="2" width="52" height="24" rx="4" {...s} /><rect x="-19" y="-14" width="38" height="18" rx="4" fill="#ffffff" stroke={deep} strokeWidth="2.4" /><path d="M-10 -14 L-10 -24 M0 -14 L0 -26 M10 -14 L10 -24" stroke={deep} strokeWidth="3" strokeLinecap="round" /><circle cx="-10" cy="-27" r="3.4" fill="#fbbf24" /><circle cx="0" cy="-29" r="3.4" fill="#f87171" /><circle cx="10" cy="-27" r="3.4" fill="#38bdf8" /></g>;
    case 'balloon': return <g><ellipse cy="-8" rx="20" ry="24" {...s} /><path d="M-4 16 L4 16 L0 22 Z" fill={deep} /><path d="M0 22 Q-8 28 0 34" fill="none" stroke="#ffffff" strokeWidth="2.4" /></g>;
    case 'music': return <g fill={accent} stroke="#ffffff" strokeWidth="2.2"><ellipse cx="-12" cy="20" rx="10" ry="7" transform="rotate(-18 -12 20)" /><ellipse cx="18" cy="14" rx="10" ry="7" transform="rotate(-18 18 14)" /><path d="M-3 18 L-3 -24 L27 -30 L27 12 L18 14 L18 -20 L6 -17 L6 20 Z" /></g>;
    case 'trophy': return <g><path d="M-18 -26 L18 -26 L14 2 Q12 14 0 14 Q-12 14 -14 2 Z" {...s} /><path d="M-18 -20 Q-32 -18 -28 -6 Q-24 4 -13 2 M18 -20 Q32 -18 28 -6 Q24 4 13 2" fill="none" stroke={accent} strokeWidth="5" /><path d="M0 14 L0 24 M-14 30 L14 30 L10 24 L-10 24 Z" fill={deep} stroke="#ffffff" strokeWidth="2.2" strokeLinejoin="round" /><polygon points="0,-18 3,-11 10,-11 5,-6 7,1 0,-3 -7,1 -5,-6 -10,-11 -3,-11" fill="#ffffff" /></g>;
    case 'crown': return <g><polygon points="-28,18 -24,-16 -8,2 0,-24 8,2 24,-16 28,18" {...s} /><rect x="-28" y="18" width="56" height="9" rx="3" fill={deep} stroke="#ffffff" strokeWidth="2.2" /><circle cx="-24" cy="-20" r="5" fill="#f87171" stroke="#ffffff" strokeWidth="2" /><circle cy="-28" r="5" fill="#38bdf8" stroke="#ffffff" strokeWidth="2" /><circle cx="24" cy="-20" r="5" fill="#34d399" stroke="#ffffff" strokeWidth="2" /></g>;
    case 'diamond': return <g><polygon points="-26,-12 -10,-26 10,-26 26,-12 0,28" {...s} /><path d="M-26 -12 L26 -12 M-10 -26 L0 -12 L10 -26 M0 -12 L0 28" fill="none" stroke="#ffffff" strokeWidth="2.2" /></g>;
    case 'coin': return <g><circle r="26" {...s} /><circle r="19" fill="none" stroke="#ffffff" strokeWidth="2.4" opacity=".85" /><text y="11" textAnchor="middle" fontSize="30" fontWeight="900" fill="#713f12" fontFamily="system-ui">R</text></g>;
    case 'cart': return <g fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"><path d="M-30 -20 L-22 -20 L-14 14 L24 14 L30 -12 L-18 -12" /><circle cx="-8" cy="26" r="5" fill={accent} stroke="none" /><circle cx="20" cy="26" r="5" fill={accent} stroke="none" /></g>;
    case 'bag': return <g><path d="M-22 -8 L22 -8 L27 28 L-27 28 Z" {...s} /><path d="M-11 -8 Q-11 -26 0 -26 Q11 -26 11 -8" fill="none" stroke="#ffffff" strokeWidth="4" /><text y="16" textAnchor="middle" fontSize="22" fontWeight="900" fill="#ffffff" fontFamily="system-ui">R</text></g>;
    case 'box': return <g><rect x="-26" y="-6" width="52" height="34" rx="4" {...s} /><rect x="-30" y="-18" width="60" height="14" rx="4" fill={deep} stroke="#ffffff" strokeWidth="2.4" /><path d="M0 -18 L0 28" stroke="#ffffff" strokeWidth="6" /><ellipse cx="-11" cy="-24" rx="11" ry="7" fill="none" stroke={accent} strokeWidth="4" transform="rotate(-24 -11 -24)" /><ellipse cx="11" cy="-24" rx="11" ry="7" fill="none" stroke={accent} strokeWidth="4" transform="rotate(24 11 -24)" /></g>;
    case 'key': return <g fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round"><circle cx="-14" cy="0" r="14" /><path d="M-2 8 L26 24 M16 18 L24 10 M22 22 L30 14" /></g>;
    case 'bell': return <g><path d="M0 -28 Q20 -22 20 8 L26 20 L-26 20 L-20 8 Q-20 -22 0 -28 Z" {...s} /><circle cy="27" r="6" fill={deep} stroke="#ffffff" strokeWidth="2.2" /></g>;
    case 'tag': return <g><path d="M-26 -18 L8 -18 L28 2 L2 28 L-26 0 Z" {...s} /><circle cx="-14" cy="-6" r="5" fill="#ffffff" /><text x="4" y="14" textAnchor="middle" fontSize="18" fontWeight="900" fill="#14532d" fontFamily="system-ui">R</text></g>;
    case 'truck': return <g><rect x="-32" y="-14" width="38" height="28" rx="3" {...s} /><path d="M6 -6 L20 -6 L32 6 L32 14 L6 14 Z" fill={deep} stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" /><circle cx="-18" cy="20" r="7" fill="#0f172a" stroke="#ffffff" strokeWidth="2.4" /><circle cx="20" cy="20" r="7" fill="#0f172a" stroke="#ffffff" strokeWidth="2.4" /><path d="M-26 -6 L-8 -6 M-26 2 L-14 2" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" /></g>;
    default: return <circle r="22" {...s} />;
  }
}

export function RiverSpendGift({ id, size = 120, className = '' }) {
  const item = RIVERSPEND_GIFTS.find(gift => gift.id === id);
  if (!item) return null;
  const gid = 'rsgift-' + id.replace(/[^a-z0-9]/gi, '');
  return <svg className={className} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={'Regalo SpaceSignals by RiverSpend: ' + item.label}>
    <defs>
      <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={item.colors[0]} /><stop offset="100%" stopColor={item.colors[1]} /></linearGradient>
      <radialGradient id={gid + '-glow'} cx="50%" cy="38%" r="55%"><stop offset="0%" stopColor="#ffffff" stopOpacity=".5" /><stop offset="100%" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
    </defs>
    <circle cx="60" cy="56" r="52" fill={'url(#' + gid + ')'} opacity=".18" />
    <circle cx="60" cy="56" r="52" fill={'url(#' + gid + '-glow)'} />
    <g>
      <animateTransform attributeName="transform" type="translate" values="0 0;0 -4;0 0" dur="2.4s" repeatCount="indefinite" />
      <g transform="translate(60 42)">{riverGiftEmblem(item.shape, item.colors[0], item.colors[1])}</g>
      <rect x="32" y="84" width="56" height="26" rx="5" fill={'url(#' + gid + ')'} stroke="#ffffff" strokeWidth="2.4" />
      <rect x="27" y="75" width="66" height="12" rx="4" fill={item.colors[1]} stroke="#ffffff" strokeWidth="2.4" />
      <rect x="55" y="75" width="10" height="35" fill="#fde047" opacity=".95" />
      <ellipse cx="49" cy="71" rx="10" ry="6" fill="none" stroke="#fde047" strokeWidth="3.4" transform="rotate(-24 49 71)" />
      <ellipse cx="71" cy="71" rx="10" ry="6" fill="none" stroke="#fde047" strokeWidth="3.4" transform="rotate(24 71 71)" />
    </g>
    {[[16, 26], [104, 22], [98, 62], [20, 64]].map(([x, y], i) => <path key={i} d={'M' + x + ' ' + (y - 7) + ' L' + (x + 2.4) + ' ' + (y - 2.4) + ' L' + (x + 7) + ' ' + y + ' L' + (x + 2.4) + ' ' + (y + 2.4) + ' L' + x + ' ' + (y + 7) + ' L' + (x - 2.4) + ' ' + (y + 2.4) + ' L' + (x - 7) + ' ' + y + ' L' + (x - 2.4) + ' ' + (y - 2.4) + ' Z'} fill="#fde047">
      <animate attributeName="opacity" values="0.25;1;0.25" dur={(1.6 + i * 0.35) + 's'} repeatCount="indefinite" />
    </path>)}
    <circle cx="97" cy="97" r="12" fill="#073b4c" stroke="#fde047" strokeWidth="2" />
    <text x="97" y="102" textAnchor="middle" fontSize="13" fontWeight="900" fill="#fde047" fontFamily="system-ui">R</text>
  </svg>;
}

const GIFT_CATEGORIES = ['Tutti', 'Fiume', 'Spazio', 'Festa', 'Shop', 'Preferiti', 'Recenti'];

function readGiftList(key) {
  try { const value = JSON.parse(window.localStorage.getItem(key) || '[]'); return Array.isArray(value) ? value.filter(id => RIVERSPEND_GIFTS.some(gift => gift.id === id)) : []; } catch { return []; }
}

export function RiverSpendGiftPicker({ onSelect }) {
  const [category, setCategory] = React.useState('Tutti');
  const [selectedId, setSelectedId] = React.useState(RIVERSPEND_GIFTS[0].id);
  const [favorites, setFavorites] = React.useState([]);
  const [recents, setRecents] = React.useState([]);
  React.useEffect(() => {
    setFavorites(readGiftList('spacesignals-gift-favorites'));
    setRecents(readGiftList('spacesignals-gift-recents'));
  }, []);
  const selected = RIVERSPEND_GIFTS.find(gift => gift.id === selectedId) || RIVERSPEND_GIFTS[0];
  const visible = category === 'Tutti' ? RIVERSPEND_GIFTS
    : category === 'Preferiti' ? RIVERSPEND_GIFTS.filter(gift => favorites.includes(gift.id))
    : category === 'Recenti' ? recents.map(id => RIVERSPEND_GIFTS.find(gift => gift.id === id)).filter(Boolean)
    : RIVERSPEND_GIFTS.filter(gift => gift.category === category);
  function toggleFavorite(id) {
    setFavorites(current => {
      const next = current.includes(id) ? current.filter(item => item !== id) : [id, ...current];
      try { window.localStorage.setItem('spacesignals-gift-favorites', JSON.stringify(next)); } catch {}
      return next;
    });
  }
  function sendSelected() {
    const next = [selected.id, ...recents.filter(id => id !== selected.id)].slice(0, 12);
    setRecents(next);
    try { window.localStorage.setItem('spacesignals-gift-recents', JSON.stringify(next)); } catch {}
    onSelect(selected.id);
  }
  return <div>
    <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
      {GIFT_CATEGORIES.map(name => <button key={name} type="button" onClick={() => setCategory(name)} aria-pressed={category === name} className={'shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ' + (category === name ? 'bg-[#073b4c] text-white' : 'bg-cyan-50 text-[#073b4c]')}>{name}</button>)}
    </div>
    <div className="mb-2 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-cyan-50 to-amber-50 p-2">
      <RiverSpendGift id={selected.id} size={92} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-black text-[#073b4c]">{selected.label}</div>
        <div className="text-[11px] font-semibold text-slate-500">{selected.category} · Gratis · Esclusivo SpaceSignals by RiverSpend</div>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={sendSelected} className="rounded-full bg-[#087e8b] px-4 py-2 text-xs font-black text-white active:scale-95">🎁 Invia regalo</button>
          <button type="button" onClick={() => toggleFavorite(selected.id)} aria-pressed={favorites.includes(selected.id)} className="rounded-full border border-amber-300 bg-white px-3 py-2 text-xs font-black text-amber-700 active:scale-95">{favorites.includes(selected.id) ? '★ Preferito' : '☆ Preferito'}</button>
        </div>
      </div>
    </div>
    {visible.length === 0 ? <p className="py-6 text-center text-xs font-semibold text-slate-500">Nessun regalo qui per ora: tocca ☆ Preferito o invia il primo regalo.</p>
      : <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
        {visible.map(item => <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} aria-label={'Anteprima regalo ' + item.label} aria-pressed={selectedId === item.id} title={item.label} className={'flex min-w-0 flex-col items-center gap-1 rounded-xl border p-1.5 transition active:scale-95 ' + (selectedId === item.id ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200' : 'border-cyan-100 bg-slate-50 hover:border-cyan-400 hover:bg-cyan-50')}>
          <RiverSpendGift id={item.id} size={56} />
          <span className="w-full truncate text-center text-[10px] font-semibold text-slate-700">{item.label}</span>
        </button>)}
      </div>}
    <p className="mt-2 text-center text-[10px] font-semibold text-slate-400">Regali del Fiume · {RIVERSPEND_GIFTS.length} gift originali, gratis per tutti. Gift premium in arrivo, nessun pagamento ora.</p>
  </div>;
}
