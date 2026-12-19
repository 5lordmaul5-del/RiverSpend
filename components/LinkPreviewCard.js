import { useEffect, useState } from 'react';

export default function LinkPreviewCard({ url, caption = '', compact = false }) {
  const [preview, setPreview] = useState(null);
  const [failedImage, setFailedImage] = useState(false);
  useEffect(() => {
    let active = true;
    if (!url) return () => { active = false; };
    fetch('/api/link-preview?url=' + encodeURIComponent(url), { cache: 'force-cache' })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (active && data) setPreview(data); })
      .catch(() => {});
    return () => { active = false; };
  }, [url]);
  if (!url) return null;
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
  const title = preview?.title || host;
  const description = preview?.description || caption || 'Apri la pagina originale per leggere il contenuto completo.';
  return <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={`my-3 block overflow-hidden rounded-2xl border border-cyan-200/20 bg-[#082b40] text-white shadow-sm ${compact ? 'mx-3' : ''}`}>
    {preview?.image && !failedImage ? <img src={preview.image} alt={title} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedImage(true)} className="max-h-72 w-full bg-black/20 object-cover" /> :
      <div className="grid h-28 place-items-center bg-gradient-to-br from-[#0c526d] via-[#126b7d] to-[#15364d] text-4xl" aria-hidden="true">🌊</div>}
    <div className="p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">{preview?.siteName || host}</p>
      <h3 className="mt-1 line-clamp-2 text-sm font-extrabold">{title}</h3>
      <p className="mt-1 line-clamp-3 text-xs leading-5 text-slate-300">{description}</p>
      <span className="mt-2 inline-flex text-xs font-bold text-amber-200">Leggi la notizia ↗</span>
    </div>
  </a>;
}
