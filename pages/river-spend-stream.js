import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

// RiverSpend Streaming — struttura video originale RiverSpend.
// Usa le tabelle e lo storage già esistenti di ScrollChat (post video,
// profili/canali, mi piace, commenti, iscrizioni, sale live): nessun
// contenuto inventato, nessun doppione di database.
const CATEGORIES = ['Tutti', 'Musica', 'Film e corti', 'Sport', 'Cucina', 'Viaggi', 'Giochi', 'Scuola', 'Notizie', 'Commedia', 'River Clips'];
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // limite onesto piano storage attuale
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function parseCaption(caption) {
  const text = String(caption || '').trim();
  const match = text.match(/^\[RSSTREAM:([^\]]+)\]\s*([^\n]*)\n?([\s\S]*)$/);
  if (match) return { category: match[1], title: match[2].trim() || 'Video RiverSpend', description: match[3].trim() };
  const [first, ...rest] = text.split('\n');
  return { category: 'Tutti', title: first.trim() || 'Video RiverSpend', description: rest.join('\n').trim() };
}
function videoUrl(post) {
  if (post.media_path && !post.media_path.startsWith(`users/${post.user_id}/videos/`)) {
    return supabase.storage.from('scrollchat-media').getPublicUrl(post.media_path).data.publicUrl;
  }
  return post.media_url || null;
}
function isVideo(post) {
  return post.media_type === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(post.media_url || '');
}
function channelName(profile, post) {
  return profile?.display_name || (profile?.handle ? `@${profile.handle}` : 'Canale RiverSpend');
}

