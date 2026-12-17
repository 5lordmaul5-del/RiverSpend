import { useEffect, useState } from 'react';

const KEY = 'riverspend-sticker-hub-v1';
const MAX_BYTES = 2 * 1024 * 1024;

export default function RiverSpendStickerImport() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [notice, setNotice] = useState('');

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

  return <>
    <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open}
      className="fixed bottom-24 right-3 z-[90] rounded-full bg-cyan-400 px-4 py-3 text-sm font-extrabold text-[#062b40] ring-2 ring-cyan-100/70 shadow-xl">
      😊 Sticker Hub
    </button>
    {open && <section className="fixed bottom-40 right-3 z-[90] max-h-[70vh] w-[min(92vw,380px)] overflow-y-auto rounded-2xl border border-cyan-300 bg-[#062b40] p-4 text-cyan-50 shadow-2xl" aria-label="RiverSpend Sticker Hub">
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black">RiverSpend Sticker Hub</h2><button type="button" onClick={() => setOpen(false)} aria-label="Chiudi" className="rounded-lg px-3 py-1 text-xl">×</button></div>
      <p className="mt-1 text-xs text-cyan-100/75">La raccolta locale è condivisa tra le app RiverSpend su questo dispositivo.</p>
      <label className="mt-3 block rounded-xl border border-dashed border-cyan-300 p-3 text-center text-sm font-bold text-cyan-100">＋ Aggiungi immagini sticker
        <input type="file" accept="image/*" multiple onChange={addFiles} className="mt-2 block w-full text-xs font-normal text-cyan-100/70" />
      </label>

      {notice && <p role="status" className="mt-2 text-xs text-cyan-200">{notice}</p>}
      <div className="mt-4 grid grid-cols-4 gap-2">{items.map(item => <div key={item.id} className="relative rounded-lg border border-cyan-300/30 bg-[#0b3b56] p-1"><img src={item.src} alt={item.name} className="aspect-square w-full object-contain" /><button type="button" onClick={() => persist(items.filter(x => x.id !== item.id))} aria-label={'Elimina ' + item.name} className="mt-1 w-full text-[10px] text-rose-300">Elimina</button></div>)}</div>
      {!items.length && <p className="mt-3 text-center text-xs text-cyan-100/60">La raccolta è vuota. Aggiungi la prima immagine.</p>}
      <p className="mt-3 text-[11px] leading-4 text-cyan-100/55">Limite: 2 MB per immagine, massimo 60 elementi. GIF, video, animazioni Telegram e sincronizzazione account non sono ancora attivi.</p>
    </section>}
  </>;
}
