import { useEffect, useState } from 'react';

const KEY = 'riverspend-sticker-hub-v1';
const MAX_BYTES = 2 * 1024 * 1024;

export default function RiverSpendStickerImport() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [notice, setNotice] = useState('');
  const [telegramUrl, setTelegramUrl] = useState('');

  useEffect(() => {
    try { setItems(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { setItems([]); }
  }, []);

  function persist(next) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      setItems(next);
      setNotice('Salvato nella raccolta su questo dispositivo.');
    } catch {
      setNotice('Spazio locale esaurito: elimina qualche sticker e riprova.');
    }
  }

  function addFiles(event) {
    const files = Array.from(event.target.files || []);
    files.forEach(file => {
      if (!file.type.startsWith('image/')) { setNotice('Per ora sono supportate immagini statiche.'); return; }
      if (file.size > MAX_BYTES) { setNotice(file.name + ': supera il limite di 2 MB.'); return; }
      const reader = new FileReader();
      reader.onload = () => {
        const entry = { id: Date.now() + '-' + Math.random().toString(36).slice(2), name: file.name, src: reader.result, createdAt: Date.now() };
        setItems(current => {
          const next = [entry, ...current].slice(0, 60);
          try { localStorage.setItem(KEY, JSON.stringify(next)); setNotice('Sticker aggiunto alla raccolta.'); }
          catch { setNotice('Spazio locale esaurito: elimina qualche sticker.'); return current; }
          return next;
        });
      };
      reader.readAsDataURL(file);
    });
    event.target.value = '';
  }

  async function saveTelegramLink() {
    const value = telegramUrl.trim();
    let parsed;
    try { parsed = new URL(value); } catch { parsed = null; }
    const parts = parsed?.pathname.split('/').filter(Boolean) || [];
    if (!parsed || !['https:', 'http:'].includes(parsed.protocol) ||
        !['t.me', 'www.t.me'].includes(parsed.hostname.toLowerCase()) ||
        parts.length !== 2 || !['addstickers', 'addemoji'].includes(parts[0]) ||
        !/^[A-Za-z0-9_]+$/.test(parts[1])) {
      setNotice('Inserisci un link Telegram valido: t.me/addstickers/... oppure t.me/addemoji/...');
      return;
    }
    setNotice('Collegamento a Telegram in corso…');
    try {
      const response = await fetch('/api/stickers/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: value })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Importazione non riuscita.');
      if (!result.stickers?.length) {
        setNotice('Pacchetto trovato, ma non contiene sticker statici compatibili. Gli sticker animati e video non sono ancora supportati.');
        return;
      }
      const imported = result.stickers.map(sticker => ({
        id: 'tg-' + sticker.id,
        name: (sticker.emoji || 'Telegram') + ' · ' + result.title,
        src: sticker.src,
        createdAt: Date.now(),
        source: 'telegram'
      }));
      const merged = [...imported, ...items.filter(item => !imported.some(next => next.id === item.id))].slice(0, 60);
      try {
        localStorage.setItem(KEY, JSON.stringify(merged));
        setItems(merged);
        setNotice('Pacchetto «' + result.title + '»: aggiunti ' + Math.min(imported.length, 60) + ' sticker statici. ' + (result.skipped ? result.skipped + ' elementi animati/video o non compatibili esclusi.' : ''));
      } catch {
        setNotice('Pacchetto letto, ma la raccolta locale è piena. Elimina alcuni sticker e riprova.');
      }
    } catch (error) {
      setNotice(error.message || 'Errore durante l’importazione.');
    }
  }

  return <>
    <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open}
      className="fixed bottom-24 right-3 z-[90] rounded-full bg-cyan-400 px-4 py-3 text-sm font-extrabold text-[#062b40] ring-2 ring-cyan-100/70 shadow-xl">
      😊 Sticker Hub
    </button>
    {open && <section className="fixed bottom-40 right-3 z-[90] max-h-[70vh] w-[min(92vw,380px)] overflow-y-auto rounded-2xl border border-cyan-300 bg-[#062b40] p-4 text-cyan-50 shadow-2xl" aria-label="RiverSpend Sticker Hub">
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black">RiverSpend Sticker Hub</h2><button type="button" onClick={() => setOpen(false)} aria-label="Chiudi" className="rounded-lg px-3 py-1 text-xl">×</button></div>
      <p className="mt-1 text-xs text-cyan-100/75">La raccolta locale è condivisa tra le tre app sullo stesso browser e dispositivo.</p>
      <label className="mt-3 block rounded-xl border border-dashed border-cyan-300 p-3 text-center text-sm font-bold text-cyan-100">＋ Aggiungi immagini sticker
        <input type="file" accept="image/*" multiple onChange={addFiles} className="mt-2 block w-full text-xs font-normal text-cyan-100/70" />
      </label>
      <div className="mt-3"><label className="block text-xs font-bold" htmlFor="rs-telegram-sticker-link">Link pacchetto Telegram</label><input id="rs-telegram-sticker-link" value={telegramUrl} onChange={e => setTelegramUrl(e.target.value)} placeholder="https://t.me/addstickers/..." className="mt-1 w-full rounded-lg border border-cyan-300/50 bg-[#0b3b56] p-2 text-sm text-white placeholder:text-cyan-100/50" /><button type="button" onClick={saveTelegramLink} className="mt-2 w-full rounded-lg bg-cyan-400 px-3 py-2 text-sm font-bold text-[#062b40]">Registra link</button></div>
      {notice && <p role="status" className="mt-2 text-xs text-cyan-200">{notice}</p>}
      <div className="mt-4 grid grid-cols-4 gap-2">{items.map(item => <div key={item.id} className="relative rounded-lg border border-cyan-300/30 bg-[#0b3b56] p-1"><img src={item.src} alt={item.name} className="aspect-square w-full object-contain" /><button type="button" onClick={() => persist(items.filter(x => x.id !== item.id))} aria-label={'Elimina ' + item.name} className="mt-1 w-full text-[10px] text-rose-300">Elimina</button></div>)}</div>
      {!items.length && <p className="mt-3 text-center text-xs text-cyan-100/60">La raccolta è vuota. Aggiungi la prima immagine.</p>}
      <p className="mt-3 text-[11px] leading-4 text-cyan-100/55">Limite: 2 MB per immagine, massimo 60 elementi. GIF, video, animazioni Telegram e sincronizzazione account non sono ancora attivi.</p>
    </section>}
  </>;
}