export default function RiverSpendStreaming() {
  const [videos, setVideos] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [user, setUser] = useState(null);
  const [myProfile, setMyProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [tab, setTab] = useState('per-te');
  const [category, setCategory] = useState('Tutti');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [channelId, setChannelId] = useState('');
  const [liked, setLiked] = useState([]);
  const [likeCounts, setLikeCounts] = useState({});
  const [comments, setComments] = useState({});
  const [commentText, setCommentText] = useState('');
  const [following, setFollowing] = useState([]);
  const [playlist, setPlaylist] = useState([]);
  const [history, setHistory] = useState([]);
  const [liveRooms, setLiveRooms] = useState([]);
  const [sponsorConsent, setSponsorConsent] = useState(false);
  const [upload, setUpload] = useState({ title: '', description: '', category: 'Musica', rights: false });
  const [uploadFile, setUploadFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [channelForm, setChannelForm] = useState({ display_name: '', handle: '', bio: '' });
  const avatarRef = useRef(null);
  const bannerRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: sessionData }, { data: posts, error }] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from('rs_scrollchat_posts')
          .select('id,user_id,media_path,media_paths,media_url,media_type,caption,created_at')
          .order('created_at', { ascending: false }).limit(80),
      ]);
      const current = sessionData?.session?.user || null;
      setUser(current);
      if (error) { setMessage('Video non disponibili ora. Riprova tra poco.'); return; }
      const rows = (posts || []).filter(isVideo).map((post) => ({ ...post, url: videoUrl(post), ...parseCaption(post.caption) })).filter((post) => post.url);
      setVideos(rows);
      const ids = [...new Set(rows.map((post) => post.user_id))];
      const postIds = rows.map((post) => post.id);
      const [profileRes, likeRes, commentRes, liveRes] = await Promise.all([
        ids.length ? supabase.from('rs_scrollchat_profiles').select('user_id,handle,display_name,bio,avatar_url,background_url').in('user_id', ids) : { data: [] },
        postIds.length ? supabase.from('rs_scrollchat_likes').select('post_id,user_id').in('post_id', postIds) : { data: [] },
        postIds.length ? supabase.from('rs_scrollchat_comments').select('id,post_id,user_id,body,created_at').in('post_id', postIds).order('created_at') : { data: [] },
        supabase.from('rs_scrollchat_live_rooms').select('id,host_id,title,description,status,created_at').order('created_at', { ascending: false }).limit(20),
      ]);
      const profileMap = Object.fromEntries((profileRes.data || []).map((item) => [item.user_id, item]));
      setProfiles(profileMap);
      const counts = {};
      (likeRes.data || []).forEach((row) => { counts[row.post_id] = (counts[row.post_id] || 0) + 1; });
      setLikeCounts(counts);
      const commentMap = {};
      (commentRes.data || []).forEach((row) => { (commentMap[row.post_id] ||= []).push(row); });
      setComments(commentMap);
      setLiveRooms(liveRes.data || []);
      if (current) {
        setLiked((likeRes.data || []).filter((row) => row.user_id === current.id).map((row) => row.post_id));
        const [{ data: follows }, { data: own }] = await Promise.all([
          supabase.from('rs_scrollchat_follows').select('following_id').eq('follower_id', current.id),
          supabase.from('rs_scrollchat_profiles').select('user_id,handle,display_name,bio,avatar_url,background_url').eq('user_id', current.id).maybeSingle(),
        ]);
        setFollowing((follows || []).map((row) => row.following_id));
        setMyProfile(own || null);
        if (own) setChannelForm({ display_name: own.display_name || '', handle: own.handle || '', bio: own.bio || '' });
      }
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    try {
      setPlaylist(JSON.parse(localStorage.getItem('rs-stream-playlist') || '[]'));
      setHistory(JSON.parse(localStorage.getItem('rs-stream-history') || '[]'));
      setSponsorConsent(localStorage.getItem('rs-stream-sponsor-consent') === 'yes');
      const params = new URLSearchParams(window.location.search);
      if (params.get('canale')) { setChannelId(params.get('canale')); setTab('canale'); }
      if (params.get('video')) setSelected(params.get('video'));
    } catch {}
  }, []);

  const saveLocal = (key, value, setter) => { setter(value); try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const realUser = user && user.email && !user.is_anonymous;
  const selectedVideo = videos.find((video) => video.id === selected) || null;

  const visible = useMemo(() => {
    let rows = videos;
    if (tab === 'clips') rows = rows.filter((video) => video.category === 'River Clips');
    if (tab === 'iscrizioni') rows = rows.filter((video) => following.includes(video.user_id));
    if (tab === 'playlist') rows = rows.filter((video) => playlist.includes(video.id));
    if (tab === 'cronologia') rows = history.map((id) => rows.find((video) => video.id === id)).filter(Boolean);
    if (tab === 'canale' && channelId) rows = rows.filter((video) => video.user_id === channelId);
    if (category !== 'Tutti') rows = rows.filter((video) => video.category === category);
    const query = search.trim().toLowerCase();
    if (query) rows = rows.filter((video) => `${video.title} ${video.description} ${channelName(profiles[video.user_id], video)}`.toLowerCase().includes(query));
    return rows;
  }, [videos, tab, category, search, following, playlist, history, channelId, profiles]);

  function openVideo(video) {
    setSelected(video.id);
    saveLocal('rs-stream-history', [video.id, ...history.filter((id) => id !== video.id)].slice(0, 50), setHistory);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function toggleLike(video) {
    if (!realUser) { setMessage('Entra con il tuo account RiverSpend per mettere Mi piace.'); return; }
    const active = liked.includes(video.id);
    const result = active
      ? await supabase.from('rs_scrollchat_likes').delete().eq('post_id', video.id).eq('user_id', user.id)
      : await supabase.from('rs_scrollchat_likes').insert({ post_id: video.id, user_id: user.id });
    if (result.error) { setMessage('Mi piace non salvato. Riprova.'); return; }
    setLiked(active ? liked.filter((id) => id !== video.id) : [...liked, video.id]);
    setLikeCounts({ ...likeCounts, [video.id]: Math.max(0, (likeCounts[video.id] || 0) + (active ? -1 : 1)) });
  }
  async function toggleFollow(channelUserId) {
    if (!realUser) { setMessage('Entra con il tuo account RiverSpend per iscriverti al canale.'); return; }
    if (channelUserId === user.id) return;
    const active = following.includes(channelUserId);
    const result = active
      ? await supabase.from('rs_scrollchat_follows').delete().eq('follower_id', user.id).eq('following_id', channelUserId)
      : await supabase.from('rs_scrollchat_follows').insert({ follower_id: user.id, following_id: channelUserId });
    if (result.error) { setMessage('Iscrizione non salvata. Riprova.'); return; }
    setFollowing(active ? following.filter((id) => id !== channelUserId) : [...following, channelUserId]);
  }
  async function sendComment() {
    if (!realUser || !selectedVideo || !commentText.trim()) return;
    const { data, error } = await supabase.from('rs_scrollchat_comments')
      .insert({ post_id: selectedVideo.id, user_id: user.id, body: commentText.trim().slice(0, 500) })
      .select('id,post_id,user_id,body,created_at').single();
    if (error) { setMessage('Commento non inviato. Riprova.'); return; }
    setComments({ ...comments, [selectedVideo.id]: [...(comments[selectedVideo.id] || []), data] });
    setCommentText('');
  }
  async function share(title, url) {
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setMessage('Link copiato: ora puoi condividerlo dove vuoi.'); }
    } catch {}
  }
  const channelUrl = (id) => `${window.location.origin}/river-spend-stream?canale=${id}`;
  const videoShareUrl = (id) => `${window.location.origin}/river-spend-stream?video=${id}`;

  async function uploadImage(file, kind) {
    if (!file || !realUser) return null;
    if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_BYTES) { setMessage('Immagine massimo 8 MB.'); return null; }
    const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${user.id}/streaming-${kind}-${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from('scrollchat-media').upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setMessage('Immagine non caricata. Riprova.'); return null; }
    return supabase.storage.from('scrollchat-media').getPublicUrl(path).data.publicUrl;
  }
  async function saveChannel() {
    if (!realUser) { setMessage('Entra con il tuo account vero RiverSpend per creare il canale.'); return; }
    const handle = channelForm.handle.trim().toLowerCase().replace(/[^a-z0-9._]/g, '');
    if (channelForm.display_name.trim().length < 2 || handle.length < 3) { setMessage('Nome canale e nome utente (almeno 3 caratteri) sono obbligatori.'); return; }
    setBusy(true);
    const payload = { user_id: user.id, display_name: channelForm.display_name.trim().slice(0, 60), handle, bio: channelForm.bio.trim().slice(0, 300), avatar_url: myProfile?.avatar_url || null, background_url: myProfile?.background_url || null, updated_at: new Date().toISOString() };
    const { data, error } = await supabase.from('rs_scrollchat_profiles').upsert(payload, { onConflict: 'user_id' }).select('user_id,handle,display_name,bio,avatar_url,background_url').single();
    setBusy(false);
    if (error) { setMessage('Canale non salvato: nome utente forse già usato.'); return; }
    setMyProfile(data); setProfiles({ ...profiles, [user.id]: data }); setChannelId(user.id);
    setMessage('Canale salvato. Ora carica il tuo primo video.');
  }
  async function changeChannelImage(file, kind) {
    const url = await uploadImage(file, kind);
    if (!url) return;
    const field = kind === 'avatar' ? 'avatar_url' : 'background_url';
    const base = myProfile || { user_id: user.id, display_name: channelForm.display_name || 'Canale RiverSpend', handle: channelForm.handle || `canale${user.id.slice(0, 6)}`, bio: channelForm.bio || '' };
    const { data, error } = await supabase.from('rs_scrollchat_profiles').upsert({ ...base, [field]: url, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }).select('user_id,handle,display_name,bio,avatar_url,background_url').single();
    if (error) { setMessage('Immagine canale non salvata.'); return; }
    setMyProfile(data); setProfiles({ ...profiles, [user.id]: data }); setMessage(kind === 'avatar' ? 'Foto canale aggiornata.' : 'Banner canale aggiornato.');
  }
  async function publishVideo() {
    if (!realUser) { setMessage('Entra con il tuo account vero RiverSpend per caricare video.'); return; }
    if (!myProfile) { setMessage('Prima crea il tuo canale: nome, nome utente e descrizione.'); setTab('canale'); return; }
    if (!uploadFile || !upload.title.trim() || !upload.rights) { setMessage('Scegli video, titolo e conferma i diritti d’autore.'); return; }
    if (!uploadFile.type.startsWith('video/')) { setMessage('Scegli un file video.'); return; }
    if (uploadFile.size > MAX_VIDEO_BYTES) { setMessage('Limite attuale onesto: video massimo 50 MB. File più grandi quando colleghiamo storage dedicato.'); return; }
    setBusy(true);
    const extension = uploadFile.name.split('.').pop()?.toLowerCase() || 'mp4';
    const path = `${user.id}/streaming/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from('scrollchat-media').upload(path, uploadFile, { contentType: uploadFile.type, upsert: false });
    if (uploadError) { setBusy(false); setMessage('Caricamento non riuscito. Riprova con connessione stabile.'); return; }
    const caption = `[RSSTREAM:${upload.category}] ${upload.title.trim().slice(0, 120)}\n${upload.description.trim().slice(0, 1000)}`;
    const { error } = await supabase.from('rs_scrollchat_posts').insert({ user_id: user.id, media_path: path, media_paths: [path], media_url: null, media_type: 'video', caption });
    if (error) { await supabase.storage.from('scrollchat-media').remove([path]); setBusy(false); setMessage('Video caricato ma pubblicazione non riuscita. Riprova.'); return; }
    setBusy(false); setUploadFile(null); setUpload({ title: '', description: '', category: 'Musica', rights: false }); setTab('canale'); setChannelId(user.id);
    setMessage('Video pubblicato sul tuo canale RiverSpend Streaming.');
    await load();
  }
  async function deleteVideo(video) {
    if (!realUser || video.user_id !== user.id) return;
    if (!window.confirm('Eliminare questo video dal canale?')) return;
    const { error } = await supabase.from('rs_scrollchat_posts').delete().eq('id', video.id).eq('user_id', user.id);
    if (error) { setMessage('Eliminazione non riuscita.'); return; }
    if (video.media_path) await supabase.storage.from('scrollchat-media').remove([video.media_path]);
    setVideos(videos.filter((item) => item.id !== video.id)); if (selected === video.id) setSelected(null);
    setMessage('Video eliminato dal canale.');
  }
  async function prepareLive() {
    if (!realUser) { setMessage('Entra con account vero per preparare una Live.'); return; }
    const title = window.prompt('Titolo della Live');
    if (!title || title.trim().length < 3) return;
    const { data, error } = await supabase.from('rs_scrollchat_live_rooms').insert({ host_id: user.id, title: title.trim().slice(0, 80), description: 'Live RiverSpend Streaming', status: 'scheduled' }).select('id,host_id,title,description,status,created_at').single();
    if (error) { setMessage('Sala Live non creata. Riprova.'); return; }
    setLiveRooms([data, ...liveRooms]);
    setMessage('Sala Live predisposta. Trasmissione attiva quando colleghiamo il server LiveKit nostro.');
  }

  const tabs = [['per-te', '🏠 Per te'], ['clips', '🌊 River Clips'], ['iscrizioni', '⭐ Iscrizioni'], ['playlist', '🎞️ Playlist'], ['cronologia', '🕘 Cronologia'], ['live', '🔴 Live'], ['canale', '📺 Il mio canale'], ['carica', '⬆️ Carica video']];
  const viewedChannel = channelId ? profiles[channelId] : myProfile;
  const viewedChannelId = channelId || user?.id || '';

  return (
    <main className="min-h-screen bg-[#04121d] text-white">
      <header className="sticky top-0 z-20 border-b border-cyan-300/20 bg-[#04121d]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3">
          <Link href="/" className="text-lg font-black">🌊 RiverSpend <span className="text-cyan-300">Streaming</span></Link>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cerca video o canali" className="min-w-48 flex-1 rounded-full border border-cyan-300/30 bg-white/10 px-4 py-2 outline-none" />
          <button onClick={() => setTab('carica')} className="rounded-full bg-cyan-400 px-4 py-2 font-black text-slate-950">⬆️ Carica</button>
          <button onClick={() => share('RiverSpend Streaming', `${window.location.origin}/river-spend-stream`)} className="rounded-full border border-cyan-300/40 px-4 py-2 font-bold">↗ Condividi app</button>
        </div>
        <nav className="mx-auto mt-3 flex max-w-7xl gap-2 overflow-x-auto pb-1">
          {tabs.map(([id, label]) => <button key={id} onClick={() => { setTab(id); if (id === 'canale' && user) setChannelId(user.id); }} className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${tab === id ? 'bg-cyan-400 text-slate-950' : 'bg-white/10'}`}>{label}</button>)}
        </nav>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-5">
        {message && <p className="mb-4 rounded-2xl bg-cyan-400/15 p-3 font-semibold text-cyan-100">{message}</p>}

        {selectedVideo && (
          <section className="mb-6 overflow-hidden rounded-3xl bg-black shadow-2xl">
            <video key={selectedVideo.id} src={selectedVideo.url} controls autoPlay playsInline className="aspect-video w-full bg-black" />
            <div className="p-4">
              <h1 className="text-xl font-black sm:text-2xl">{selectedVideo.title}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button onClick={() => { setChannelId(selectedVideo.user_id); setTab('canale'); }} className="mr-auto flex items-center gap-2 font-bold">
                  {profiles[selectedVideo.user_id]?.avatar_url ? <img src={profiles[selectedVideo.user_id].avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-cyan-500 font-black">RS</span>}
                  {channelName(profiles[selectedVideo.user_id], selectedVideo)}
                </button>
                <button onClick={() => toggleFollow(selectedVideo.user_id)} className="rounded-full bg-white px-4 py-2 font-black text-slate-950">{following.includes(selectedVideo.user_id) ? 'Iscritto ✓' : 'Iscriviti'}</button>
                <button onClick={() => toggleLike(selectedVideo)} className="rounded-full bg-white/10 px-4 py-2 font-bold">{liked.includes(selectedVideo.id) ? '❤️' : '🤍'} {likeCounts[selectedVideo.id] || 0}</button>
                <button onClick={() => saveLocal('rs-stream-playlist', playlist.includes(selectedVideo.id) ? playlist.filter((id) => id !== selectedVideo.id) : [...playlist, selectedVideo.id], setPlaylist)} className="rounded-full bg-white/10 px-4 py-2 font-bold">{playlist.includes(selectedVideo.id) ? 'In Playlist ✓' : '+ Playlist'}</button>
                <button onClick={() => share(selectedVideo.title, videoShareUrl(selectedVideo.id))} className="rounded-full bg-white/10 px-4 py-2 font-bold">↗ Condividi</button>
                <Link href="/diritti-autore" className="rounded-full bg-white/10 px-4 py-2 font-bold">©️ Segnala</Link>
              </div>
              {selectedVideo.description && <p className="mt-3 whitespace-pre-line text-slate-200">{selectedVideo.description}</p>}
              <div className="mt-5 border-t border-white/10 pt-4">
                <h2 className="font-black">Commenti ({(comments[selectedVideo.id] || []).length})</h2>
                <div className="mt-3 space-y-2">{(comments[selectedVideo.id] || []).map((comment) => <p key={comment.id} className="rounded-xl bg-white/5 p-3"><b>{channelName(profiles[comment.user_id], comment)}</b> · {comment.body}</p>)}</div>
                <div className="mt-3 flex gap-2"><input value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Scrivi un commento" className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2 outline-none" /><button onClick={sendComment} className="rounded-full bg-cyan-400 px-4 py-2 font-black text-slate-950">Invia</button></div>
              </div>
            </div>
          </section>
        )}

        {tab === 'canale' && (
          <section className="mb-6 overflow-hidden rounded-3xl bg-white/5">
            <div className="h-36 bg-gradient-to-r from-cyan-500 via-blue-700 to-violet-700 sm:h-48">{viewedChannel?.background_url && <img src={viewedChannel.background_url} alt="Banner canale" className="h-full w-full object-cover" />}</div>
            <div className="p-4 sm:p-6">
              <div className="-mt-14 flex flex-wrap items-end gap-4">
                {viewedChannel?.avatar_url ? <img src={viewedChannel.avatar_url} alt="Foto canale" className="h-24 w-24 rounded-full border-4 border-[#04121d] object-cover" /> : <span className="grid h-24 w-24 place-items-center rounded-full border-4 border-[#04121d] bg-cyan-500 text-2xl font-black">RS</span>}
                <div className="min-w-48 flex-1"><h1 className="text-2xl font-black">{viewedChannel?.display_name || 'Crea il tuo canale'}</h1><p className="text-cyan-200">{viewedChannel?.handle ? `@${viewedChannel.handle}` : 'Nome, foto, banner e descrizione tuoi'}</p><p className="mt-1 text-slate-200">{viewedChannel?.bio || 'Carica i tuoi video e condividi il canale con link e QR.'}</p></div>
                {viewedChannelId && <div className="flex gap-2"><button onClick={() => share(viewedChannel?.display_name || 'Canale RiverSpend', channelUrl(viewedChannelId))} className="rounded-full bg-cyan-400 px-4 py-2 font-black text-slate-950">↗ Condividi canale</button><button onClick={() => toggleFollow(viewedChannelId)} className="rounded-full bg-white px-4 py-2 font-black text-slate-950">{following.includes(viewedChannelId) ? 'Iscritto ✓' : 'Iscriviti'}</button></div>}
              </div>
              {viewedChannelId && <div className="mt-4 flex items-center gap-4"><img src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(channelUrl(viewedChannelId))}`} alt="QR canale" className="h-28 w-28 rounded-xl bg-white p-1" /><p className="break-all text-sm text-slate-300">QR e link canale:<br />{channelUrl(viewedChannelId)}</p></div>}
              {realUser && viewedChannelId === user.id && (
                <div className="mt-6 grid gap-3 rounded-2xl bg-black/25 p-4 sm:grid-cols-2">
                  <h2 className="font-black sm:col-span-2">✏️ Crea / modifica il tuo canale</h2>
                  <input value={channelForm.display_name} onChange={(event) => setChannelForm({ ...channelForm, display_name: event.target.value })} placeholder="Nome canale" className="rounded-xl bg-white/10 px-4 py-3 outline-none" />
                  <input value={channelForm.handle} onChange={(event) => setChannelForm({ ...channelForm, handle: event.target.value })} placeholder="Nome utente, es. mauriziolella" className="rounded-xl bg-white/10 px-4 py-3 outline-none" />
                  <textarea value={channelForm.bio} onChange={(event) => setChannelForm({ ...channelForm, bio: event.target.value })} placeholder="Descrizione canale" className="rounded-xl bg-white/10 px-4 py-3 outline-none sm:col-span-2" />
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                    <button onClick={() => avatarRef.current?.click()} className="rounded-full bg-white/10 px-4 py-2 font-bold">📷 Foto canale</button>
                    <button onClick={() => bannerRef.current?.click()} className="rounded-full bg-white/10 px-4 py-2 font-bold">🖼️ Banner</button>
                    <button disabled={busy} onClick={saveChannel} className="rounded-full bg-cyan-400 px-5 py-2 font-black text-slate-950">Salva canale</button>
                    <button onClick={() => setTab('carica')} className="rounded-full bg-white px-5 py-2 font-black text-slate-950">⬆️ Carica video</button>
                  </div>
                  <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(event) => changeChannelImage(event.target.files?.[0], 'avatar')} />
                  <input ref={bannerRef} type="file" accept="image/*" hidden onChange={(event) => changeChannelImage(event.target.files?.[0], 'banner')} />
                </div>
              )}
              {!realUser && <p className="mt-4 rounded-xl bg-amber-400/15 p-3 text-amber-100">Per creare canale e caricare video entra una volta con account vero RiverSpend. <Link className="underline" href="/riverspace-signals">Apri accesso</Link></p>}
            </div>
          </section>
        )}

        {tab === 'carica' && (
          <section className="mb-6 rounded-3xl bg-white/5 p-5">
            <h1 className="text-2xl font-black">⬆️ Carica il tuo video</h1>
            <p className="mt-2 text-slate-300">Limite attuale: <b>50 MB</b>. Per River Clips scegli video verticale e categoria River Clips. Pubblica solo contenuti tuoi o con permesso.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <input type="file" accept="video/*" onChange={(event) => setUploadFile(event.target.files?.[0] || null)} className="rounded-xl bg-white/10 p-3" />
              <select value={upload.category} onChange={(event) => setUpload({ ...upload, category: event.target.value })} className="rounded-xl bg-slate-900 p-3">{CATEGORIES.slice(1).map((item) => <option key={item}>{item}</option>)}</select>
              <input value={upload.title} onChange={(event) => setUpload({ ...upload, title: event.target.value })} placeholder="Titolo video" className="rounded-xl bg-white/10 px-4 py-3 outline-none sm:col-span-2" />
              <textarea value={upload.description} onChange={(event) => setUpload({ ...upload, description: event.target.value })} placeholder="Descrizione" className="rounded-xl bg-white/10 px-4 py-3 outline-none sm:col-span-2" />
              <label className="flex gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={upload.rights} onChange={(event) => setUpload({ ...upload, rights: event.target.checked })} /> Confermo di avere diritti o permesso per video, musica e immagini. <Link href="/diritti-autore" className="text-cyan-300 underline">Regole copyright</Link></label>
            </div>
            <button disabled={busy} onClick={publishVideo} className="mt-4 rounded-full bg-cyan-400 px-6 py-3 font-black text-slate-950">{busy ? 'Caricamento…' : 'Pubblica sul mio canale'}</button>
          </section>
        )}

        {tab === 'live' && (
          <section className="mb-6 rounded-3xl bg-white/5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-black">🔴 Live RiverSpend</h1><p className="text-slate-300">Sale predisposte. Trasmissione video attiva quando colleghiamo il server LiveKit nostro.</p></div><button onClick={prepareLive} className="rounded-full bg-red-500 px-5 py-3 font-black">Prepara Live</button></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{liveRooms.length ? liveRooms.map((room) => <article key={room.id} className="rounded-2xl bg-black/30 p-4"><b>{room.title}</b><p className="text-sm text-slate-300">{room.description}</p><p className="mt-2 text-sm font-bold text-red-300">{room.status === 'closed' ? 'Chiusa' : 'Predisposta'}</p></article>) : <p>Nessuna sala Live preparata.</p>}</div>
          </section>
        )}

        {!['carica', 'live'].includes(tab) && (
          <>
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">{CATEGORIES.map((item) => <button key={item} onClick={() => setCategory(item)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${category === item ? 'bg-white text-slate-950' : 'bg-white/10'}`}>{item}</button>)}</div>
            {loading ? <p>Carico i video veri RiverSpend…</p> : visible.length ? (
              <section className={`grid gap-4 ${tab === 'clips' ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
                {visible.map((video) => (
                  <article key={video.id} className="overflow-hidden rounded-3xl bg-white/5">
                    <button onClick={() => openVideo(video)} className="block w-full text-left">
                      <video src={video.url} muted playsInline preload="metadata" className={`${tab === 'clips' || video.category === 'River Clips' ? 'aspect-[9/16]' : 'aspect-video'} w-full bg-black object-cover`} />
                      <span className="block p-4"><b className="line-clamp-2">{video.title}</b><span className="mt-1 block text-sm text-slate-300">{channelName(profiles[video.user_id], video)} · {video.category}</span><span className="text-sm text-slate-400">❤️ {likeCounts[video.id] || 0} · 💬 {(comments[video.id] || []).length}</span></span>
                    </button>
                    <div className="flex gap-2 px-4 pb-4">
                      <button onClick={() => share(video.title, videoShareUrl(video.id))} className="rounded-full bg-white/10 px-3 py-1 text-sm font-bold">↗ Condividi</button>
                      {realUser && video.user_id === user.id && <button onClick={() => deleteVideo(video)} className="rounded-full bg-red-500/20 px-3 py-1 text-sm font-bold text-red-200">Elimina</button>}
                    </div>
                  </article>
                ))}
              </section>
            ) : <section className="rounded-3xl bg-white/5 p-8 text-center"><h2 className="text-xl font-black">Ancora nessun video qui</h2><p className="mt-2 text-slate-300">Niente contenuti inventati: crea il tuo canale e carica il primo video vero.</p><button onClick={() => setTab('canale')} className="mt-4 rounded-full bg-cyan-400 px-5 py-3 font-black text-slate-950">📺 Crea il mio canale</button></section>}
          </>
        )}

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <article className="rounded-3xl bg-white/5 p-5"><h2 className="font-black">🪙 Guadagni creatori in arrivo</h2><p className="mt-2 text-sm text-slate-300">Monete River e Soldi di Carta del Fiume: creatore 60%, RiverSpend 40%. Attivazione dopo pagamenti veri e revisione legale/fiscale.</p><Link href="/guadagni-creatori" className="mt-3 inline-block font-bold text-cyan-300 underline">Scopri guadagni</Link></article>
          <article className="rounded-3xl bg-white/5 p-5"><h2 className="font-black">📢 RS Sponsor con consenso</h2><label className="mt-2 flex gap-2 text-sm text-slate-300"><input type="checkbox" checked={sponsorConsent} onChange={(event) => { setSponsorConsent(event.target.checked); localStorage.setItem('rs-stream-sponsor-consent', event.target.checked ? 'yes' : 'no'); }} /> Accetto contenuti sponsorizzati etichettati. Nessuna vendita dati o chat private.</label><Link href="/rs-spons" className="mt-3 inline-block font-bold text-cyan-300 underline">RS Sponsor</Link></article>
          <article className="rounded-3xl bg-white/5 p-5"><h2 className="font-black">©️ Diritti d’autore</h2><p className="mt-2 text-sm text-slate-300">Pubblica solo contenuti tuoi o autorizzati. Segnalazioni e contro-segnalazioni secondo regole RiverSpend.</p><Link href="/diritti-autore" className="mt-3 inline-block font-bold text-cyan-300 underline">Regole e segnalazioni</Link></article>
        </section>
      </div>
    </main>
  );
}
