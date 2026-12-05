import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime'
]);

function formatDate(value) {
  try { return new Date(value).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }); }
  catch { return ''; }
}

export default function ScrollChat() {
  const [tab, setTab] = useState('per-te');
  const [preview, setPreview] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState('');
  const fileRef = useRef(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('rs_scrollchat_posts')
      .select('id,user_id,media_path,media_type,caption,created_at')
      .order('created_at', { ascending: false })
      .limit(40);
    if (error) {
      setMessage(error.code === '42P01' || error.code === 'PGRST205'
        ? 'Il servizio ScrollChat deve ancora essere attivato sul database.'
        : 'Non riesco a caricare il feed. Riprova tra poco.');
    } else {
      const rows = (data || []).map((post) => ({
        ...post,
        mediaUrl: supabase.storage.from('scrollchat-media').getPublicUrl(post.media_path).data.publicUrl
      }));
      setPosts(rows);
    }
    setLoading(false);
  }, []);

  const loadStories = useCallback(async () => {
    const { data, error } = await supabase.from('rs_scrollchat_stories')
      .select('id,user_id,media_path,media_type,caption,created_at,expires_at')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }).limit(40);
    if (error) {
      setMessage(error.code === '42P01' || error.code === 'PGRST205'
        ? 'Le Storie saranno attivate quando il database sarà aggiornato.'
        : 'Non riesco a caricare le Storie.');
      return;
    }
    setStories((data || []).map((story) => ({
      ...story,
      mediaUrl: supabase.storage.from('scrollchat-media').getPublicUrl(story.media_path).data.publicUrl
    })));
  }, []);

  useEffect(() => { loadFeed(); }, [loadFeed]);
  useEffect(() => { if (tab === 'storie') loadStories(); }, [tab, loadStories]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function chooseMedia(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      setMessage('Formato non supportato. Usa JPG, PNG, WebP, GIF, MP4, WebM o MOV.');
      event.target.value = '';
      return;
    }
    const max = file.type.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > max) {
      setMessage(file.type.startsWith('video/') ? 'Il video supera il limite di 100 MB.' : 'La foto supera il limite di 15 MB.');
      event.target.value = '';
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setSelectedFile(file);
    setMessage('');
  }

  async function publishStory() {
    if (!selectedFile || publishing) return;
    setPublishing(true);
    setMessage('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const user = sessionData?.session?.user;
      if (sessionError || !user) {
        setMessage('Accedi prima a SpaceSignals: ScrollChat usa lo stesso account.');
        return;
      }
      const extension = selectedFile.name.split('.').pop()?.toLowerCase() || 'bin';
      const path = user.id + '/stories/' + crypto.randomUUID() + '.' + extension;
      const { error: uploadError } = await supabase.storage.from('scrollchat-media')
        .upload(path, selectedFile, { contentType: selectedFile.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: insertError } = await supabase.from('rs_scrollchat_stories').insert({
        user_id: user.id,
        media_path: path,
        media_type: selectedFile.type.startsWith('video/') ? 'video' : 'image',
        caption: caption.trim()
      });
      if (insertError) {
        await supabase.storage.from('scrollchat-media').remove([path]);
        throw insertError;
      }
      setPreview('');
      setSelectedFile(null);
      setCaption('');
      if (fileRef.current) fileRef.current.value = '';
      setMessage('Storia pubblicata: sarà visibile per 24 ore.');
      await loadStories();
    } catch (error) {
      setMessage(error?.message || 'Pubblicazione della Storia non riuscita.');
    } finally {
      setPublishing(false);
    }
  }

  async function publishPost() {
    if (!selectedFile || publishing) return;
    setPublishing(true);
    setMessage('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const user = sessionData?.session?.user;
      if (sessionError || !user) {
        setMessage('Accedi prima a SpaceSignals: ScrollChat usa lo stesso account.');
        return;
      }
      const extension = selectedFile.name.split('.').pop()?.toLowerCase() || 'bin';
      const path = user.id + '/' + crypto.randomUUID() + '.' + extension;
      const { error: uploadError } = await supabase.storage
        .from('scrollchat-media')
        .upload(path, selectedFile, { contentType: selectedFile.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: insertError } = await supabase.from('rs_scrollchat_posts').insert({
        user_id: user.id,
        media_path: path,
        media_type: selectedFile.type.startsWith('video/') ? 'video' : 'image',
        caption: caption.trim()
      });
      if (insertError) {
        await supabase.storage.from('scrollchat-media').remove([path]);
        throw insertError;
      }
      setPreview('');
      setSelectedFile(null);
      setCaption('');
      if (fileRef.current) fileRef.current.value = '';
      setMessage('Contenuto pubblicato nel feed ScrollChat.');
      await loadFeed();
    } catch (error) {
      setMessage(error?.message || 'Pubblicazione non riuscita. Verifica la connessione e riprova.');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <>
      <Head>
        <title>ScrollChat by RiverSpend</title>
        <meta name="description" content="Video brevi, storie e community RiverSpend." />
        <meta name="theme-color" content="#090d24" />
      </Head>
      <main className="min-h-screen bg-[#090d24] text-white">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#090d24]/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <Link href="/riverspace-signals" className="text-sm font-semibold text-cyan-200">← SpaceSignals</Link>
            <div className="text-center">
              <div className="text-lg font-black tracking-tight">ScrollChat</div>
              <div className="text-[10px] font-bold uppercase tracking-[.22em] text-violet-300">by RiverSpend</div>
            </div>
            <Link href="/app" className="text-sm font-semibold text-amber-200">App RiverSpend</Link>
          </div>
        </header>
        <section className="mx-auto max-w-3xl px-4 pb-24 pt-5">
          <div className="overflow-hidden rounded-3xl border border-violet-300/20 bg-gradient-to-br from-violet-950 via-[#172554] to-cyan-950 p-5 shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-[.24em] text-cyan-200">Il tuo spazio social</div>
            <h1 className="mt-2 text-3xl font-black sm:text-4xl">Scorri. Condividi. Connettiti.</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-200">Video verticali e foto nel feed della community RiverSpend, con lo stesso account SpaceSignals.</p>
            <button onClick={() => fileRef.current?.click()} className="mt-5 rounded-full bg-white px-5 py-3 text-sm font-extrabold text-violet-950">＋ Crea un contenuto</button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" className="hidden" onChange={chooseMedia} />
          </div>
          <nav aria-label="Sezioni ScrollChat" className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/5 p-1">
            {[['per-te','✨ Per te'],['seguiti','👥 Seguiti'],['storie','⭕ Storie']].map(([key,label]) =>
              <button key={key} onClick={() => setTab(key)} className={`rounded-xl px-2 py-3 text-sm font-bold ${tab===key?'bg-violet-600 text-white':'text-slate-300'}`}>{label}</button>
            )}
          </nav>
          {preview && <section className="mt-5 rounded-2xl border border-violet-300/30 bg-white/5 p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><strong className="text-sm">Anteprima contenuto</strong><button onClick={() => { URL.revokeObjectURL(preview); setPreview(''); setSelectedFile(null); setCaption(''); if(fileRef.current) fileRef.current.value=''; }} className="text-sm text-rose-200">Rimuovi</button></div>
            {selectedFile?.type.startsWith('video/') ? <video src={preview} controls playsInline className="max-h-[55vh] w-full rounded-xl bg-black" /> : <img src={preview} alt="Anteprima del contenuto" className="max-h-[55vh] w-full rounded-xl object-contain" />}
            <label className="mt-3 block text-sm font-semibold" htmlFor="scrollchat-caption">Didascalia</label>
            <textarea id="scrollchat-caption" value={caption} onChange={(event) => setCaption(event.target.value.slice(0,500))} maxLength={500} rows={3} placeholder="Scrivi qualcosa..." className="mt-2 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white placeholder:text-slate-400" />
            <p className="mt-1 text-right text-xs text-slate-400">{caption.length}/500 · Foto max 15 MB · Video max 100 MB</p>
            <button disabled={publishing} onClick={tab === 'storie' ? publishStory : publishPost} className="mt-3 w-full rounded-full bg-violet-500 px-5 py-3 text-sm font-extrabold disabled:opacity-50">{publishing ? 'Pubblicazione…' : tab === 'storie' ? 'Pubblica la Storia' : 'Pubblica nel feed'}</button>
          </section>}
          {message && <p role="status" className="mt-4 rounded-xl border border-white/10 bg-white/10 p-3 text-sm text-cyan-100">{message}</p>}
          {tab === 'seguiti' ? <section className="mt-5 rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center"><div className="text-4xl">👥</div><h2 className="mt-3 text-xl font-extrabold">I tuoi Seguiti</h2><p className="mt-2 text-sm leading-6 text-slate-300">La rete dei profili che segui sarà attivata nel prossimo passaggio. Per ora puoi esplorare il feed Per te e le Storie.</p></section> : tab === 'storie' ? <section className="mt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Storie della community</h2>
              <span className="text-xs text-cyan-200">Scadono dopo 24 ore</span>
            </div>
            {stories.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {stories.map((story) => <article key={story.id} className="overflow-hidden rounded-2xl border border-violet-300/20 bg-white/5">
                {story.media_type === 'video'
                  ? <video src={story.mediaUrl} controls playsInline className="aspect-[3/4] w-full bg-black object-cover" />
                  : <img src={story.mediaUrl} alt={story.caption || 'Storia ScrollChat'} loading="lazy" className="aspect-[3/4] w-full bg-black object-cover" />}
                <div className="p-3">
                  <p className="text-sm">{story.caption || 'Storia ScrollChat'}</p>
                  <p className="mt-1 text-[11px] text-slate-400">Scade {formatDate(story.expires_at)}</p>
                </div>
              </article>)}
            </div> : <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center">
              <div className="text-4xl">⭕</div>
              <h3 className="mt-3 text-lg font-extrabold">Nessuna Storia ancora</h3>
              <p className="mt-2 text-sm text-slate-300">Scegli una foto o un video e pubblica la tua prima Storia.</p>
            </div>}
          </section> : <section className="mt-5 space-y-4">
            {loading ? <p className="py-8 text-center text-sm text-slate-400">Caricamento feed…</p> :
              posts.length ? posts.map((post) => <article key={post.id} className="overflow-hidden rounded-3xl border border-white/10 bg-white/[.04]">
                <div className="flex items-center justify-between px-4 py-3 text-xs text-slate-400"><span>Community ScrollChat</span><time>{formatDate(post.created_at)}</time></div>
                {post.media_type === 'video' ? <video src={post.mediaUrl} controls playsInline className="max-h-[70vh] w-full bg-black" /> : <img src={post.mediaUrl} alt={post.caption || 'Contenuto ScrollChat'} loading="lazy" className="max-h-[70vh] w-full bg-black object-contain" />}
                {post.caption && <p className="whitespace-pre-wrap px-4 py-3 text-sm">{post.caption}</p>}
              </article>) : <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center"><div className="text-4xl">🎬</div><h2 className="mt-3 text-xl font-extrabold">Il feed ti aspetta</h2><p className="mt-2 text-sm leading-6 text-slate-300">Pubblica il primo video o la prima foto per iniziare la community.</p></div>}
          </section>}
          <footer className="mt-6 text-center text-xs text-slate-500">ScrollChat by RiverSpend · Collegato a SpaceSignals</footer>
        </section>
      </main>
    </>
  );
}
