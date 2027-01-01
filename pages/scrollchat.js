import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import ScrollChatLiveStudio from '../components/ScrollChatLiveStudio';
import { RiverSpendEmojiPicker } from '../components/SignalsRiverSpendStickers';
import LinkPreviewCard from '../components/LinkPreviewCard';
import { RiverSpendLanguageSelector, TranslateOnTap, useRsLanguage } from '../components/RiverSpendLanguage';
import { rsT, rsSetLanguage } from '../lib/riverspend-i18n';
import RiverSpendEventTheme from '../components/RiverSpendEventTheme';

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_POST_IMAGES = 20;
// Supabase organization is currently on Free: global Storage upload limit is 50 MB.
const MAX_VIDEO_BYTES = 1 * 1024 * 1024 * 1024;
// Supabase Free limits individual objects to 50 MB; larger videos need RiverCloud.
const SUPABASE_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const TUS_CHUNK_BYTES = 6 * 1024 * 1024;
const SPONS_AUDIENCE_LABELS = {
  automatico: 'Consigliato da River AI',
  moda: 'Moda e lifestyle',
  tecnologia: 'Tecnologia e innovazione',
  gaming: 'Gaming e intrattenimento',
  sport: 'Sport e benessere',
  arte: 'Arte e creatività',
  food: 'Cucina e food',
  viaggi: 'Viaggi e tempo libero'
};

async function callRiverCloud(action, payload, accessToken) {
  const response = await fetch('/api/scrollchat/rivercloud', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ action, payload }), cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `RiverCloud non disponibile (${response.status}).`);
  return result;
}
async function uploadScrollChatVideoRiverCloud(file, accessToken, onProgress) {
  const created = await callRiverCloud('create', { fileName: file.name, contentType: file.type, size: file.size }, accessToken);
  if (!created.uploadId || !created.key || !created.partCount || !created.partSize) throw new Error('Sessione RiverCloud non valida.');
  const parts = [];
  let sent = 0;
  for (let partNumber = 1; partNumber <= created.partCount; partNumber += 1) {
    const start = (partNumber - 1) * created.partSize;
    const chunk = file.slice(start, Math.min(start + created.partSize, file.size));
    const signed = await callRiverCloud('part-url', { key: created.key, uploadId: created.uploadId, partNumber }, accessToken);
    const uploaded = await fetch(signed.url, { method: 'PUT', body: chunk });
    if (!uploaded.ok) throw new Error(`Blocco video ${partNumber} non caricato (${uploaded.status}).`);
    const etag = uploaded.headers.get('ETag');
    if (!etag) throw new Error('Conferma ETag del blocco non ricevuta.');
    parts.push({ partNumber, etag });
    sent += chunk.size;
    onProgress(Math.min(99, Math.round(sent / file.size * 100)));
  }
  await callRiverCloud('complete', { key: created.key, uploadId: created.uploadId, parts }, accessToken);
  onProgress(100);
  return created.key;
}

function encodeTusMetadata(value) {
  return btoa(unescape(encodeURIComponent(String(value))));
}

function getScrollChatVideoUploadTarget(file, userId) {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'mp4';
  const resumeKey = `scrollchat-tus-path:${userId}:${file.name}:${file.size}:${file.lastModified}`;
  let objectPath = window.localStorage.getItem(resumeKey);
  if (!objectPath) {
    objectPath = userId + '/' + crypto.randomUUID() + '.' + extension;
    window.localStorage.setItem(resumeKey, objectPath);
  }
  return { objectPath, resumeKey };
}

async function uploadScrollChatVideoTus(file, objectPath, accessToken, onProgress) {
  // Use Supabase's direct Storage hostname for better large-upload performance.
  const storageOrigin = new URL(supabase.supabaseUrl);
  if (storageOrigin.hostname.endsWith('.supabase.co')) {
    storageOrigin.hostname = storageOrigin.hostname.replace(/\.supabase\.co$/, '.storage.supabase.co');
  }
  const endpoint = `${storageOrigin.origin}/storage/v1/upload/resumable`;
  const fingerprint = `scrollchat-tus:${objectPath}:${file.size}:${file.lastModified}`;
  const authHeaders = { apikey: supabase.supabaseKey, Authorization: `Bearer ${accessToken}`, 'Tus-Resumable': '1.0.0' };
  const safeUploadUrl = (value) => {
    try {
      const candidate = new URL(value, endpoint);
      const base = new URL(endpoint);
      if (candidate.origin !== base.origin || candidate.username || candidate.password ||
          !(candidate.pathname === '/storage/v1/upload/resumable' || candidate.pathname.startsWith('/storage/v1/upload/resumable/'))) return null;
      return candidate.toString();
    } catch { return null; }
  };
  let uploadUrl = safeUploadUrl(window.localStorage.getItem(fingerprint) || '');
  if (!uploadUrl) window.localStorage.removeItem(fingerprint);
  if (!uploadUrl) {
    const metadata = [
      `bucketName ${encodeTusMetadata('scrollchat-media')}`,
      `objectName ${encodeTusMetadata(objectPath)}`,
      `contentType ${encodeTusMetadata(file.type)}`,
      `cacheControl ${encodeTusMetadata('3600')}`
    ].join(',');
    const created = await fetch(endpoint, { method: 'POST', headers: { ...authHeaders, 'Upload-Length': String(file.size), 'Upload-Metadata': metadata, 'x-upsert': 'false' } });
    if (!created.ok) throw new Error(`Avvio caricamento video non riuscito (${created.status}).`);
    const location = created.headers.get('Location');
    if (!location) throw new Error('Il servizio Storage non ha restituito la sessione di caricamento.');
    uploadUrl = safeUploadUrl(location);
    if (!uploadUrl) throw new Error('Il servizio Storage ha restituito un indirizzo di caricamento non valido.');
    window.localStorage.setItem(fingerprint, uploadUrl);
  }
  let retries = 0;
  let recoveredExpiredSession = false;
  while (true) {
    const head = await fetch(uploadUrl, { method: 'HEAD', headers: authHeaders });
    if (!head.ok) {
      if ((head.status === 404 || head.status === 410) && !recoveredExpiredSession) {
        // A saved TUS URL can expire or disappear while the selected file is still available.
        // Discard only that stale session URL and create a fresh upload session for the same object.
        window.localStorage.removeItem(fingerprint);
        const metadata = [
          `bucketName ${encodeTusMetadata('scrollchat-media')}`,
          `objectName ${encodeTusMetadata(objectPath)}`,
          `contentType ${encodeTusMetadata(file.type)}`,
          `cacheControl ${encodeTusMetadata('3600')}`
        ].join(',');
        const created = await fetch(endpoint, { method: 'POST', headers: { ...authHeaders, 'Upload-Length': String(file.size), 'Upload-Metadata': metadata, 'x-upsert': 'false' } });
        if (!created.ok) throw new Error(`Nuova sessione video non riuscita (${created.status}). Seleziona di nuovo il video e riprova.`);
        const location = created.headers.get('Location');
        const freshUploadUrl = location ? safeUploadUrl(location) : null;
        if (!freshUploadUrl) throw new Error('Il servizio Storage non ha restituito una nuova sessione valida.');
        uploadUrl = freshUploadUrl;
        window.localStorage.setItem(fingerprint, uploadUrl);
        recoveredExpiredSession = true;
        continue;
      }
      if (head.status === 404 || head.status === 410) window.localStorage.removeItem(fingerprint);
      throw new Error(`Ripresa caricamento non riuscita (${head.status}). Seleziona di nuovo il video e riprova.`);
    }
    const offset = Number(head.headers.get('Upload-Offset') || 0);
    const total = Number(head.headers.get('Upload-Length') || file.size);
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(total) || total !== file.size || offset < 0 || offset > total) {
      window.localStorage.removeItem(fingerprint);
      throw new Error('La sessione di caricamento non corrisponde al video selezionato. Seleziona nuovamente il file.');
    }
    if (offset >= total) break;
    const chunk = file.slice(offset, Math.min(offset + TUS_CHUNK_BYTES, file.size));
    try {
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PATCH', uploadUrl);
        Object.entries({ ...authHeaders, 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' }).forEach(([key, value]) => xhr.setRequestHeader(key, value));
        xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.min(99, Math.round(((offset + event.loaded) / file.size) * 100))); };
        xhr.onload = () => xhr.status === 204 ? resolve() : reject(new Error(`Blocco video rifiutato (${xhr.status}).`));
        xhr.onerror = () => reject(new Error('Connessione interrotta durante il caricamento.'));
        xhr.onabort = () => reject(new Error('Caricamento interrotto.'));
        xhr.send(chunk);
      });
      retries = 0;
    } catch (error) {
      retries += 1;
      if (retries > 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * (2 ** retries), 15000)));
    }
  }
  window.localStorage.removeItem(fingerprint);
  onProgress(100);
}

function getExternalMedia(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const isYoutubeHost = ['youtube.com','m.youtube.com','music.youtube.com'].includes(host);
    const youtubeId = host === 'youtu.be' ? url.pathname.slice(1).split('/')[0]
      : isYoutubeHost
        ? (url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1]) : null;
    const playlistId = isYoutubeHost && url.pathname === '/playlist' ? url.searchParams.get('list') : null;
    if (playlistId && /^[a-zA-Z0-9_-]{10,80}$/.test(playlistId)) {
      return { kind: 'youtube', embedUrl: 'https://www.youtube-nocookie.com/embed/videoseries?list=' + encodeURIComponent(playlistId), href: url.href, playlist: true };
    }
    if (youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) return { kind: 'youtube', embedUrl: 'https://www.youtube-nocookie.com/embed/' + youtubeId, href: url.href };
    const path = url.pathname.toLowerCase();
    if (/\.(?:jpe?g|png|webp|gif|avif)$/.test(path)) return { kind: 'image', href: url.href };
    if (/\.(?:mp4|webm|mov|m4v|ogv)$/.test(path)) return { kind: 'video', href: url.href };
    return { kind: 'link', href: url.href, host };
  } catch { return null; }
}

const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime'
]);

async function getScrollChatSession() {
  const { data: current, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (current?.session?.user) return current.session;
  throw new Error('Accedi prima a SpaceSignals con il link email: ScrollChat usa lo stesso account e non crea un profilo ospite separato.');
}

function formatDate(value) {
  try { return new Date(value).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }); }
  catch { return ''; }
}

async function ensureScrollChatProfile(user) {
  if (!user?.id) return null;
  const { data: existing } = await supabase.from('rs_scrollchat_profiles')
    .select('user_id,handle,display_name,bio,avatar_url,background_url').eq('user_id', user.id).maybeSingle();
  if (existing) return existing;
  const meta = user.user_metadata || {};
  const { data: core } = await supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
  const displayName = String(core?.display_name || meta.full_name || meta.name || 'Membro RiverSpend').trim().slice(0, 40) || 'Membro RiverSpend';
  const base = 'membro_' + user.id.replace(/-/g, '').slice(0, 12);
  for (const handle of [base, base + '_2', base + '_3']) {
    const { data, error } = await supabase.from('rs_scrollchat_profiles').insert({
      user_id: user.id, handle, display_name: displayName, bio: '',
      avatar_url: meta.avatar_url || meta.picture || null, updated_at: new Date().toISOString()
    }).select('user_id,handle,display_name,bio,avatar_url,background_url').maybeSingle();
    if (!error && data) return data;
    if (error && error.code !== '23505') break;
  }
  const { data: retry } = await supabase.from('rs_scrollchat_profiles')
    .select('user_id,handle,display_name,bio,avatar_url,background_url').eq('user_id', user.id).maybeSingle();
  return retry || null;
}

export default function ScrollChat() {
  const [rsLanguage] = useRsLanguage(); const t=(k)=>rsT(rsLanguage,k);
  const [tab, setTab] = useState('per-te');
  const [activeSection, setActiveSection] = useState('feed');
  const [profileContentTab, setProfileContentTab] = useState('post');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [settingsDetail, setSettingsDetail] = useState(null);
  const [userSettings, setUserSettings] = useState({});
  const [settingsSaveState, setSettingsSaveState] = useState('');
  const [savingUserSettings, setSavingUserSettings] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [messageRecipient, setMessageRecipient] = useState('');
  const [messageText, setMessageText] = useState('');
  const [directMessages, setDirectMessages] = useState([]);
  const [directMessagesConnection, setDirectMessagesConnection] = useState('disconnected');
  const [directMessageActionId, setDirectMessageActionId] = useState('');
  const [directMessageEditId, setDirectMessageEditId] = useState('');
  const [directMessageEditDraft, setDirectMessageEditDraft] = useState('');
  const [sendingDirectMessage, setSendingDirectMessage] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [followerCount, setFollowerCount] = useState(0);
  const [searchResults, setSearchResults] = useState([]);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [selectedProfileStats, setSelectedProfileStats] = useState({ followers: 0, following: 0, posts: 0 });
  const [chatPeerId, setChatPeerId] = useState('');
  const [chatProfiles, setChatProfiles] = useState({});
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const unreadNotificationCount = notifications.filter((item) => !item.read_at).length;
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loadingBlockedUsers, setLoadingBlockedUsers] = useState(false);
  const [reportReason, setReportReason] = useState('contenuto inappropriato');
  const [liveRooms, setLiveRooms] = useState([]);
  const [liveTitle, setLiveTitle] = useState('');
  const [liveDescription, setLiveDescription] = useState('');
  const [savingLiveRoom, setSavingLiveRoom] = useState(false);
  const [selectedLiveRoom, setSelectedLiveRoom] = useState(null);
  const [preview, setPreview] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [previewItems, setPreviewItems] = useState([]);
  const [activeMediaIndex, setActiveMediaIndex] = useState({});
  const [linkUrl, setLinkUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [riverEmojiOpen, setRiverEmojiOpen] = useState(false);
  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [appendToPostId, setAppendToPostId] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [profile, setProfile] = useState({ handle: '', display_name: '', bio: '', avatar_url: '', background_url: '' });
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState('');
  const avatarFileRef = useRef(null);
  const [uploadingBackground, setUploadingBackground] = useState(false);
  const [backgroundMessage, setBackgroundMessage] = useState('');
  const backgroundFileRef = useRef(null);
  const [profiles, setProfiles] = useState({});
  const [followedIds, setFollowedIds] = useState([]);
  const [likedIds, setLikedIds] = useState([]);
  const [savedPostIds, setSavedPostIds] = useState([]);
  const [favoritePostIds, setFavoritePostIds] = useState([]);

  const [likeCounts, setLikeCounts] = useState({});
  const [comments, setComments] = useState({});
  const [commentDrafts, setCommentDrafts] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [deletingStoryId, setDeletingStoryId] = useState(null);
  const [deletingPostId, setDeletingPostId] = useState(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState(null);
  const [showSponsPanel, setShowSponsPanel] = useState(false);
  const [sponsPostId, setSponsPostId] = useState('');
  const [sponsBudget, setSponsBudget] = useState('5');
  const [sponsDays, setSponsDays] = useState('3');
  const [sponsAudience, setSponsAudience] = useState('automatico');
  const [sponsDraftReady, setSponsDraftReady] = useState(false);
  const selectedSponsPost = posts.find((post) => post.id === sponsPostId && post.user_id === currentUser?.id);
  async function saveUserSettings() {
    if (!currentUser || savingUserSettings) return;
    setSavingUserSettings(true);
    setSettingsSaveState('');
    const { error } = await supabase.from('rs_scrollchat_user_settings').upsert({
      user_id: currentUser.id,
      preferences: userSettings,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    setSavingUserSettings(false);
    setSettingsSaveState(error ? 'Salvataggio non riuscito: controlla che la migrazione delle impostazioni sia stata applicata.' : 'Preferenze salvate sul tuo account.');
  }

  useEffect(() => {
    if (!currentUser?.id) { setUserSettings({}); return; }
    let cancelled = false;
    supabase.from('rs_scrollchat_user_settings').select('preferences').eq('user_id', currentUser.id).maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data?.preferences && typeof data.preferences === 'object') setUserSettings(data.preferences);
      });
    return () => { cancelled = true; };
  }, [currentUser?.id]);

  function toggleActiveSection(nextSection) {
    setActiveSection((current) => current === nextSection && nextSection !== 'feed' ? 'feed' : nextSection);
    setComposerOpen(false);
  }

  useEffect(() => {
    if (!currentUser?.id) {
      setSavedPostIds([]);
      setFavoritePostIds([]);
      return;
    }
    try {
      setSavedPostIds(JSON.parse(window.localStorage.getItem('scrollchat:saved:' + currentUser.id) || '[]'));
      setFavoritePostIds(JSON.parse(window.localStorage.getItem('scrollchat:favorites:' + currentUser.id) || '[]'));
    } catch {
      setSavedPostIds([]);
      setFavoritePostIds([]);
    }
  }, [currentUser?.id]);

  const fileRef = useRef(null);
  const authUserIdRef = useRef(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installStatus, setInstallStatus] = useState('');
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    setIsInstalled(Boolean(standalone));
    const onBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setInstallStatus('ScrollChat è installata sul dispositivo.');
    };
    const onInstallReady = () => {
      if (window.__riverspendInstallPrompt) setInstallPrompt(window.__riverspendInstallPrompt);
    };
    // _app.js captures the browser event globally so install UI survives route timing.
    onInstallReady();
    window.addEventListener('riverspend:install-ready', onInstallReady);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('riverspend:install-ready', onInstallReady);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function installScrollChat() {
    if (isInstalled) return;
    if (!installPrompt) {
      const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
      setInstallStatus(isIos
        ? 'Su iPhone: apri questa pagina in Safari, tocca Condividi e scegli “Aggiungi alla schermata Home”.'
        : 'Per installare: apri ScrollChat in Chrome, tocca ⋮ e scegli “Installa app” oppure “Aggiungi a schermata Home”.');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallStatus(choice?.outcome === 'accepted'
        ? 'Installazione di ScrollChat avviata.'
        : 'Installazione non avviata. Puoi riprovare.');
    } catch (error) {
      setInstallStatus('Installazione non disponibile. Usa il menu del browser per aggiungere ScrollChat alla schermata Home.');
    } finally {
      setInstallPrompt(null);
    }
  }

  async function shareScrollChatApp() {
    const url = typeof window !== 'undefined' ? window.location.origin + '/scrollchat' : '';
    const shareData = { title: 'ScrollChat by RiverSpend', text: 'Apri ScrollChat: video, storie e community RiverSpend.', url };
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share(shareData);
        setInstallStatus('Condivisione ScrollChat completata.');
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setInstallStatus('Link ScrollChat copiato. Ora puoi inviarlo ai tuoi contatti.');
      } else {
        setInstallStatus('Per condividere ScrollChat, copia questo indirizzo: ' + url);
      }
    } catch (error) {
      if (error?.name !== 'AbortError') setInstallStatus('Condivisione non riuscita. Puoi copiare il link: ' + url);
    }
  }

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
    const { data, error } = await supabase
      .from('rs_scrollchat_posts')
      .select('id,user_id,media_path,media_paths,media_url,media_type,caption,created_at')
      .order('created_at', { ascending: false })
      .limit(40);
    if (error) {
      setMessage(error.code === '42P01' || error.code === 'PGRST205'
        ? 'Il servizio ScrollChat deve ancora essere attivato sul database.'
        : 'Non riesco a caricare il feed. Riprova tra poco.');
    } else {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData?.session || null;
      const user = session?.user || null;
      const rows = await Promise.all((data || []).map(async (post) => {
        const isRiverCloud = Boolean(post.media_path && post.media_path.startsWith(`users/${post.user_id}/videos/`));
        const mediaPaths = Array.isArray(post.media_paths) && post.media_paths.length ? post.media_paths : (post.media_path ? [post.media_path] : []);
        let mediaUrls = mediaPaths.filter((path) => !path.startsWith(`users/${post.user_id}/videos/`)).map((path) => supabase.storage.from('scrollchat-media').getPublicUrl(path).data.publicUrl);
        let mediaUrl = mediaUrls[0] || null;
        if (isRiverCloud && session?.access_token) {
          try { const signed = await callRiverCloud('read-url', { postId: post.id }, session.access_token); mediaUrl = signed.url || null; }
          catch { mediaUrl = null; }
        }
        if (isRiverCloud && mediaUrl) mediaUrls = [mediaUrl];
        return { ...post, mediaPaths, mediaUrls, mediaProvider: isRiverCloud ? 'rivercloud' : 'supabase', mediaUrl };
      }));
      setCurrentUser(user);
      if (user) {
        const ownProfile = await ensureScrollChatProfile(user);
        if (ownProfile) setProfile(ownProfile);
        const { data: blockRows } = await supabase.from('rs_scrollchat_blocks').select('blocked_id').eq('blocker_id', user.id);
        const blockedIds = new Set((blockRows || []).map((row) => row.blocked_id));
        setPosts(rows.filter((post) => !blockedIds.has(post.user_id)));
        const { count: followers } = await supabase.from('rs_scrollchat_follows')
          .select('follower_id', { count: 'exact', head: true }).eq('following_id', user.id);
        setFollowerCount(followers || 0);
        const { data: follows } = await supabase.from('rs_scrollchat_follows').select('following_id').eq('follower_id', user.id);
        setFollowedIds((follows || []).map((row) => row.following_id));
        const { data: likes } = await supabase.from('rs_scrollchat_likes').select('post_id').eq('user_id', user.id);
        setLikedIds((likes || []).map((row) => row.post_id));
      } else {
        setPosts(rows);
      }
      const postUserIds = rows.map((post) => post.user_id);
      const postIds = rows.map((post) => post.id);
      if (postIds.length) {
        const [{ data: likeRows }, { data: commentRows }] = await Promise.all([
          supabase.from('rs_scrollchat_likes').select('post_id').in('post_id', postIds),
          supabase.from('rs_scrollchat_comments').select('id,post_id,user_id,body,created_at').in('post_id', postIds).order('created_at', { ascending: true })
        ]);
        const commentUserIds = (commentRows || []).map((comment) => comment.user_id);
        const profileUserIds = [...new Set([...postUserIds, ...commentUserIds])];
        const { data: profileRows } = profileUserIds.length
          ? await supabase.from('rs_scrollchat_profiles').select('user_id,handle,display_name,bio,avatar_url').in('user_id', profileUserIds)
          : { data: [] };
        const profileMap = {};
        (profileRows || []).forEach((item) => { profileMap[item.user_id] = item; });
        setProfiles(profileMap);
        const counts = {};
        (likeRows || []).forEach((item) => { counts[item.post_id] = (counts[item.post_id] || 0) + 1; });
        setLikeCounts(counts);
        const commentMap = {};
        (commentRows || []).forEach((item) => { (commentMap[item.post_id] ||= []).push(item); });
        setComments(commentMap);
      } else {
        setProfiles({});
        setLikeCounts({});
        setComments({});
      }
    }
    } catch (error) {
      setMessage(error?.message || 'Connessione non disponibile: impossibile caricare il feed. Riprova.');
    } finally {
      setLoading(false);
    }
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
    const storyRows = data || [];
    const storyUserIds = [...new Set(storyRows.map((story) => story.user_id))];
    if (storyUserIds.length) {
      const { data: storyProfiles, error: profileError } = await supabase
        .from('rs_scrollchat_profiles')
        .select('user_id,handle,display_name,bio,avatar_url')
        .in('user_id', storyUserIds);
      if (!profileError && storyProfiles) {
        setProfiles((previous) => ({
          ...previous,
          ...Object.fromEntries(storyProfiles.map((item) => [item.user_id, item]))
        }));
      }
    }
    const signedStories = await Promise.all(storyRows.map(async (story) => {
      const { data: signed, error: signedError } = await supabase.storage
        .from('scrollchat-stories')
        .createSignedUrl(story.media_path, 60);
      if (signedError) {
        console.warn('ScrollChat story URL unavailable:', signedError.message);
        return null;
      }
      return { ...story, mediaUrl: signed.signedUrl };
    }));
    setStories(signedStories.filter(Boolean));
  }, []);

  const clearAccountScopedState = useCallback(() => {
    setProfile({ handle: '', display_name: '', bio: '', avatar_url: '' });
    setProfile((previous) => ({ ...previous, background_url: '' }));
    setFollowedIds([]);
    setLikedIds([]);
    setCommentDrafts({});
    setShowSponsPanel(false);
    setSponsPostId('');
    setSponsDraftReady(false);
    setPreview('');
    setSelectedFile(null);
    setSelectedFiles([]);
    setPreviewItems([]);
    setLinkUrl('');
    setCaption('');
    setAppendToPostId('');
    if (fileRef.current) fileRef.current.value = '';
  }, []);

  useEffect(() => {
    let alive = true;
    // ScrollChat and SpaceSignals share one persisted Supabase identity.
    // Never create a second anonymous user when the email session is absent.
    let authEventReceived = false;
    const syncUser = (nextUser) => {
      const nextUserId = nextUser?.id || null;
      if (authUserIdRef.current !== nextUserId) {
        authUserIdRef.current = nextUserId;
        clearAccountScopedState();
      }
      setCurrentUser(nextUser);
    };
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      // Ignore the transient empty INITIAL_SESSION while getSession()
      // completes restoration of the shared email-authenticated account.
      if (event === 'INITIAL_SESSION' && !session?.user) return;
      authEventReceived = true;
      syncUser(session?.user || null);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        Promise.resolve().then(() => { if (alive) loadFeed(); });
      }
    });
    (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!alive || authEventReceived) return;
        if (data?.session?.user) {
          syncUser(data.session.user);
          return;
        }
        // No guest fallback: the user must authenticate through SpaceSignals.
        // This preserves the same user ID, posts, messages, and profile across apps.
        syncUser(null);
      } catch (error) {
        if (!alive || authEventReceived) return;
        setMessage('Non riesco a ripristinare la sessione condivisa. Accedi da SpaceSignals e torna qui. ' + (error?.message || ''));
        syncUser(null);
      }
    })();
    return () => {
      alive = false;
      listener?.subscription?.unsubscribe();
    };
  }, [loadFeed, clearAccountScopedState]);

  useEffect(() => {
    if (!currentUser?.id) {
      setDirectMessages([]);
      setDirectMessagesConnection('disconnected');
      return undefined;
    }

    let disposed = false;
    let retryTimer = null;
    let retryDelay = 1000;
    let channel = null;

    const connect = () => {
      if (disposed) return;
      setDirectMessagesConnection('connecting');
      channel = supabase
        .channel('scrollchat-private-messages:' + currentUser.id + ':' + Date.now())
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'rs_scrollchat_messages'
        }, (payload) => {
          const isDelete = payload.eventType === 'DELETE';
          const row = isDelete ? payload.old : payload.new;
          if (!row?.id || (row.sender_id !== currentUser.id && row.recipient_id !== currentUser.id)) return;

          setDirectMessages((previous) => {
            if (isDelete) return previous.filter((item) => item.id !== row.id);
            const exists = previous.some((item) => item.id === row.id);
            const next = exists
              ? previous.map((item) => item.id === row.id ? { ...item, ...row } : item)
              : [...previous, row];
            return next.sort((left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime());
          });
        })
        .subscribe((status) => {
          if (disposed) return;
          if (status === 'SUBSCRIBED') {
            retryDelay = 1000;
            setDirectMessagesConnection('connected');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setDirectMessagesConnection('reconnecting');
            if (retryTimer) clearTimeout(retryTimer);
            retryTimer = setTimeout(() => {
              if (channel) void supabase.removeChannel(channel);
              channel = null;
              connect();
            }, retryDelay);
            retryDelay = Math.min(retryDelay * 2, 30000);
          }
        });
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (channel) void supabase.removeChannel(channel);
      setDirectMessagesConnection('disconnected');
    };
  }, [currentUser?.id]);

  useEffect(() => { loadFeed(); }, [loadFeed]);
  useEffect(() => { if (tab === 'storie') loadStories(); }, [tab, loadStories]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function chooseMedia(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    if (tab === 'storie' && files.length > 1) { setMessage('Per ogni Storia seleziona una sola foto o un solo video.'); event.target.value = ''; return; }
    if (files.length > 1 && files.some((file) => file.type.startsWith('video/'))) {
      setMessage('Per un post video seleziona un solo video. Per un post fotografico puoi selezionare fino a 20 foto.');
      event.target.value = '';
      return;
    }
    if (files.length > MAX_POST_IMAGES) {
      setMessage('Puoi inserire al massimo 20 foto in un singolo post.');
      event.target.value = '';
      return;
    }
    for (const file of files) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setMessage('Formato non supportato. Usa JPG, PNG, WebP, GIF, MP4, WebM o MOV.');
        event.target.value = '';
        return;
      }
      const max = file.type.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (file.size > max) {
        setMessage(file.type.startsWith('video/') ? 'Il video supera il limite massimo di 2 GB.' : `La foto ${file.name} supera il limite di 15 MB.`);
        event.target.value = '';
        return;
      }
    }
    previewItems.forEach((item) => URL.revokeObjectURL(item.url));
    const items = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPreviewItems(items);
    setSelectedFiles(files);
    setSelectedFile(files[0]);
    setPreview(items[0].url);
    setLinkUrl('');
    setMessage(files.length > 1 ? `${files.length} foto pronte per la pubblicazione.` : 'File pronto per la pubblicazione.');
  }

  async function uploadProfileAvatar(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) {
      setAvatarMessage('Non è stata selezionata nessuna foto. Riprova dalla galleria.');
      return;
    }
    if (!currentUser) {
      setAvatarMessage('Sessione non disponibile. Esci e accedi di nuovo a ScrollChat.');
      input.value = '';
      return;
    }
    if (uploadingAvatar) {
      setAvatarMessage('Un caricamento è già in corso. Attendi qualche secondo.');
      input.value = '';
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAvatarMessage('Formato non supportato (' + (file.type || 'non riconosciuto') + '). Seleziona una foto JPG, PNG o WebP.');
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarMessage('La foto supera il limite di 5 MB. Scegli un’immagine più leggera.');
      input.value = '';
      return;
    }
    setUploadingAvatar(true);
    setAvatarMessage('Foto selezionata: ' + file.name + '. Caricamento in corso…');
    const path = currentUser.id + '/avatars/' + crypto.randomUUID() + '.' + (file.name.split('.').pop()?.toLowerCase() || 'jpg');
    try {
      // Ensure the profile row exists before uploading. New/guest accounts may not
      // have saved their public profile yet; the old flow uploaded and then deleted
      // the image when this lookup returned no row.
      const { data: existing, error: readError } = await supabase
        .from('rs_scrollchat_profiles')
        .select('user_id')
        .eq('user_id', currentUser.id)
        .maybeSingle();
      if (readError) throw readError;
      if (!existing) {
        const requestedHandle = profile.handle.trim().replace(/^@/, '');
        const validHandle = /^[a-zA-Z0-9_]{3,24}$/.test(requestedHandle);
        const fallbackHandle = 'membro_' + currentUser.id.replace(/-/g, '').slice(0, 12);
        const metadataName = currentUser.user_metadata?.full_name || currentUser.user_metadata?.name || '';
        const displayName = (profile.display_name.trim() || String(metadataName).trim() || 'Membro ScrollChat').slice(0, 40);
        const { error: createError } = await supabase.from('rs_scrollchat_profiles').upsert({
          user_id: currentUser.id,
          handle: validHandle ? requestedHandle : fallbackHandle,
          display_name: displayName,
          bio: profile.bio.trim().slice(0, 160),
          avatar_url: null,
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' });
        if (createError) throw createError;
      }
      const { error: uploadError } = await supabase.storage
        .from('scrollchat-media')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage.from('scrollchat-media').getPublicUrl(path);
      const avatarUrl = publicData?.publicUrl;
      if (!avatarUrl) throw new Error('URL immagine non disponibile.');
      const { error: updateError } = await supabase
        .from('rs_scrollchat_profiles')
        .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
        .eq('user_id', currentUser.id);
      if (updateError) throw updateError;
      setProfile((previous) => ({ ...previous, avatar_url: avatarUrl }));
      setProfiles((previous) => ({ ...previous, [currentUser.id]: { ...previous[currentUser.id], user_id: currentUser.id, avatar_url: avatarUrl } }));
      setAvatarMessage('Foto profilo aggiornata correttamente.');
    } catch (error) {
      try { await supabase.storage.from('scrollchat-media').remove([path]); } catch {}
      setAvatarMessage(error?.message || 'Caricamento foto profilo non riuscito.');
    } finally {
      setUploadingAvatar(false);
      input.value = '';
    }
  }

  async function uploadProfileBackground(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (!currentUser) { setBackgroundMessage('Accedi per personalizzare lo sfondo.'); input.value = ''; return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setBackgroundMessage('Scegli un’immagine JPG, PNG o WebP.');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setBackgroundMessage('L’immagine supera il limite di 10 MB.');
      input.value = '';
      return;
    }
    setUploadingBackground(true);
    setBackgroundMessage('Caricamento dello sfondo…');
    const path = currentUser.id + '/profile-backgrounds/' + crypto.randomUUID() + '.' + (file.name.split('.').pop()?.toLowerCase() || 'jpg');
    try {
      const { error: uploadError } = await supabase.storage.from('scrollchat-media').upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage.from('scrollchat-media').getPublicUrl(path);
      const backgroundUrl = publicData?.publicUrl;
      if (!backgroundUrl) throw new Error('URL immagine non disponibile.');
      const { error: updateError } = await supabase.from('rs_scrollchat_profiles').update({ background_url: backgroundUrl, updated_at: new Date().toISOString() }).eq('user_id', currentUser.id);
      if (updateError) throw updateError;
      setProfile((previous) => ({ ...previous, background_url: backgroundUrl }));
      setProfiles((previous) => ({ ...previous, [currentUser.id]: { ...previous[currentUser.id], user_id: currentUser.id, background_url: backgroundUrl } }));
      setBackgroundMessage('Il tuo sfondo è stato aggiornato.');
    } catch (error) {
      try { await supabase.storage.from('scrollchat-media').remove([path]); } catch {}
      setBackgroundMessage(error?.message || 'Caricamento dello sfondo non riuscito.');
    } finally {
      setUploadingBackground(false);
      input.value = '';
    }
  }

  async function saveProfile() {
    if (!currentUser || savingProfile) return;
    setMessage('');
    const handle = profile.handle.trim().replace(/^@/, '');
    const displayName = profile.display_name.trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(handle)) {
      setMessage('Il nome utente deve contenere da 3 a 24 caratteri: solo lettere, numeri e trattino basso.');
      return;
    }
    if (!displayName || displayName.length > 40 || profile.bio.trim().length > 160) {
      setMessage('Controlla il nome pubblico (1-40 caratteri) e la biografia (massimo 160 caratteri).');
      return;
    }
    setSavingProfile(true);
    const payload = {
      user_id: currentUser.id,
      handle,
      display_name: displayName,
      bio: profile.bio.trim(),
      avatar_url: profile.avatar_url || null,
      background_url: profile.background_url || null,
      updated_at: new Date().toISOString()
    };
    try {
      const { error } = await supabase.from('rs_scrollchat_profiles').upsert(payload, { onConflict: 'user_id' });
      if (error) {
        setMessage(error.message || 'Salvataggio profilo non riuscito.');
        return;
      }
      setProfiles((prev) => ({ ...prev, [currentUser.id]: payload }));
      if (payload.avatar_url) {
        setActiveSection('feed');
        setTab('per-te');
        setMessage('Profilo salvato. Ecco i post di ScrollChat.');
      } else {
        setMessage('Profilo salvato. Aggiungi una foto per completare il profilo e aprire il feed.');
      }
    } catch (error) {
      setMessage(error?.message || 'Connessione non disponibile: profilo non salvato. Riprova.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function loadLiveRooms() {
    const { data, error } = await supabase.from('rs_scrollchat_live_rooms')
      .select('id,host_id,title,description,status,created_at,closed_at')
      .order('created_at', { ascending: false }).limit(30);
    if (error) { setMessage('Sale Live non disponibili: serve la nuova migrazione ScrollChat.'); return; }
    setLiveRooms(data || []);
  }

  async function prepareLiveRoom() {
    if (!currentUser) { setMessage('Accedi con SpaceSignals per preparare una sala Live.'); return; }
    const title = liveTitle.trim();
    const description = liveDescription.trim();
    if (title.length < 3 || title.length > 80 || description.length > 300) {
      setMessage('Il titolo deve avere 3–80 caratteri e la descrizione massimo 300.'); return;
    }
    setSavingLiveRoom(true);
    const { data, error } = await supabase.from('rs_scrollchat_live_rooms').insert({
      host_id: currentUser.id, title, description, status: 'scheduled'
    }).select('id,host_id,title,description,status,created_at,closed_at').single();
    setSavingLiveRoom(false);
    if (error) { setMessage('Non riesco a preparare la sala. Verifica che la migrazione Live sia stata applicata.'); return; }
    setLiveRooms((prev) => [data, ...prev]);
    setLiveTitle(''); setLiveDescription('');
    setMessage('Sala preparata. La trasmissione video sarà attivata quando sarà collegato il motore Live.');
  }

  async function closeLiveRoom(room) {
    if (!currentUser || room.host_id !== currentUser.id) return;
    const { error } = await supabase.from('rs_scrollchat_live_rooms').update({ status: 'closed', closed_at: new Date().toISOString() }).eq('id', room.id).eq('host_id', currentUser.id);
    if (error) { setMessage('Non riesco a chiudere la sala. Riprova.'); return; }
    setLiveRooms((prev) => prev.map((item) => item.id === room.id ? { ...item, status: 'closed', closed_at: new Date().toISOString() } : item));
    setMessage('Sala chiusa.');
  }

  async function loadNotifications() {
    if (!currentUser) { setMessage('Accedi con SpaceSignals per vedere le notifiche.'); return; }
    const { data, error } = await supabase.from('rs_scrollchat_notifications')
      .select('id,actor_id,kind,entity_id,created_at,read_at')
      .eq('user_id', currentUser.id).order('created_at', { ascending: false }).limit(50);
    if (error) { setMessage('Notifiche non disponibili: applica la migrazione ScrollChat aggiornata.'); return; }
    setNotifications(data || []);
    const actorIds = [...new Set((data || []).map((item) => item.actor_id).filter(Boolean))];
    if (actorIds.length) {
      const { data: actorProfiles } = await supabase.from('rs_scrollchat_profiles')
        .select('user_id,handle,display_name,avatar_url').in('user_id', actorIds);
      if (actorProfiles) setProfiles((prev) => ({ ...prev, ...Object.fromEntries(actorProfiles.map((item) => [item.user_id, item])) }));
    }
  }

  async function markAllNotificationsRead() {
    if (!currentUser || unreadNotificationCount === 0) return;
    const readAt = new Date().toISOString();
    const { error } = await supabase.from('rs_scrollchat_notifications')
      .update({ read_at: readAt }).eq('user_id', currentUser.id).is('read_at', null);
    if (error) { setMessage('Non sono riuscito ad aggiornare le notifiche. Riprova.'); return; }
    setNotifications((previous) => previous.map((item) => item.read_at ? item : { ...item, read_at: readAt }));
  }

  useEffect(() => {
    if (!currentUser?.id) {
      setNotifications([]);
      setNotificationsOpen(false);
      return undefined;
    }
    void loadNotifications();
    const channel = supabase.channel('scrollchat-notifications:' + currentUser.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_scrollchat_notifications', filter: 'user_id=eq.' + currentUser.id }, () => {
        void loadNotifications();
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [currentUser?.id]);

  async function reportPost(post) {
    if (!currentUser) { setMessage('Accedi per segnalare un contenuto.'); return; }
    const { error } = await supabase.from('rs_scrollchat_reports').insert({
      reporter_id: currentUser.id, target_user_id: post.user_id, post_id: post.id, reason: reportReason
    });
    setMessage(error ? 'Segnalazione non inviata: verifica l’aggiornamento database.' : 'Segnalazione inviata al team di moderazione.');
  }

  async function blockProfile(userId) {
    if (!currentUser) { setMessage('Accedi per bloccare un profilo.'); return; }
    if (userId === currentUser.id) return;
    const { error } = await supabase.from('rs_scrollchat_blocks').insert({ blocker_id: currentUser.id, blocked_id: userId });
    if (error && error.code !== '23505') { setMessage('Blocco non riuscito: verifica l’aggiornamento database.'); return; }
    setPosts((prev) => prev.filter((post) => post.user_id !== userId));
    setFollowedIds((prev) => prev.filter((id) => id !== userId));
    setMessage('Profilo bloccato. I suoi contenuti sono stati rimossi dal feed visualizzato.');
  }

  async function loadBlockedUsers() {
    if (!currentUser) { setMessage('Accedi per gestire gli utenti bloccati.'); return; }
    setLoadingBlockedUsers(true);
    const { data, error } = await supabase.from('rs_scrollchat_blocks')
      .select('blocked_id,created_at').eq('blocker_id', currentUser.id).order('created_at', { ascending: false });
    if (error) {
      setMessage('Elenco utenti bloccati non disponibile: verifica la migrazione privacy ScrollChat.');
      setLoadingBlockedUsers(false);
      return;
    }
    const ids = (data || []).map((item) => item.blocked_id);
    let profileRows = [];
    if (ids.length) {
      const result = await supabase.from('rs_scrollchat_profiles').select('user_id,handle,display_name,avatar_url').in('user_id', ids);
      if (!result.error) profileRows = result.data || [];
    }
    setBlockedUsers((data || []).map((item) => ({ ...item, profile: profileRows.find((row) => row.user_id === item.blocked_id) || null })));
    setLoadingBlockedUsers(false);
  }

  async function unblockProfile(userId) {
    if (!currentUser || !userId) return;
    const { error } = await supabase.from('rs_scrollchat_blocks').delete().eq('blocker_id', currentUser.id).eq('blocked_id', userId);
    if (error) { setMessage('Non sono riuscito a sbloccare il profilo. Riprova.'); return; }
    setBlockedUsers((previous) => previous.filter((item) => item.blocked_id !== userId));
    setMessage('Profilo sbloccato.');
  }

  async function loadDirectMessages() {
    if (!currentUser) { setMessage('Accedi con SpaceSignals per usare i messaggi.'); return; }
    const { data, error } = await supabase.from('rs_scrollchat_messages')
      .select('id,sender_id,recipient_id,body,created_at,edited_at,deleted_at')
      .or('sender_id.eq.' + currentUser.id + ',recipient_id.eq.' + currentUser.id)
      .order('created_at', { ascending: false }).limit(500);
    if (error) { setMessage('Messaggi non disponibili: applica prima l’aggiornamento database ScrollChat.'); return; }
    const ordered = [...(data || [])].reverse();
    setDirectMessages(ordered);
    const peerIds = [...new Set(ordered.map((item) => item.sender_id === currentUser.id ? item.recipient_id : item.sender_id))];
    if (peerIds.length) {
      const { data: peerProfiles } = await supabase.from('rs_scrollchat_profiles')
        .select('user_id,handle,display_name,avatar_url').in('user_id', peerIds);
      if (peerProfiles) setChatProfiles(Object.fromEntries(peerProfiles.map((item) => [item.user_id, item])));
    }
  }

  async function saveDirectMessageEdit(messageId) {
    const body = directMessageEditDraft.trim();
    if (!currentUser || !body || body.length > 2000) { setMessage('Il messaggio deve contenere da 1 a 2000 caratteri.'); return; }
    const { data, error } = await supabase.from('rs_scrollchat_messages').update({ body, edited_at: new Date().toISOString() }).eq('id', messageId).eq('sender_id', currentUser.id).is('deleted_at', null).select('id').maybeSingle();
    if (error || !data) { setMessage(error?.message || 'Modifica non riuscita.'); return; }
    setDirectMessageEditId(''); setDirectMessageEditDraft(''); setDirectMessageActionId('');
    await loadDirectMessages(); setMessage('Messaggio modificato.');
  }

  async function recallDirectMessage(messageId) {
    if (!currentUser || !window.confirm('Richiamare questo messaggio per tutti?')) return;
    const { data, error } = await supabase.from('rs_scrollchat_messages').update({ body: 'Messaggio eliminato', deleted_at: new Date().toISOString(), edited_at: null }).eq('id', messageId).eq('sender_id', currentUser.id).is('deleted_at', null).select('id').maybeSingle();
    if (error || !data) { setMessage(error?.message || 'Richiamo non riuscito.'); return; }
    setDirectMessageEditId(''); setDirectMessageEditDraft(''); setDirectMessageActionId('');
    await loadDirectMessages(); setMessage('Messaggio richiamato per tutti.');
  }

  async function sendDirectMessage() {
    if (!currentUser || sendingDirectMessage) { if (!currentUser) setMessage('Accedi con SpaceSignals per inviare messaggi.'); return; }
    const handle = messageRecipient.trim().replace(/^@/, '');
    const body = messageText.trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(handle) || !body || body.length > 2000) {
      setMessage('Inserisci un nome utente valido e un messaggio da 1 a 2000 caratteri.'); return;
    }
    setSendingDirectMessage(true);
    try {
      const { data: target, error: targetError } = await supabase.from('rs_scrollchat_profiles')
        .select('user_id,handle').ilike('handle', handle).maybeSingle();
      if (targetError || !target) { setMessage('Non trovo questo profilo. Controlla il nome utente.'); return; }
      if (target.user_id === currentUser.id) { setMessage('Non puoi inviare un messaggio a te stesso.'); return; }
      const { error } = await supabase.from('rs_scrollchat_messages').insert({
        sender_id: currentUser.id, recipient_id: target.user_id, body
      });
      if (error) { setMessage('Invio non riuscito. Verifica che la migrazione Messaggi sia stata applicata.'); return; }
      setMessageText('');
      setChatPeerId(target.user_id);
      setMessage('Messaggio inviato a @' + target.handle + '.');
      await loadDirectMessages();
    } catch (error) { setMessage(error?.message || 'Invio del messaggio non riuscito.'); }
    finally { setSendingDirectMessage(false); }
  }

  async function sharePost(post) {
    const shareUrl = typeof window !== 'undefined' ? window.location.origin + '/scrollchat' : '';
    const shareText = post.caption?.trim() || 'Guarda questo contenuto su ScrollChat by RiverSpend';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'ScrollChat by RiverSpend', text: shareText, url: shareUrl });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl + '\\n' + shareText);
        setMessage('Link di ScrollChat copiato: puoi condividerlo.');
      } else {
        setMessage('La condivisione non è supportata da questo browser.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') setMessage('Condivisione non riuscita: riprova.');
    }
  }

  async function searchUsers(query) {
    const clean = query.trim().replace(/^@/, '').replace(/[%_,()]/g, '');
    if (clean.length < 2) { setSearchResults([]); return; }
    const { data, error } = await supabase.from('rs_scrollchat_profiles')
      .select('user_id,handle,display_name,bio,avatar_url')
      .or('handle.ilike.%' + clean + '%,display_name.ilike.%' + clean + '%')
      .order('display_name', { ascending: true }).limit(20);
    if (!error) setSearchResults(data || []);
  }

  async function openPublicProfile(userId) {
    const known = profiles[userId] || searchResults.find((item) => item.user_id === userId) || chatProfiles[userId];
    const { data } = known?.handle ? { data: known } : await supabase.from('rs_scrollchat_profiles')
      .select('user_id,handle,display_name,bio,avatar_url,background_url').eq('user_id', userId).maybeSingle();
    if (!data) { setMessage('Profilo non trovato.'); return; }
    setSelectedProfile(data);
    setActiveSection('utente');
    const [{ count: followers }, { count: following }, { count: postCount }] = await Promise.all([
      supabase.from('rs_scrollchat_follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', userId),
      supabase.from('rs_scrollchat_follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', userId),
      supabase.from('rs_scrollchat_posts').select('id', { count: 'exact', head: true }).eq('user_id', userId)
    ]);
    setSelectedProfileStats({ followers: followers || 0, following: following || 0, posts: postCount || 0 });
  }

  const visiblePosts = posts.filter((post) => {
    const owner = profiles[post.user_id];
    const query = searchQuery.trim().toLocaleLowerCase('it');
    const matchesSearch = !query || [post.caption, owner?.display_name, owner?.handle]
      .some((value) => String(value || '').toLocaleLowerCase('it').includes(query));
    const isVideo = post.media_type === 'video' || ['video', 'youtube'].includes(getExternalMedia(post.media_url)?.kind);
    const matchesTab = tab === 'seguiti' ? followedIds.includes(post.user_id)
      : tab === 'reel' ? isVideo
      : tab === 'post' ? !isVideo
      : true;
    return matchesSearch && matchesTab;
  });

  async function toggleFollow(userId) {
    if (!currentUser) { setMessage('Accedi con SpaceSignals per seguire un profilo.'); return; }
    if (userId === currentUser.id) return;
    const isFollowing = followedIds.includes(userId);
    const result = isFollowing
      ? await supabase.from('rs_scrollchat_follows').delete().eq('follower_id', currentUser.id).eq('following_id', userId)
      : await supabase.from('rs_scrollchat_follows').insert({ follower_id: currentUser.id, following_id: userId });
    if (result.error && result.error.code !== '23505') { setMessage(result.error.message || 'Non riesco ad aggiornare i Seguiti.'); return; }
    setFollowedIds((prev) => isFollowing ? prev.filter((id) => id !== userId) : [...new Set([...prev, userId])]);
  }

  async function toggleLike(postId) {
    if (!currentUser) { setMessage('Accedi con SpaceSignals per mettere Mi piace.'); return; }
    const liked = likedIds.includes(postId);
    const result = liked
      ? await supabase.from('rs_scrollchat_likes').delete().eq('post_id', postId).eq('user_id', currentUser.id)
      : await supabase.from('rs_scrollchat_likes').insert({ post_id: postId, user_id: currentUser.id });
    if (result.error && result.error.code !== '23505') { setMessage(result.error.message || 'Non riesco a registrare la reazione.'); return; }
    const alreadyCounted = Boolean(result.error);
    setLikedIds((prev) => liked ? prev.filter((id) => id !== postId) : [...new Set([...prev, postId])]);
    if (!alreadyCounted) setLikeCounts((prev) => ({ ...prev, [postId]: Math.max(0, (prev[postId] || 0) + (liked ? -1 : 1)) }));
  }

  function toggleLocalCollection(postId, collection) {
    if (!currentUser) {
      setMessage('Accedi con SpaceSignals per salvare i contenuti.');
      return;
    }
    const isSaved = collection === 'saved';
    const current = isSaved ? savedPostIds : favoritePostIds;
    const setter = isSaved ? setSavedPostIds : setFavoritePostIds;
    const next = current.includes(postId) ? current.filter((id) => id !== postId) : [...current, postId];
    setter(next);
    try {
      window.localStorage.setItem('scrollchat:' + collection + ':' + currentUser.id, JSON.stringify(next));
      setMessage(isSaved
        ? (current.includes(postId) ? 'Contenuto rimosso dai salvati.' : 'Contenuto salvato su questo dispositivo.')
        : (current.includes(postId) ? 'Contenuto rimosso dai preferiti.' : 'Contenuto aggiunto ai preferiti su questo dispositivo.'));
    } catch {
      setter(current);
      setMessage('Non è stato possibile salvare la modifica su questo dispositivo.');
    }
  }

  async function copyPostLink(post) {
    const url = window.location.origin + '/scrollchat';
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link ScrollChat copiato. Puoi condividerlo con chi vuoi.');
    } catch {
      setMessage('Copia link non disponibile su questo browser.');
    }
  }

  async function addComment(postId) {
    if (!currentUser) { setMessage('Accedi con SpaceSignals per commentare.'); return; }
    const body = (commentDrafts[postId] || '').trim();
    if (!body) return;
    const { data, error } = await supabase.from('rs_scrollchat_comments')
      .insert({ post_id: postId, user_id: currentUser.id, body })
      .select('id,post_id,user_id,body,created_at').single();
    if (error) { setMessage(error.message || 'Commento non pubblicato.'); return; }
    setComments((prev) => ({ ...prev, [postId]: [...(prev[postId] || []), data] }));
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
  }

  async function deleteStory(story) {
    if (!currentUser || story.user_id !== currentUser.id || deletingStoryId) return;
    setDeletingStoryId(story.id);
    setMessage('');
    try {
      const { error: storageError } = await supabase.storage
        .from('scrollchat-stories').remove([story.media_path]);
      if (storageError) throw storageError;
      const { error: rowError } = await supabase.from('rs_scrollchat_stories')
        .delete().eq('id', story.id).eq('user_id', currentUser.id);
      if (rowError) {
        setMessage('File eliminato, ma non è stato possibile aggiornare la Storia. Riprova.');
        return;
      }
      setStories((previous) => previous.filter((item) => item.id !== story.id));
      setMessage('Storia eliminata.');
    } catch (error) {
      setMessage(error?.message || 'Non è stato possibile eliminare la Storia.');
    } finally {
      setDeletingStoryId(null);
    }
  }

  async function publishStory() {
    if (!selectedFile || publishing) return;
    if (selectedFile.type.startsWith('video/') && selectedFile.size > SUPABASE_VIDEO_MAX_BYTES) {
      setMessage('Per le Storie video il limite attuale è 50 MB. Per video più grandi usa un post ScrollChat con RiverCloud.');
      return;
    }
    setPublishing(true);
    setMessage('');
    try {
      let session;
      try {
        session = await getScrollChatSession();
      } catch (authError) {
        setMessage('Accesso condiviso non disponibile: ' + (authError?.message || 'accedi da SpaceSignals e riprova.'));
        return;
      }
      const user = session.user;
      const extension = selectedFile.name.split('.').pop()?.toLowerCase() || 'bin';
      const path = user.id + '/stories/' + crypto.randomUUID() + '.' + extension;
      const { error: uploadError } = await supabase.storage.from('scrollchat-stories')
        .upload(path, selectedFile, { contentType: selectedFile.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: insertError } = await supabase.from('rs_scrollchat_stories').insert({
        user_id: user.id,
        media_path: path,
        media_type: selectedFile.type.startsWith('video/') ? 'video' : 'image',
        caption: caption.trim()
      });
      if (insertError) {
        await supabase.storage.from('scrollchat-stories').remove([path]);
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
    const external = linkUrl.trim() ? getExternalMedia(linkUrl) : null;
    const filesToPublish = selectedFiles.length ? selectedFiles : (selectedFile ? [selectedFile] : []);
    if ((!filesToPublish.length && !external) || publishing) return;
    if (appendToPostId && (external || filesToPublish.some((file) => file.type.startsWith('video/')))) { setMessage('Puoi aggiungere solo foto a un Reel fotografico.'); return; }
    if (tab === 'storie' && !selectedFile) {
      setMessage('Per le Storie usa il caricamento di una foto o di un video dal telefono.');
      return;
    }
    if (linkUrl.trim() && !external) {
      setMessage('Inserisci un link HTTPS valido, senza credenziali nell’indirizzo.');
      return;
    }
    setPublishing(true);
    setMessage('');
    const uploadedPaths = [];
    try {
      let session;
      try {
        session = await getScrollChatSession();
      } catch (authError) {
        setMessage('Accesso condiviso non disponibile: ' + (authError?.message || 'accedi da SpaceSignals e riprova.'));
        return;
      }
      const user = session.user;
      let mediaType = external?.kind === 'youtube' ? 'link' : external?.kind || null;
      if (filesToPublish.length) {
        if (filesToPublish.length > 1 && filesToPublish.some((file) => file.type.startsWith('video/'))) throw new Error('Un post può contenere fino a 20 foto oppure un solo video.');
        for (const file of filesToPublish) {
        const extension = file.name.split('.').pop()?.toLowerCase() || 'bin';
        let uploadedPath = null;
        if (file.type.startsWith('video/')) {
          if (!session.access_token) throw new Error('Sessione non valida: accedi di nuovo.');
          if (file.size <= SUPABASE_VIDEO_MAX_BYTES) {
            // Use resumable TUS upload for ordinary videos: it works without RiverCloud
            // and safely resumes interrupted mobile transfers within the current Storage cap.
            const target = getScrollChatVideoUploadTarget(file, user.id);
            await uploadScrollChatVideoTus(file, target.objectPath, session.access_token, setUploadProgress);
            window.localStorage.removeItem(target.resumeKey);
            uploadedPath = target.objectPath;
          } else {
            // Larger videos require the separately configured RiverCloud multipart service.
            uploadedPath = await uploadScrollChatVideoRiverCloud(file, session.access_token, setUploadProgress);
          }
        } else {
          uploadedPath = user.id + '/' + crypto.randomUUID() + '.' + extension;
          const { error: uploadError } = await supabase.storage.from('scrollchat-media').upload(uploadedPath, file, { contentType: file.type, upsert: false });
          if (uploadError) throw uploadError;
        }
        uploadedPaths.push(uploadedPath);
        mediaType = file.type.startsWith('video/') ? 'video' : 'image';
        }
      }
      if (appendToPostId) {
        const target = posts.find((post) => post.id === appendToPostId && post.user_id === user.id && post.media_type === 'image');
        if (!target) throw new Error('Il Reel selezionato non è più disponibile. Ricarica il feed.');
        const existingPaths = Array.isArray(target.media_paths) && target.media_paths.length ? target.media_paths : (target.media_path ? [target.media_path] : []);
        if (!uploadedPaths.length || existingPaths.length + uploadedPaths.length > MAX_POST_IMAGES) throw new Error('Il Reel può contenere al massimo 20 foto.');
        const mergedPaths = [...existingPaths, ...uploadedPaths];
        const { error: appendError } = await supabase.from('rs_scrollchat_posts').update({ media_paths: mergedPaths }).eq('id', target.id).eq('user_id', user.id);
        if (appendError) throw appendError;
      } else {
      const { error: insertError } = await supabase.from('rs_scrollchat_posts').insert({
        user_id: user.id,
        media_path: uploadedPaths[0] || null,
        media_paths: uploadedPaths,
        media_url: external?.href || null,
        media_type: mediaType,
        caption: caption.trim()
      });
      if (insertError) {
        const removable = uploadedPaths.filter((path) => !path.startsWith(`users/${user.id}/videos/`));
        if (removable.length) await supabase.storage.from('scrollchat-media').remove(removable);
        throw insertError;
      }
      }
      setPreview('');
      previewItems.forEach((item) => URL.revokeObjectURL(item.url));
      setPreviewItems([]);
      setSelectedFiles([]);
      setSelectedFile(null);
      setLinkUrl('');
      setCaption('');
      setAppendToPostId('');
      if (fileRef.current) fileRef.current.value = '';
      setMessage(appendToPostId ? 'Foto aggiunte al Reel esistente.' : 'Contenuto pubblicato nel feed ScrollChat.');
      await loadFeed();
    } catch (error) {
      const removable = uploadedPaths.filter((path) => !path.startsWith(`users/${(currentUser?.id || '')}/videos/`));
      if (removable.length) await supabase.storage.from('scrollchat-media').remove(removable);
      setMessage(error?.message || 'Pubblicazione non riuscita. Verifica la connessione e riprova.');
    } finally {
      setPublishing(false);
    }
  }

  async function deletePost(post) {
    if (!currentUser || post?.user_id !== currentUser.id || deletingPostId) return;
    if (confirmDeletePostId !== post.id) {
      setConfirmDeletePostId(post.id);
      return;
    }
    setDeletingPostId(post.id);
    setMessage('');
    try {
      const { error: rowError } = await supabase.from('rs_scrollchat_posts')
        .delete().eq('id', post.id).eq('user_id', currentUser.id);
      if (rowError) throw rowError;
      setPosts((previous) => previous.filter((item) => item.id !== post.id));
      setConfirmDeletePostId(null);
      if (post.media_paths?.length || (post.media_path && !post.media_path.startsWith(`users/${post.user_id}/videos/`))) {
        const pathsToRemove = (post.media_paths?.length ? post.media_paths : [post.media_path]).filter((path) => path && !path.startsWith(`users/${post.user_id}/videos/`));
        const { error: storageError } = await supabase.storage.from('scrollchat-media').remove(pathsToRemove);
        if (storageError) {
          console.warn('ScrollChat media cleanup:', storageError.message);
          setMessage('Post eliminato. Il file multimediale non è stato rimosso automaticamente.');
        } else {
          setMessage('Post eliminato.');
        }
      } else if (post.media_path) {
        setMessage('Post eliminato dal feed. Il file RiverCloud resta da pulire dal servizio di archiviazione.');
      } else {
        setMessage('Post eliminato.');
      }
    } catch (error) {
      setMessage(error?.message || 'Non è stato possibile eliminare il post.');
    } finally {
      setDeletingPostId(null);
    }
  }

  const renderPostCard = (post) => {
    const owner = profiles[post.user_id];
    const ownerName = owner?.display_name || 'Membro ScrollChat';
    const ownerHandle = owner?.handle ? '@' + owner.handle : 'profilo non configurato';
    const externalMedia = post.media_url ? getExternalMedia(post.media_url) : null;
    const isVideoPost = post.media_type === 'video' || externalMedia?.kind === 'video' || externalMedia?.kind === 'youtube';
    return <article key={post.id} data-scrollchat-post={post.id} className={`relative overflow-hidden rounded-3xl border border-white/10 bg-[#12364b] ${isVideoPost ? 'snap-start' : ''}`}>
      {!isVideoPost && <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-violet-300/50 bg-slate-800 text-sm font-bold text-white">{owner?.avatar_url ? <img src={owner.avatar_url} alt={"Foto profilo di " + ownerName} className="h-full w-full object-cover" /> : ownerName.trim().charAt(0).toUpperCase()}</div>
        <button type="button" onClick={() => openPublicProfile(post.user_id)} className="min-w-0 text-left"><span className="block truncate text-sm font-bold">{ownerName}</span><span className="block truncate text-xs text-slate-400">{ownerHandle}</span></button>
        {currentUser && currentUser.id !== post.user_id && <button type="button" onClick={() => toggleFollow(post.user_id)} className="ml-auto shrink-0 rounded-full border border-cyan-300/40 px-3 py-1.5 text-xs font-bold text-cyan-100">{followedIds.includes(post.user_id) ? 'Seguito ✓' : 'Segui'}</button>}
      </div>}

      {post.media_path ? (post.media_type === 'video' ? <video src={post.mediaUrl} controls playsInline preload="metadata" className="aspect-[9/16] max-h-[76dvh] w-full bg-black object-contain" /> : (post.mediaUrls?.length > 1 ? <div className="relative"><div className="flex snap-x snap-mandatory overflow-x-auto"><div className="flex w-full shrink-0 snap-center">{post.mediaUrls.map((url, index) => <img key={url} src={url} alt={`${post.caption || 'Foto ScrollChat'} ${index + 1}`} loading="lazy" className="max-h-[70vh] w-full shrink-0 snap-center bg-black object-contain" />)}</div></div><div className="absolute bottom-3 right-3 rounded-full bg-black/70 px-3 py-1 text-xs font-bold">{post.mediaUrls.length} foto</div></div> : <img src={post.mediaUrl} alt={post.caption || 'Contenuto ScrollChat'} loading="lazy" className="max-h-[70vh] w-full bg-black object-contain" />)) : externalMedia?.kind === 'youtube' ? <iframe src={externalMedia.embedUrl} title="Video YouTube condiviso su ScrollChat" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen className="aspect-[9/16] max-h-[76dvh] w-full bg-black" /> : externalMedia?.kind === 'image' ? <img src={externalMedia.href} alt={post.caption || 'Foto condivisa su ScrollChat'} loading="lazy" referrerPolicy="no-referrer" className="max-h-[70vh] w-full bg-black object-contain" /> : externalMedia?.kind === 'video' ? <video src={externalMedia.href} controls playsInline preload="metadata" className="aspect-[9/16] max-h-[76dvh] w-full bg-black object-contain" /> : <LinkPreviewCard url={post.media_url} caption={post.caption} compact />}
      {isVideoPost && post.caption && <div className="pointer-events-none absolute bottom-4 left-4 right-20 z-10 rounded-xl bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 pb-3 pt-8 text-white"><p className="whitespace-pre-wrap text-sm leading-5">{post.caption}</p></div>}
      {currentUser?.id === post.user_id && post.media_type === 'image' && (post.media_paths?.length || post.media_path) && <button type="button" onClick={() => { setAppendToPostId(post.id); setComposerOpen(true); setActiveSection('feed'); setTab('per-te'); setMessage('Seleziona altre foto da aggiungere a questo Reel.'); }} className="absolute right-3 top-3 z-20 rounded-full border border-violet-200/50 bg-slate-950/85 px-3 py-2 text-xs font-bold text-violet-100 shadow-lg">＋ Aggiungi foto al Reel</button>}
      {currentUser && currentUser.id !== post.user_id && owner?.handle && <button type="button" onClick={() => { setMessageRecipient(owner.handle); setMessageText(''); toggleActiveSection('messaggi'); loadDirectMessages(); }} className="absolute left-3 top-3 z-20 rounded-full border border-cyan-200/40 bg-slate-950/80 px-3 py-2 text-xs font-bold text-cyan-100 shadow-lg">✉ Scrivi a @{owner.handle}</button>}
      {isVideoPost && <div className="pointer-events-none absolute inset-x-0 top-[38%] z-20 flex items-center justify-between px-2">
        <div className="pointer-events-auto flex flex-col items-center gap-3">
          <button type="button" onClick={() => sharePost(post)} aria-label="Invia contenuto" title="Invia" className="grid h-12 w-12 place-items-center rounded-2xl border border-amber-300/40 bg-[#17445b]/95 text-2xl text-amber-100 shadow-lg backdrop-blur">➤</button>
          <button type="button" onClick={() => toggleLocalCollection(post.id, 'saved')} aria-label="Salva contenuto" title="Salva" className="grid h-12 w-12 place-items-center rounded-2xl border border-amber-300/40 bg-[#17445b]/95 text-2xl text-amber-100 shadow-lg backdrop-blur">{savedPostIds.includes(post.id) ? '🔖' : '♧'}</button>
          <button type="button" onClick={() => toggleLocalCollection(post.id, 'favorites')} aria-label="Aggiungi ai preferiti" title="Preferiti" className="grid h-12 w-12 place-items-center rounded-2xl border border-amber-300/40 bg-[#17445b]/95 text-2xl text-amber-100 shadow-lg backdrop-blur">{favoritePostIds.includes(post.id) ? '★' : '☆'}</button>
        </div>
        <div className="pointer-events-auto flex flex-col items-center gap-3">
          <button type="button" onClick={() => toggleLike(post.id)} aria-label="Mi piace" title="Mi piace" className="flex h-12 w-12 flex-col items-center justify-center rounded-2xl border border-cyan-300/40 bg-[#17445b]/95 text-2xl text-cyan-100 shadow-lg backdrop-blur"><span>{likedIds.includes(post.id) ? '♥' : '♡'}</span><span className="text-[9px] font-bold">{likeCounts[post.id] || 0}</span></button>
          <button type="button" onClick={() => document.getElementById('scrollchat-comment-' + post.id)?.focus()} aria-label="Commenta" title="Commenta" className="grid h-12 w-12 place-items-center rounded-2xl border border-cyan-300/40 bg-[#17445b]/95 text-2xl text-cyan-100 shadow-lg backdrop-blur">💬</button>
          <button type="button" onClick={() => copyPostLink(post)} aria-label="Condividi link" title="Condividi" className="grid h-10 w-10 place-items-center rounded-2xl border border-cyan-300/30 bg-[#17445b]/90 text-lg text-cyan-200 shadow-lg backdrop-blur">↗</button>
        </div>
      </div>}
      {post.media_path && post.media_type === 'video' && <div className="px-4 pb-3"><button type="button" onClick={async () => { try { if (post.mediaProvider === 'rivercloud') { const session = await getScrollChatSession(); const signed = await callRiverCloud('read-url', { postId: post.id }, session.access_token); if (!signed.url) throw new Error('Link non disponibile'); window.location.assign(signed.url); } else { const { data, error } = await supabase.storage.from('scrollchat-media').createSignedUrl(post.media_path, 60, { download: true }); if (error || !data?.signedUrl) throw error || new Error('Link non disponibile'); window.location.assign(data.signedUrl); } } catch { setMessage('Download non disponibile. Riprova.'); } }} className="rounded-full border border-cyan-300/30 px-4 py-2 text-sm font-bold text-cyan-100">⬇ Scarica con RiverTurbo</button></div>}
      {post.caption && !isVideoPost && <div className="px-4 py-3"><p className="whitespace-pre-wrap text-sm">{post.caption}</p><TranslateOnTap text={post.caption} language={rsLanguage} /></div>}
      <div className="border-t border-white/10 px-4 py-3">
        {currentUser && currentUser.id !== post.user_id && <div className="mb-2 flex flex-wrap gap-3 text-xs"><button type="button" onClick={() => reportPost(post)} className="text-amber-200">Segnala</button><a href="https://www.riverspend.com/diritti-autore#segnala" target="_blank" rel="noreferrer" className="font-bold text-amber-100 underline">🚩 Segnala ©️ copyright</a><button type="button" onClick={() => blockProfile(post.user_id)} className="text-rose-200">Blocca profilo</button></div>}
        {currentUser?.id === post.user_id && <div className="mb-3 flex justify-end gap-2">{confirmDeletePostId === post.id ? <><button type="button" onClick={() => setConfirmDeletePostId(null)} className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-bold text-slate-200">Annulla</button><button type="button" disabled={deletingPostId === post.id} onClick={() => deletePost(post)} className="rounded-full border border-rose-300/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-100 disabled:opacity-50">{deletingPostId === post.id ? 'Elimino…' : 'Conferma eliminazione'}</button></> : <button type="button" disabled={deletingPostId === post.id} onClick={() => setConfirmDeletePostId(post.id)} className="rounded-full border border-rose-300/30 px-3 py-1.5 text-xs font-bold text-rose-200 disabled:opacity-50">Elimina post</button>}</div>}
        <div className="flex flex-wrap items-center gap-4">
          <button onClick={() => toggleLike(post.id)} className="text-sm font-bold text-pink-200">{likedIds.includes(post.id) ? '♥ '+t('like') : '♡ '+t('like')} · {likeCounts[post.id] || 0}</button>
          <button type="button" onClick={() => sharePost(post)} className="text-sm font-semibold text-cyan-200">➤ Condividi</button>
        </div>
        <div className="mt-3 space-y-2">{(comments[post.id] || []).map((comment) => <p key={comment.id} className="text-xs text-slate-300"><span className="font-bold">{profiles[comment.user_id]?.display_name || 'Membro'}:</span> {comment.body}</p>)}</div>
        <div className="mt-3 flex gap-2"><input aria-label="Scrivi un commento" id={'scrollchat-comment-' + post.id} value={commentDrafts[post.id] || ''} onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value.slice(0,500) }))} maxLength={500} placeholder="Aggiungi un commento…" className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/20 p-2 text-xs text-white" /><button onClick={() => addComment(post.id)} className="rounded-xl bg-violet-600 px-3 text-xs font-bold">Invia</button></div>
      </div>
    </article>;
  };

  return (
    <>
      <Head>
        <title>ScrollChat by RiverSpend</title>
        <meta name="description" content="Video brevi, storie e community RiverSpend." />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#090d24" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="ScrollChat" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <link rel="apple-touch-icon" href="/icons/scrollchat-official.svg?v=20261217" />
      </Head>
      <main className="scrollchat-mobile-shell min-h-screen bg-[#0b2940] text-white">
        <RiverSpendEventTheme />
        <div className="mx-auto grid w-full max-w-[520px] grid-cols-[auto_1fr_auto] items-center gap-2 border-b border-cyan-300/25 bg-gradient-to-r from-[#0b3550] via-[#126080] to-[#08758a] px-3 py-2">
          {activeSection === 'profilo' ? <button type="button" onClick={() => toggleActiveSection('feed')} aria-label="Torna alla Home" className="grid h-9 w-9 place-items-center rounded-full border border-amber-300/50 text-2xl text-amber-200">‹</button> : <button type="button" onClick={shareScrollChatApp} aria-label="Condividi l'app con i tuoi amici" className="justify-self-start whitespace-nowrap rounded-full border border-amber-300/50 bg-transparent px-2 py-1.5 text-[10px] font-semibold text-amber-200">↗ Condividi</button>}
          <div className="justify-self-end pr-1 text-right"><span className="inline-flex items-center rounded-xl border-2 border-amber-300 bg-[#0b3b56] px-3 py-1 text-2xl font-black tracking-tight text-white shadow-[0_0_14px_rgba(251,191,36,0.28)] sm:text-3xl"><span className="text-cyan-200">Scroll</span><span className="text-sky-400">Chat</span></span><span className="ml-1 text-[10px] font-semibold text-slate-400">APP</span></div>
          <RiverSpendLanguageSelector compact /><button type="button" onClick={installScrollChat} aria-label="⬇ Installa ScrollChat" disabled={isInstalled} className="justify-self-end whitespace-nowrap rounded-full border border-amber-300/50 bg-transparent px-2 py-1.5 text-[10px] font-semibold text-amber-200 disabled:cursor-default disabled:text-emerald-300">
            {isInstalled ? '✓ Installata' : '↓ Installa'}
          </button>
          {installStatus && <p role="status" aria-live="polite" className="col-span-3 w-full text-xs leading-5 text-cyan-100">{installStatus}</p>}
        </div>
        {activeSection !== 'profilo' && <header className="scrollchat-mobile-header sticky top-0 z-40 border-b border-white/10 bg-[#0b3047]/95 px-4 py-3 shadow-[0_8px_30px_rgba(0,190,220,0.10)] backdrop-blur-xl">
          <div className="mx-auto flex max-w-[520px] items-center gap-3">
            <button type="button" onClick={() => setTab(current => current === 'seguiti' ? 'per-te' : 'seguiti')} aria-label="Cambia feed" className="flex shrink-0 items-center gap-1 text-base font-extrabold tracking-tight text-white">Per te <span className="text-xs text-slate-300">⌄</span></button>
            <nav aria-label="Filtri del feed" className="flex min-w-0 flex-1 items-center justify-center gap-5 text-[13px] font-bold">
              <button type="button" onClick={() => setTab('post')} className={tab === 'post' || tab === 'per-te' ? 'border-b-2 border-white pb-1 text-white' : 'pb-1 text-slate-500'}>Post</button>
              <button type="button" onClick={() => setTab('reel')} className={tab === 'reel' ? 'border-b-2 border-white pb-1 text-white' : 'pb-1 text-slate-500'}>Reel</button>
              <button type="button" onClick={() => setTab('seguiti')} className={tab === 'seguiti' ? 'border-b-2 border-white pb-1 text-white' : 'pb-1 text-slate-500'}>Seguiti</button>
            </nav>
            <div className="relative shrink-0">
              <button type="button" onClick={() => setNotificationsOpen((open) => !open)} aria-label={unreadNotificationCount ? `Notifiche, ${unreadNotificationCount} non lette` : 'Notifiche'} aria-expanded={notificationsOpen} className="relative grid h-9 w-9 place-items-center rounded-full text-[25px] leading-none text-white">♧
                {unreadNotificationCount > 0 && <span aria-label={`${unreadNotificationCount} notifiche non lette`} className="absolute -right-1 -top-1 grid min-h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-[#06172b] bg-red-600 px-1 text-[10px] font-black leading-none text-white">{unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}</span>}
              </button>
              {notificationsOpen && <div role="dialog" aria-label="Menu notifiche" className="absolute right-0 top-11 z-50 w-[min(88vw,340px)] overflow-hidden rounded-2xl border border-amber-300/30 bg-[#16445a] text-left shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3"><h2 className="text-sm font-extrabold">Notifiche</h2><button type="button" onClick={() => setNotificationsOpen(false)} aria-label="Chiudi notifiche" className="text-xl text-slate-300">×</button></div>
                <div className="max-h-[55vh] space-y-1 overflow-y-auto p-2">
                  {notifications.length ? notifications.slice(0, 20).map((item) => <div key={item.id} className={`rounded-xl px-3 py-2 ${item.read_at ? 'bg-white/[.03]' : 'bg-amber-300/[.09]'}`}><div className="flex items-start gap-2"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-red-500" style={{ opacity: item.read_at ? 0 : 1 }} /><div className="min-w-0 flex-1"><p className="text-xs font-bold">{(profiles[item.actor_id]?.display_name || 'Un membro') + (item.kind === 'like' ? ' ha messo Mi piace al tuo post ❤️' : item.kind === 'follow' ? ' ha iniziato a seguirti 👥' : item.kind === 'comment' ? ' ha commentato il tuo post 💬' : item.kind === 'message' ? ' ti ha scritto in chat ✉️' : ': attività ScrollChat')}</p><p className="mt-1 text-[10px] text-slate-400">{formatDate(item.created_at)}</p></div></div></div>) : <p className="px-3 py-5 text-center text-xs text-slate-400">Nessuna notifica al momento.</p>}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-white/10 p-3"><button type="button" onClick={markAllNotificationsRead} disabled={!unreadNotificationCount} className="rounded-full border border-amber-300/30 px-3 py-2 text-[11px] font-bold text-amber-100 disabled:opacity-40">Segna tutte come lette</button><button type="button" onClick={() => { setNotificationsOpen(false); toggleActiveSection('notifiche'); }} className="rounded-full bg-amber-300 px-3 py-2 text-[11px] font-extrabold text-slate-950">Apri elenco</button></div>
              </div>}
            </div>
          </div>
        </header>}
        <section className="scrollchat-mobile-content mx-auto max-w-[520px] px-3 pb-28 pt-3">
          {!currentUser && <div className="mb-3 rounded-2xl border border-cyan-200/20 bg-cyan-300/10 p-3 text-sm text-cyan-50">Accedi con SpaceSignals per pubblicare e interagire. <Link href="/riverspace-signals" className="ml-1 font-bold underline">Accedi</Link></div>}
          {activeSection !== 'profilo' && <section aria-label="Reel e storie recenti" className="mb-4 flex gap-4 overflow-x-auto py-2">
            <button type="button" onClick={() => { setComposerOpen((open) => !open); setTab('storie'); if (!composerOpen) fileRef.current?.click(); }} className="flex w-16 shrink-0 flex-col items-center gap-1">
              <span className="grid h-16 w-16 place-items-center rounded-2xl border-2 border-dashed border-amber-300/60 bg-[#101a2d] text-3xl text-amber-200">＋</span>
              <span className="w-full truncate text-center text-[11px] text-slate-300">La tua storia</span>
            </button>
            {stories.map((story) => <button key={story.id} type="button" onClick={() => setTab('storie')} className="flex w-16 shrink-0 flex-col items-center gap-1">
              <span className="h-16 w-16 overflow-hidden rounded-2xl border border-cyan-300/35 bg-[#17435a] shadow-md">{story.media_type === 'video' ? <video src={story.mediaUrl} muted playsInline className="h-full w-full object-cover" /> : <img src={story.mediaUrl} alt="" className="h-full w-full object-cover" />}</span>
              <span className="w-full truncate text-center text-[11px] text-slate-300">Reel</span>
            </button>)}
          </section>}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" multiple className="hidden" onChange={chooseMedia} />
          {activeSection !== 'profilo' && composerOpen && <section className="mb-4 rounded-2xl border border-violet-300/20 bg-[#17435a] p-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Crea contenuto</h2><button type="button" onClick={()=>setComposerOpen(false)} aria-label="Chiudi creazione" className="text-xl text-slate-300">×</button></div>
            <button type="button" onClick={()=>fileRef.current?.click()} className="w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-bold">Scegli foto o video</button>
            <label htmlFor="scrollchat-external-link" className="mt-3 block text-xs font-semibold text-cyan-100">Oppure incolla un link HTTPS</label>
            <input id="scrollchat-external-link" type="url" inputMode="url" maxLength={2048} value={linkUrl} onChange={(event) => { setLinkUrl(event.target.value.slice(0,2048)); if (event.target.value.trim()) { setSelectedFile(null); setSelectedFiles([]); previewItems.forEach((item) => URL.revokeObjectURL(item.url)); setPreviewItems([]); if (preview) URL.revokeObjectURL(preview); setPreview(''); if (fileRef.current) fileRef.current.value = ''; } }} placeholder="https://…" className="mt-2 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white placeholder:text-slate-400" />
          </section>}
          {currentUser && activeSection === 'profilo' && <section className="mt-1 min-h-[calc(100vh-150px)] rounded-2xl border border-amber-300/20 bg-[#10344a] bg-cover bg-center p-4 shadow-[0_0_24px_rgba(250,204,21,0.08)]" style={profile.background_url ? { backgroundImage: 'linear-gradient(rgba(3,10,22,.58), rgba(3,10,22,.78)), url("' + profile.background_url + '")' } : undefined}>
            <h2 className="text-sm font-extrabold">Il tuo profilo ScrollChat</h2>
            <div className="mt-3">
              <button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" className="flex w-full items-center justify-between rounded-2xl border border-amber-300/45 bg-[#16445a] px-4 py-4 text-left text-sm font-extrabold text-amber-100 shadow-[0_0_18px_rgba(250,204,21,0.08)]">
                <span className="flex items-center gap-3"><span className="text-2xl text-amber-300">☰</span><span><span className="block">Menu</span><span className="mt-0.5 block text-[11px] font-medium text-slate-400">Account, attività e impostazioni</span></span></span><span className="text-xl text-amber-200">›</span>
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-amber-300 bg-slate-800 text-xl font-bold">{profile.avatar_url ? <img src={profile.avatar_url} alt="Foto profilo" className="h-full w-full object-cover" /> : (profile.display_name || profile.handle || 'P').trim().charAt(0).toUpperCase()}</div>
              <div className="min-w-0 flex-1"><input ref={avatarFileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadProfileAvatar} className="sr-only" aria-label="Carica foto profilo" /><button type="button" onClick={() => avatarFileRef.current?.click()} disabled={uploadingAvatar} className="rounded-full border border-amber-300/50 px-4 py-2 text-xs font-bold">{uploadingAvatar ? 'Caricamento…' : profile.avatar_url ? 'Cambia foto profilo' : 'Carica foto profilo'}</button><p className="mt-1 text-[11px] text-slate-400">JPG, PNG o WebP · massimo 5 MB</p>{avatarMessage && <p role="status" aria-live="polite" className="mt-2 break-words text-xs text-cyan-200">{avatarMessage}</p>}</div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input aria-label="Nome pubblico" value={profile.display_name} onChange={(e) => setProfile((p) => ({ ...p, display_name: e.target.value.slice(0,40) }))} placeholder="Nome pubblico" maxLength={40} className="rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" />
              <input aria-label="Nome utente" value={profile.handle} onChange={(e) => setProfile((p) => ({ ...p, handle: e.target.value.replace(/[^a-zA-Z0-9_]/g,'').slice(0,24) }))} placeholder="nome_utente (3-24)" maxLength={24} className="rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" />
            </div>
            <textarea aria-label="Biografia" value={profile.bio} onChange={(e) => setProfile((p) => ({ ...p, bio: e.target.value.slice(0,160) }))} maxLength={160} rows={2} placeholder="Una breve descrizione..." className="mt-2 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" />
            <div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs text-slate-400">La tua scheda è pubblica</span><button onClick={saveProfile} disabled={savingProfile || !profile.handle.trim() || !profile.display_name.trim()} className="rounded-full bg-amber-300 text-slate-950 px-4 py-2 text-xs font-bold disabled:opacity-50">{savingProfile ? 'Salvo…' : 'Salva profilo'}</button></div>
            <button type="button" onClick={() => setShowSponsPanel((open) => !open)} aria-expanded={showSponsPanel} className="mt-4 w-full rounded-xl border border-amber-300/40 bg-gradient-to-r from-amber-500/15 to-cyan-500/10 px-4 py-3 text-left">
              <span className="block text-sm font-extrabold text-amber-200">★ Fai crescere il tuo profilo · RS Spons</span>
              <span className="mt-1 block text-xs text-slate-300">Dai più visibilità ai tuoi post: scegli quanto investire e per quanto tempo.</span>
            </button>
            {showSponsPanel && <div className="mt-3 rounded-xl border border-amber-300/20 bg-black/20 p-4">
              <h3 className="font-bold text-amber-100">Promuovi un post</h3>
              <p className="mt-2 text-sm leading-6 text-slate-300">Scegli un post, imposta un piccolo budget e decidi per quanti giorni vuoi promuoverlo.</p>
              <div className="mt-3 space-y-3">
                <label className="block text-xs font-semibold text-slate-300">1. Scegli il post
                  <select value={sponsPostId} onChange={(event) => { setSponsPostId(event.target.value); setSponsDraftReady(false); }} className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm text-white">
                    <option value="">Seleziona un tuo post</option>
                    {posts.filter((post) => post.user_id === currentUser.id).map((post) => <option key={post.id} value={post.id}>{post.caption?.trim() || (post.media_type === 'video' ? 'Video senza didascalia' : 'Foto senza didascalia')}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-semibold text-slate-300">Budget
                    <select value={sponsBudget} onChange={(event) => { setSponsBudget(event.target.value); setSponsDraftReady(false); }} className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm text-white">
                      <option value="5">5 €</option><option value="15">15 €</option><option value="30">30 €</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-300">Durata della promozione
                    <select value={sponsDays} onChange={(event) => { setSponsDays(event.target.value); setSponsDraftReady(false); }} className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm text-white">
                      <option value="1">1 giorno</option><option value="3">3 giorni</option><option value="7">7 giorni</option>
                    </select>
                  </label>
                </div>
                <label className="block text-xs font-semibold text-slate-300">A chi vuoi arrivare?
                  <select value={sponsAudience} onChange={(event) => { setSponsAudience(event.target.value); setSponsDraftReady(false); }} className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-sm text-white">
                    <option value="automatico">Consigliato da River AI (automatico)</option>
                    <option value="moda">Moda e lifestyle</option>
                    <option value="tecnologia">Tecnologia e innovazione</option>
                    <option value="gaming">Gaming e intrattenimento</option>
                    <option value="sport">Sport e benessere</option>
                    <option value="arte">Arte e creatività</option>
                    <option value="food">Cucina e food</option>
                    <option value="viaggi">Viaggi e tempo libero</option>
                  </select>
                </label>
                <button type="button" disabled={!selectedSponsPost} onClick={() => setSponsDraftReady(true)} className="w-full rounded-full bg-amber-400 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-40">Continua · Riepilogo promozione</button>
                {sponsDraftReady && selectedSponsPost && <div role="status" className="space-y-2 rounded-xl border border-amber-300/20 bg-amber-400/10 p-3 text-sm text-amber-100">
                  <div className="font-extrabold">La tua promozione</div>
                  {selectedSponsPost.media_type === 'video'
                    ? <video src={selectedSponsPost.mediaUrl} controls playsInline preload="metadata" aria-label="Anteprima del video da promuovere" className="max-h-56 w-full rounded-xl bg-black object-contain" />
                    : <img src={selectedSponsPost.mediaUrl} alt="Anteprima della foto da promuovere" loading="lazy" className="max-h-56 w-full rounded-xl bg-black object-contain" />}
                  <p><strong>Contenuto:</strong> {selectedSponsPost.media_type === 'video' ? 'Video' : 'Foto'} · {selectedSponsPost.caption?.trim() || 'Senza didascalia'}</p>
                  <p><strong>Budget:</strong> {Number(sponsBudget).toFixed(2).replace('.', ',')} €</p>
                  <p><strong>Durata:</strong> {sponsDays} {sponsDays === '1' ? 'giorno' : 'giorni'}</p>
                  <p><strong>Pubblico:</strong> {SPONS_AUDIENCE_LABELS[sponsAudience] || SPONS_AUDIENCE_LABELS.automatico}</p>
                  <p className="text-xs text-amber-200">Riepilogo dimostrativo: non è stato effettuato alcun pagamento e la promozione non è ancora attiva.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setSponsDraftReady(false)} className="rounded-full border border-amber-200/30 px-3 py-2 text-xs font-bold text-amber-100">Modifica bozza</button>
                    <button type="button" onClick={() => { setSponsDraftReady(false); setSponsPostId(''); setSponsBudget('5'); setSponsDays('3'); setSponsAudience('automatico'); }} className="rounded-full border border-amber-200/30 px-3 py-2 text-xs font-bold text-amber-100">Annulla bozza</button>
                  </div>
                </div>}
              </div>
              <p className="mt-3 rounded-lg bg-white/5 p-3 text-xs text-slate-300">RS Spons è in preparazione: pagamento e pubblicazione delle promozioni non sono ancora disponibili. Non ti verrà addebitato nulla.</p>
            </div>}
            <div className="mt-5 grid grid-cols-4 gap-2 rounded-2xl border border-amber-300/20 bg-black/20 p-3 text-center">
              <div><strong className="block text-lg text-amber-200">{posts.filter((post) => post.user_id === currentUser.id).length}</strong><span className="text-[11px] text-slate-300">Contenuti</span></div>
              <div><strong className="block text-lg text-amber-200">{followerCount}</strong><span className="text-[11px] text-slate-300">Follower</span></div>
              <div><strong className="block text-lg text-amber-200">{followedIds.length}</strong><span className="text-[11px] text-slate-300">Seguiti</span></div>
              <div><strong className="block text-lg text-amber-200">{posts.filter((post) => post.user_id === currentUser.id).reduce((sum, post) => sum + (likeCounts[post.id] || 0), 0)}</strong><span className="text-[11px] text-slate-300">Mi piace</span></div>
            </div>
            <div className="mt-5 flex gap-2 overflow-x-auto border-b border-amber-300/30 pb-2">
              {['post','reel','video'].map((kind) => <button key={kind} type="button" onClick={() => setProfileContentTab(kind)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold capitalize ${profileContentTab === kind ? 'bg-amber-300 text-slate-950' : 'border border-white/15 text-slate-300'}`}>{kind === 'post' ? 'Post' : kind === 'reel' ? 'Reel' : 'Video'}</button>)}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {posts.filter((post) => post.user_id === currentUser.id && (profileContentTab === 'post' ? post.media_type !== 'video' : profileContentTab === 'reel' ? (post.is_reel === true || post.content_type === 'reel' || post.type === 'reel') : post.media_type === 'video' && post.is_reel !== true && post.content_type !== 'reel' && post.type !== 'reel')).map((post) => <button key={post.id} type="button" onClick={() => { setTab(profileContentTab === 'reel' ? 'reel' : 'post'); setActiveSection('feed'); }} className="aspect-square overflow-hidden rounded-xl border border-amber-300/35 bg-black/30">
                {post.media_type === 'video' ? <video src={post.mediaUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={post.mediaUrl} alt={post.caption || 'Contenuto pubblicato'} loading="lazy" className="h-full w-full object-cover" />}
              </button>)}
            </div>
            {posts.filter((post) => post.user_id === currentUser.id && (profileContentTab === 'post' ? post.media_type !== 'video' : profileContentTab === 'reel' ? (post.is_reel === true || post.content_type === 'reel' || post.type === 'reel') : post.media_type === 'video' && post.is_reel !== true && post.content_type !== 'reel' && post.type !== 'reel')).length === 0 && <p className="py-6 text-center text-xs text-slate-400">Non hai ancora contenuti in questa sezione.</p>}

          </section>}
          {menuOpen && <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm" onClick={()=>setMenuOpen(false)}>
            <aside role="dialog" aria-modal="true" aria-label="Menu ScrollChat" onClick={e=>e.stopPropagation()} className="absolute left-0 top-0 flex h-full w-[min(84vw,340px)] flex-col border-r border-white/10 bg-[#10364d] p-5 shadow-2xl">
              <div className="mb-6 flex items-center justify-between"><div><div className="text-xl font-black"><span className="text-yellow-300">Scroll</span><span className="text-cyan-300">Chat</span></div><div className="text-[10px] uppercase tracking-widest text-slate-400">Menu principale</div></div><button type="button" onClick={()=>setMenuOpen(false)} aria-label="Chiudi menu" className="text-2xl">×</button></div>
              <nav className="flex-1 space-y-1">
                {[
                  ['profilo','◉',t('profile')],['messaggi','✉',t('messages')],['notifiche','♧',t('notifications')],['live','●','Live'],['abbonamenti','◇','Abbonamenti'],['sicurezza','♙','Privacy e sicurezza'],['impostazioni','⚙',t('settings')],['feed','⌂',t('home')]
                ].map(([key,icon,label],index)=><button key={key+'-'+index} type="button" onClick={()=>{toggleActiveSection(key);if(key==='storie')setTab('storie');else if(key==='community')setTab('seguiti');else if(key==='feed')setTab('per-te');if(key==='spons')setShowSponsPanel(true);if(key==='live')loadLiveRooms();if(key==='blocked')loadBlockedUsers();if(key==='messaggi')loadDirectMessages();if(key==='notifiche')loadNotifications();setMenuOpen(false);}} className={`flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left text-sm font-semibold ${activeSection===key?'bg-amber-300/15 text-amber-100':'text-slate-200 hover:bg-white/5'}`}><span className="w-6 text-center text-lg text-amber-300">{icon}</span>{label}<span className="ml-auto text-amber-200">›</span></button>)}
              </nav>
              <div className="space-y-2 border-t border-white/10 pt-4"><a href="https://www.riverspend.com/traduttore-alfabeti" target="_blank" rel="noreferrer" className="block rounded-xl border border-cyan-300/30 px-3 py-3 text-sm font-bold text-cyan-100">🌍 Traduttore Alfabeti e Lingue</a><a href="https://www.riverspend.com/diritti-autore" target="_blank" rel="noreferrer" className="block rounded-xl border border-amber-300/30 px-3 py-3 text-sm font-bold text-amber-100">©️ Diritti d’autore e guadagni</a><a href="https://www.riverspend.com/guadagni-creatori" target="_blank" rel="noreferrer" className="block rounded-xl border border-amber-300/30 px-3 py-3 text-sm font-bold text-amber-100">🪙 Monete e Soldi di Carta · in arrivo</a><a href="https://www.riverspend.com/diritti-autore#segnala" target="_blank" rel="noreferrer" className="block rounded-xl border border-rose-300/30 px-3 py-3 text-sm font-bold text-rose-100">🚩 Segnala violazione copyright</a><Link href="/riverspace-signals" className="block rounded-xl border border-white/10 px-3 py-3 text-sm text-cyan-200">← Torna a SpaceSignals</Link><Link href="/app" className="block rounded-xl border border-white/10 px-3 py-3 text-sm text-amber-200">RiverSpend</Link></div>
            </aside>
          </div>}
          {activeSection === 'account' && <section className="mt-4 rounded-2xl border border-amber-300/25 bg-white/[.04] p-4"><h2 className="text-lg font-extrabold text-amber-100">Centro gestione account</h2><p className="mt-1 text-xs text-slate-300">Gestisci i dati e l’accesso del tuo profilo ScrollChat.</p><div className="mt-4 grid gap-2">{[['profilo','Modifica profilo','Foto, nome, nickname, biografia e sfondo'],['sicurezza','Privacy e sicurezza','Controlli di protezione e segnalazioni'],['blocked','Utenti bloccati','Visualizza e sblocca i profili'],['impostazioni','Impostazioni account','Preferenze e accesso']].map(([key,title,desc]) => <button key={key} type="button" onClick={() => { toggleActiveSection(key); if (key === 'blocked') loadBlockedUsers(); }} className="rounded-xl border border-amber-300/20 bg-[#16445a] p-3 text-left"><strong className="text-sm text-white">{title}</strong><span className="mt-1 block text-xs text-slate-400">{desc}</span></button>)}</div></section>}
          {activeSection === 'blocked' && <section className="mt-4 rounded-2xl border border-amber-300/25 bg-white/[.04] p-4"><div className="flex items-center justify-between gap-2"><h2 className="font-extrabold text-amber-100">Utenti bloccati</h2><button type="button" onClick={loadBlockedUsers} className="rounded-full border border-white/15 px-3 py-2 text-xs">Aggiorna</button></div>{loadingBlockedUsers ? <p className="mt-4 text-sm text-slate-300">Caricamento…</p> : blockedUsers.length ? <div className="mt-3 space-y-2">{blockedUsers.map((item) => <article key={item.blocked_id} className="flex items-center gap-3 rounded-xl bg-black/20 p-3">{item.profile?.avatar_url ? <img src={item.profile.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover"/> : <span className="grid h-10 w-10 place-items-center rounded-full bg-slate-700">◉</span>}<div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{item.profile?.display_name || item.profile?.handle || 'Utente ScrollChat'}</p><p className="text-[10px] text-slate-400">Bloccato il {formatDate(item.created_at)}</p></div><button type="button" onClick={() => unblockProfile(item.blocked_id)} className="rounded-full border border-amber-300/40 px-3 py-2 text-xs font-bold text-amber-100">Sblocca</button></article>)}</div> : <p className="mt-4 text-sm text-slate-400">Non hai utenti bloccati.</p>}</section>}
          {activeSection === 'abbonamenti' && <section className="mt-4 rounded-2xl border border-amber-300/25 bg-white/[.04] p-4"><h2 className="text-lg font-extrabold text-amber-100">Abbonamenti</h2><p className="mt-2 text-sm text-slate-200">Qui potrai vedere il tuo piano, la prossima scadenza, i vantaggi e gestire rinnovo o disdetta.</p><div className="mt-4 rounded-xl border border-amber-300/20 bg-black/20 p-3"><p className="text-sm font-bold">Gestione abbonamenti non ancora attiva</p><p className="mt-1 text-xs leading-5 text-slate-400">Non è stato attivato alcun pagamento né rinnovo automatico. I piani saranno mostrati quando il sistema di abbonamento sarà collegato e verificato.</p></div></section>}
          {activeSection === 'usage' && <section className="mt-4 rounded-2xl border border-amber-300/25 bg-white/[.04] p-4"><h2 className="text-lg font-extrabold text-amber-100">Come usi ScrollChat</h2><p className="mt-2 text-sm text-slate-300">Controlla i tuoi contenuti e le interazioni dal profilo.</p><div className="mt-3 grid gap-2">{[['Post pubblicati',posts.filter((post) => post.user_id === currentUser?.id).length],['Contenuti salvati',savedPostIds.length],['Preferiti',favoritePostIds.length],['Persone seguite',followedIds.length]].map(([label,value]) => <div key={label} className="flex justify-between rounded-xl bg-black/20 p-3 text-sm"><span className="text-slate-300">{label}</span><strong className="text-amber-100">{value}</strong></div>)}</div><p className="mt-3 text-[11px] text-slate-400">I dati mostrati sono quelli attualmente disponibili nella sessione e non rappresentano statistiche complete di utilizzo.</p></section>}
          {activeSection === 'dashboard' && <section className="mt-4 rounded-2xl border border-amber-300/25 bg-white/[.04] p-4"><h2 className="text-lg font-extrabold text-amber-100">La tua dashboard</h2><p className="mt-1 text-xs text-slate-400">Riepilogo dei dati disponibili sul tuo account.</p><div className="mt-4 grid grid-cols-2 gap-2">{[['Post e video',posts.filter((post) => post.user_id === currentUser?.id).length],['Seguiti',followedIds.length],['Salvati',savedPostIds.length],['Preferiti',favoritePostIds.length]].map(([label,value]) => <div key={label} className="rounded-xl border border-amber-300/15 bg-black/20 p-3"><strong className="block text-2xl text-amber-100">{value}</strong><span className="text-xs text-slate-400">{label}</span></div>)}</div></section>}
                    {activeSection === 'impostazioni' && <section className="mt-3 space-y-4 pb-8">
            <div className="sticky top-0 z-10 -mx-1 bg-[#10344a]/95 px-1 pb-3 pt-1 backdrop-blur">
              <h2 className="text-xl font-extrabold text-white">Impostazioni e attività</h2>
              <p className="mt-1 text-xs text-slate-400">Il centro di controllo del tuo account ScrollChat.</p>
              <input value={settingsSearch} onChange={(event) => setSettingsSearch(event.target.value)} placeholder="⌕ Cerca nelle impostazioni" className="mt-3 w-full rounded-xl border border-white/10 bg-white/[.08] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-400 focus:border-amber-300/60" />
            </div>
            {settingsDetail && !['account','abbonamenti','dashboard','usage','blocked','notifiche','messaggi','spons'].includes(settingsDetail.key) && <section className="rounded-xl border border-amber-300/25 bg-black/20 p-4">
              <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-amber-100">{settingsDetail.label}</h3><p className="mt-1 text-xs leading-5 text-slate-400">{settingsDetail.description}</p></div><button type="button" onClick={() => { setSettingsDetail(null); setSettingsSaveState(''); }} className="rounded-lg border border-white/15 px-3 py-1 text-xs">Chiudi</button></div>
              <div className="mt-4 space-y-3">
                {({
                  privacy:[['privateAccount','Account privato','Solo le persone che approvi potranno vedere i tuoi contenuti.']],
                  sicurezza:[['loginAlerts','Avvisi di accesso','Mostra gli avvisi di sicurezza disponibili.']],
                  saved:[['saveOriginals','Salva copie originali','Preferenza per il salvataggio dei contenuti.']],
                  archive:[['archiveStories','Archivia automaticamente le storie','Conserva le storie nell’archivio quando la funzione sarà attiva.']],
                  'account-type':[['creatorAccount','Profilo Creator','Abilita la preferenza Creator; gli strumenti professionali richiedono attivazione dedicata.']],
                  'close-friends':[['closeFriendsOnly','Usa la cerchia ristretta','Limita i contenuti selezionati alla cerchia che configurerai.']],
                  'cross-post':[['crossPosting','Consenti cross-posting','Autorizza la condivisione esterna quando il servizio sarà collegato.']],
                  'story-privacy':[['storyReplies','Consenti risposte alle storie','Permetti risposte alle tue storie.'],['shareLocation','Condividi la posizione','La posizione resta disattivata finché non la abiliti esplicitamente.']],
                  'feed-activity':[['showFeedActivity','Mostra attività agli amici','Consenti la visualizzazione delle attività nel feed amici.']],
                  mentions:[['allowMentions','Consenti menzioni','Permetti agli altri di menzionare il tuo profilo.']],
                  comments:[['allowComments','Consenti commenti','Permetti commenti ai tuoi contenuti.']],
                  sharing:[['allowReshare','Consenti ricondivisione','Permetti la ricondivisione dei tuoi contenuti.']],
                  avatars:[['avatarInteractions','Consenti interazioni avatar','Preferenza per le interazioni con avatar.']],
                  restricted:[['restrictUnknown','Limita account sconosciuti','Riduci le interazioni da account che non segui.']],
                  limits:[['limitInteractions','Limita temporaneamente le interazioni','Attiva una preferenza di limitazione.']],
                  'hidden-words':[['filterHiddenWords','Filtra parole nascoste','Attiva il filtro delle parole e dei commenti indesiderati.']],
                  invite:[['friendInvites','Consenti inviti','Consenti inviti e suggerimenti di amicizia.']],
                  favorites:[['favoritePriority','Dai priorità ai preferiti','Mostra prima i contenuti dei profili preferiti.']],
                  muted:[['hideMuted','Nascondi contenuti silenziati','Nascondi i contenuti degli account silenziati.']],
                  'content-preferences':[['personalizedFeed','Personalizza il feed','Usa le tue interazioni per ordinare i suggerimenti.']],
                  likes:[['showLikeCounts','Mostra conteggio Mi piace','Mostra il numero di Mi piace sui contenuti.']],
                  permissions:[['cameraPermissionHint','Ricorda autorizzazioni','Le autorizzazioni effettive si gestiscono nelle impostazioni Android.']],
                  downloads:[['dataSaver','Risparmio dati','Riduci il consumo di dati durante la navigazione.']],
                  accessibility:[['reduceMotion','Riduci animazioni','Preferisci animazioni ridotte.'],['captions','Mostra sottotitoli','Preferisci i sottotitoli quando disponibili.']],
                  data:[['highQualityUploads','Caricamenti in alta qualità','Preferisci la qualità più alta quando la rete lo consente.']],
                  'connected-apps':[['externalApps','Consenti app collegate','I collegamenti esterni saranno gestiti solo quando integrati e autorizzati.']],
                  orders:[['orderEmails','Aggiornamenti ordini via email','Preferenza per gli aggiornamenti degli ordini.']],
                  fundraisers:[['fundraiserUpdates','Aggiornamenti raccolte fondi','Ricevi aggiornamenti sulle raccolte fondi.']]
                }[settingsDetail.key] || []).map(([key,label,description]) => <label key={key} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[.03] p-3"><span className="min-w-0"><strong className="block text-sm text-slate-100">{label}</strong><span className="mt-1 block text-[11px] leading-4 text-slate-400">{description}</span></span><input type="checkbox" checked={Boolean(userSettings[key])} onChange={(event) => setUserSettings((previous) => ({ ...previous, [key]: event.target.checked }))} className="h-5 w-5 accent-amber-300" /></label>)}
                {settingsDetail.key === 'language' && <div><RiverSpendLanguageSelector /><p className="mt-2 text-xs text-slate-400">{t('languageNote')}</p></div>}
                {settingsDetail.key === 'time' && <select value={userSettings.timeReminder || 'off'} onChange={(event) => setUserSettings((previous) => ({ ...previous, timeReminder: event.target.value }))} className="w-full rounded-lg border border-white/15 bg-[#10344a] p-3 text-sm text-white"><option value="off">Disattivato</option><option value="30">30 minuti</option><option value="60">1 ora</option><option value="120">2 ore</option></select>}
                {(!({
                  privacy:1,sicurezza:1,saved:1,archive:1,time:1,'account-type':1,'close-friends':1,'cross-post':1,'story-privacy':1,'feed-activity':1,mentions:1,comments:1,sharing:1,avatars:1,restricted:1,limits:1,'hidden-words':1,invite:1,favorites:1,muted:1,'content-preferences':1,likes:1,permissions:1,downloads:1,accessibility:1,language:1,data:1,'connected-apps':1,orders:1,fundraisers:1
                })[settingsDetail.key]) && <p className="text-xs leading-5 text-slate-400">Questa voce è stata inserita nel centro impostazioni. Il relativo servizio dedicato verrà collegato nel passaggio successivo; non viene simulata un'operazione non ancora disponibile.</p>}
              </div>
              <button type="button" disabled={!currentUser || savingUserSettings} onClick={saveUserSettings} className="mt-4 w-full rounded-xl bg-amber-300 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-50">{savingUserSettings ? 'Salvataggio…' : 'Salva preferenze'}</button>
              {settingsSaveState && <p role="status" className="mt-2 text-xs text-cyan-100">{settingsSaveState}</p>}
            </section>}
            {[
              {title:'IL TUO ACCOUNT',items:[['account','Centro gestione account','Password, sicurezza, dati personali e account collegati'],['privacy','Privacy dell’account','Pubblico o privato e visibilità dei contenuti'],['sicurezza','Sicurezza e accesso','Protezione dell’account e sessioni'],['impostazioni','Preferenze generali','Lingua, aspetto e preferenze']]},
              {title:'COME USI SCROLLCHAT',items:[['saved','Salvati','Rivedi post e video salvati'],['archive','Archivio','Contenuti e storie archiviate'],['usage','La tua attività','Riepilogo delle tue attività'],['notifiche','Notifiche','Messaggi, commenti, follower e aggiornamenti'],['time','Gestione del tempo','Promemoria e strumenti per il tempo di utilizzo']]},
              {title:'ABBONAMENTI',items:[['abbonamenti','Abbonamenti ScrollChat','Piano, vantaggi, rinnovo e disdetta']]},
              {title:'INSIGHT E STRUMENTI',items:[['dashboard','Dashboard creator','Statistiche e andamento dei contenuti'],['account-type','Tipo di account e strumenti','Personale o creator e strumenti disponibili'],['spons','Promozioni e RS Spons','Promozione dei contenuti e inserzioni']]},
              {title:'CHI PUÒ VEDERE I TUOI CONTENUTI',items:[['privacy','Privacy dell’account','Controlla chi può vedere i tuoi post'],['close-friends','Cerchia ristretta','Scegli le persone di fiducia'],['cross-post','Condivisione su altre piattaforme','Gestisci le condivisioni esterne'],['blocked','Utenti bloccati','Visualizza o sblocca gli utenti'],['story-privacy','Storie, live e posizione','Controlla la visibilità di storie e dirette'],['feed-activity','Attività nel feed amici','Gestisci cosa condividere con gli amici']]},
              {title:'COME POSSONO INTERAGIRE GLI ALTRI CON TE',items:[['messages','Messaggi e risposte alle storie','Chi può contattarti e rispondere'],['mentions','Tag e menzioni','Gestisci tag e menzioni'],['comments','Commenti','Controlla chi può commentare'],['sharing','Condivisione e riutilizzo','Permessi per condividere i tuoi contenuti'],['avatars','Interazioni con avatar','Preferenze per avatar e interazioni'],['restricted','Account con restrizioni','Gestisci gli account limitati'],['limits','Limita le interazioni','Riduci temporaneamente interazioni indesiderate'],['hidden-words','Parole nascoste','Filtra parole e commenti offensivi'],['invite','Segui e invita amici','Trova e invita persone']]},
              {title:'COSA VEDI',items:[['favorites','Preferiti','Gestisci i profili preferiti'],['muted','Account silenziati','Gestisci profili e contenuti silenziati'],['content-preferences','Preferenze per i contenuti','Indica cosa vuoi vedere nel feed'],['likes','Mi piace e condivisioni','Preferenze di visualizzazione delle interazioni']]},
              {title:'APP E CONTENUTI MULTIMEDIALI',items:[['permissions','Autorizzazioni del dispositivo','Fotocamera, microfono, foto e posizione'],['downloads','Archiviazione e download','Qualità, salvataggio e spazio occupato'],['accessibility','Accessibilità','Testi, movimento e leggibilità'],['language','Lingua e traduzioni','Lingua dell’app e traduzione dei contenuti'],['data','Utilizzo dati e qualità multimediale','Risparmio dati e qualità di caricamento'],['connected-apps','App e siti web collegati','Gestisci autorizzazioni e collegamenti']]},
              {title:'ORDINI, PAGAMENTI E ASSISTENZA',items:[['orders','Ordini e pagamenti','Storico e metodi di pagamento'],['fundraisers','Raccolte fondi','Iniziative e raccolte supportate'],['help','Aiuto e assistenza','Guide e contatta il supporto'],['status','Stato dell’account','Avvisi e idoneità delle funzioni'],['about','Informazioni','Termini, privacy e versione dell’app']]},
              {title:'ACCESSO',items:[['add-account','Aggiungi account','Collega un altro profilo'],['logout','Esci','Disconnetti questo dispositivo']]}
            ].map((group) => {
              const filtered = group.items.filter((item) => (group.title+' '+item[1]+' '+item[2]).toLowerCase().includes(settingsSearch.trim().toLowerCase()));
              if (!filtered.length) return null;
              return <div key={group.title} className="overflow-hidden rounded-xl border border-white/10 bg-[#164158]">
                <h3 className="border-b border-white/10 px-4 py-3 text-[11px] font-extrabold tracking-wider text-slate-400">{group.title}</h3>
                {filtered.map(([key,label,description]) => <button key={key} type="button" onClick={async () => { if (key === 'logout') { await supabase.auth.signOut(); return; } setSettingsDetail({key,label,description}); if (['account','abbonamenti','dashboard','usage','blocked','notifiche','messaggi','messages','spons'].includes(key)) { const section = key === 'messages' ? 'messaggi' : key; toggleActiveSection(section); if (section === 'blocked') loadBlockedUsers(); if (section === 'notifiche') loadNotifications(); if (section === 'messaggi') loadDirectMessages(); if (section === 'spons') setShowSponsPanel(true); } }} className="flex w-full items-center gap-3 border-b border-white/[.06] px-4 py-3.5 text-left last:border-b-0">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-amber-300/20 bg-amber-300/[.06] text-lg text-amber-200">{({account:'♙',privacy:'◈',sicurezza:'⌑',saved:'▣',archive:'◷',usage:'⌁',notifiche:'♧',time:'◷',abbonamenti:'◇',dashboard:'▥', 'account-type':'♙',spons:'★',blocked:'⊘',messages:'✉',mentions:'@',comments:'◯',sharing:'↗',favorites:'☆',muted:'◌',permissions:'▣',downloads:'↓',accessibility:'◎',language:'文',data:'▥',orders:'▤',help:'?',status:'!',about:'ⓘ',logout:'↪'})[key] || '›'}</span>
                  <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold text-slate-100">{label}</strong><span className="mt-0.5 block text-[11px] leading-4 text-slate-400">{description}</span></span>
                  <span className="text-xl text-slate-500">›</span>
                </button>)}
              </div>;
            })}
            {settingsSearch && ![
              'Centro gestione account','Password sicurezza dati personali account collegati','Salvati Archivio La tua attività Notifiche Gestione del tempo','Abbonamenti ScrollChat','Dashboard creator Tipo di account e strumenti Promozioni RS Spons','Privacy Cerchia ristretta Condivisione utenti bloccati Storie live posizione','Messaggi Tag menzioni Commenti Condivisione account restrizioni interazioni Parole nascoste','Preferiti Account silenziati contenuti Mi piace','Autorizzazioni dispositivo Archiviazione download Accessibilità Lingua traduzioni Utilizzo dati app siti web','Ordini pagamenti Raccolte fondi Aiuto assistenza Stato account Informazioni'
            ].some((value) => value.toLowerCase().includes(settingsSearch.toLowerCase())) && <p className="py-6 text-center text-sm text-slate-400">Nessuna impostazione trovata.</p>}
            <p className="px-2 text-[10px] leading-4 text-slate-500">Alcune voci aprono funzioni già disponibili; le altre sono organizzate qui e verranno collegate ai rispettivi controlli e dati prima di essere dichiarate operative.</p>
          </section>}
{activeSection === 'live' && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4"><div className="flex items-center justify-between gap-2"><div><h2 className="font-extrabold">🎥 RS Live</h2><p className="mt-1 text-xs text-slate-400">Prepara e gestisci le tue sale</p></div><button type="button" onClick={loadLiveRooms} className="rounded-full border border-white/15 px-3 py-2 text-xs font-bold">Aggiorna</button></div><div className="mt-4 rounded-xl border border-cyan-300/15 bg-black/20 p-3"><label className="text-xs font-bold text-cyan-100">Titolo della sala</label><input value={liveTitle} onChange={(event) => setLiveTitle(event.target.value.slice(0,80))} maxLength={80} placeholder="Es. Benvenuti nella mia diretta" className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 p-3 text-sm text-white"/><label className="mt-3 block text-xs font-bold text-cyan-100">Descrizione (facoltativa)</label><textarea value={liveDescription} onChange={(event) => setLiveDescription(event.target.value.slice(0,300))} maxLength={300} rows={2} placeholder="Di cosa parlerai?" className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 p-3 text-sm text-white"/><button type="button" disabled={savingLiveRoom || liveTitle.trim().length < 3} onClick={prepareLiveRoom} className="mt-3 w-full rounded-full bg-cyan-500 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-40">{savingLiveRoom ? 'Preparo…' : 'Prepara sala Live'}</button><p className="mt-2 text-[11px] leading-5 text-amber-200">Nota: questa fase crea la sala e la rende visibile. Audio/video in diretta e spettatori saranno attivati con il server di trasmissione.</p></div><div className="mt-4 space-y-2"><h3 className="text-sm font-bold">Sale recenti</h3>{liveRooms.length ? liveRooms.map((room) => <article key={room.id} className="rounded-xl border border-white/10 bg-black/20 p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-sm font-bold">{room.title}</p>{room.description && <p className="mt-1 text-xs text-slate-300">{room.description}</p>}<p className="mt-2 text-[11px] text-slate-400">{formatDate(room.created_at)} · {room.status === 'live' ? 'Diretta in corso' : room.status === 'scheduled' ? 'Sala preparata' : 'Sala chiusa'}</p></div><span className="shrink-0 rounded-full border border-white/15 px-2 py-1 text-[10px]">{room.status === 'live' ? 'LIVE' : room.status === 'scheduled' ? 'PREPARATA' : 'CHIUSA'}</span></div>{currentUser?.id === room.host_id && room.status !== 'closed' && <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => setSelectedLiveRoom({ ...room, role: 'host' })} className="rounded-full bg-cyan-500 px-3 py-2 text-xs font-extrabold text-slate-950">Avvia diretta</button><button type="button" onClick={() => closeLiveRoom(room)} className="rounded-full border border-rose-300/30 px-3 py-2 text-xs font-bold text-rose-200">Chiudi sala</button></div>}{currentUser?.id !== room.host_id && room.status === 'live' && currentUser?.id !== room.host_id && <button type="button" onClick={() => setSelectedLiveRoom({ ...room, role: 'viewer' })} className="mt-3 rounded-full border border-cyan-300/30 px-3 py-2 text-xs font-bold text-cyan-100">Entra nella sala</button>}{selectedLiveRoom?.id === room.id && <ScrollChatLiveStudio roomId={room.id} role={selectedLiveRoom.role} onClose={() => { setSelectedLiveRoom(null); loadLiveRooms(); }} />}</article>) : <p className="text-sm text-slate-400">Ancora nessuna sala. Puoi preparare la prima.</p>}</div></section>}
          {activeSection === 'notifiche' && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4"><div className="flex items-center justify-between"><h2 className="font-extrabold">Centro notifiche</h2><button type="button" onClick={loadNotifications} className="rounded-full border border-white/15 px-3 py-2 text-xs font-bold">Aggiorna</button></div><div className="mt-3 space-y-2">{notifications.length ? notifications.map((item) => <article key={item.id} className="rounded-xl bg-black/20 p-3"><p className="text-sm font-bold">{item.kind === 'like' ? '❤️ Nuovo Mi piace' : item.kind === 'follow' ? '👥 Nuovo follower' : item.kind === 'comment' ? '💬 Nuovo commento' : 'Attività ScrollChat'}</p><p className="mt-1 text-xs text-slate-400">{formatDate(item.created_at)}</p></article>) : <p className="text-sm text-slate-400">Nessuna notifica ancora. Premi Aggiorna per controllare.</p>}</div></section>}
          {activeSection === 'messaggi' && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4">
            <div className="flex items-center justify-between gap-2"><h2 className="font-extrabold">Chat ScrollChat</h2><button type="button" onClick={loadDirectMessages} className="rounded-full border border-white/15 px-3 py-2 text-xs font-bold">Aggiorna</button></div>
            <p className="mt-1 text-xs text-slate-400">Stesso account RiverSpend di SpaceSignals, senza doppioni di profilo. Per chiamate e chat cifrate apri <a href="https://signals.riverspend.com/riverspace-signals" className="font-bold text-cyan-200 underline">SpaceSignals</a>.</p>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {[...new Set(directMessages.map((item) => item.sender_id === currentUser?.id ? item.recipient_id : item.sender_id))].map((peerId) => {
                const peer = chatProfiles[peerId] || profiles[peerId];
                const last = [...directMessages].reverse().find((item) => item.sender_id === peerId || item.recipient_id === peerId);
                return <button key={peerId} type="button" onClick={() => { setChatPeerId(peerId); if (peer?.handle) setMessageRecipient(peer.handle); }} className={`min-w-[130px] rounded-xl border p-3 text-left ${chatPeerId === peerId ? 'border-cyan-300 bg-cyan-400/15' : 'border-white/10 bg-black/20'}`}>
                  <span className="block truncate text-sm font-bold">{peer?.display_name || 'Membro ScrollChat'}</span>
                  <span className="block truncate text-[11px] text-slate-400">{peer?.handle ? '@' + peer.handle : ''}</span>
                  <span className="mt-1 block truncate text-[11px] text-slate-300">{last?.deleted_at ? 'Messaggio eliminato' : last?.body || ''}</span>
                </button>;
              })}
              {!directMessages.length && <p className="text-xs text-slate-400">Ancora nessuna conversazione: cerca un profilo e tocca Chat, oppure scrivi un nome utente qui sotto.</p>}
            </div>
            <input value={messageRecipient} onChange={(event) => setMessageRecipient(event.target.value.slice(0,25))} placeholder="Nome utente destinatario" className="mt-3 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" />
            <textarea value={messageText} onChange={(event) => setMessageText(event.target.value.slice(0,2000))} rows={3} maxLength={2000} placeholder="Scrivi il tuo messaggio…" className="mt-2 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" />
            <button type="button" disabled={sendingDirectMessage || !messageRecipient.trim() || !messageText.trim()} onClick={sendDirectMessage} className="mt-2 w-full rounded-full bg-violet-600 px-4 py-3 text-sm font-bold disabled:opacity-40">{sendingDirectMessage ? 'Invio…' : 'Invia messaggio'}</button>
            <div className="mt-4 space-y-2">
              <h3 className="text-sm font-bold">{chatPeerId ? 'Conversazione con ' + (chatProfiles[chatPeerId]?.display_name || profiles[chatPeerId]?.display_name || 'questo profilo') : 'Tutte le conversazioni'}</h3>
              {(chatPeerId ? directMessages.filter((item) => item.sender_id === chatPeerId || item.recipient_id === chatPeerId) : directMessages).map((item) => <article key={item.id} onClick={() => item.sender_id === currentUser?.id && !item.deleted_at && setDirectMessageActionId(current => current === item.id ? '' : item.id)} className={`cursor-pointer rounded-xl p-3 ${item.sender_id === currentUser?.id ? 'ml-8 bg-violet-600/25' : 'mr-8 bg-black/20'}`}>
                <p className="text-xs text-cyan-200">{item.sender_id === currentUser?.id ? 'Tu' : (chatProfiles[item.sender_id]?.display_name || profiles[item.sender_id]?.display_name || 'Membro')} · {formatDate(item.created_at)}</p>
                {directMessageEditId === item.id ? <div onClick={e => e.stopPropagation()} className="mt-2 space-y-2"><textarea value={directMessageEditDraft} onChange={e => setDirectMessageEditDraft(e.target.value.slice(0,2000))} rows={2} maxLength={2000} className="w-full rounded-lg border border-white/20 bg-black/30 p-2 text-sm text-white"/><div className="flex gap-2"><button type="button" onClick={() => saveDirectMessageEdit(item.id)} className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-bold">Salva</button><button type="button" onClick={() => setDirectMessageEditId('')} className="rounded-lg border border-white/20 px-3 py-1 text-xs">Annulla</button></div></div> : <p className={'mt-1 whitespace-pre-wrap text-sm ' + (item.deleted_at ? 'italic text-slate-400' : '')}>{item.deleted_at ? 'Messaggio eliminato' : item.body}</p>}
                {item.edited_at && !item.deleted_at && <span className="text-[10px] text-slate-400">Modificato</span>}
                {directMessageActionId === item.id && item.sender_id === currentUser?.id && !item.deleted_at && <div onClick={e => e.stopPropagation()} className="mt-2 flex gap-2 border-t border-white/10 pt-2"><button type="button" onClick={() => {setDirectMessageEditId(item.id);setDirectMessageEditDraft(item.body);}} className="rounded-lg border border-white/20 px-3 py-1 text-xs font-bold">Modifica</button><button type="button" onClick={() => recallDirectMessage(item.id)} className="rounded-lg border border-rose-300/30 px-3 py-1 text-xs font-bold text-rose-200">Richiama per tutti</button></div>}
              </article>)}
            </div>
          </section>}
          {activeSection === 'utente' && selectedProfile && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4">
            <button type="button" onClick={() => setActiveSection('feed')} className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-bold">‹ Torna al feed</button>
            <div className="mt-4 flex items-center gap-4">
              {selectedProfile.avatar_url ? <img src={selectedProfile.avatar_url} alt="" className="h-20 w-20 rounded-full object-cover"/> : <span className="grid h-20 w-20 place-items-center rounded-full bg-slate-700 text-3xl font-black">{(selectedProfile.display_name || '?').charAt(0).toUpperCase()}</span>}
              <div className="min-w-0"><h2 className="truncate text-xl font-extrabold">{selectedProfile.display_name}</h2><p className="text-sm text-slate-400">@{selectedProfile.handle}</p>{selectedProfile.bio && <p className="mt-1 text-sm text-slate-200">{selectedProfile.bio}</p>}</div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-black/20 p-3 text-center">
              <div><strong className="block text-lg text-cyan-200">{selectedProfileStats.posts}</strong><span className="text-[11px] text-slate-300">Post</span></div>
              <div><strong className="block text-lg text-cyan-200">{selectedProfileStats.followers}</strong><span className="text-[11px] text-slate-300">Follower</span></div>
              <div><strong className="block text-lg text-cyan-200">{selectedProfileStats.following}</strong><span className="text-[11px] text-slate-300">Seguiti</span></div>
            </div>
            {currentUser && currentUser.id !== selectedProfile.user_id && <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => toggleFollow(selectedProfile.user_id)} className="flex-1 rounded-full bg-cyan-500 px-4 py-3 text-sm font-extrabold text-slate-950">{followedIds.includes(selectedProfile.user_id) ? 'Seguito ✓' : 'Segui'}</button>
              <button type="button" onClick={() => { setMessageRecipient(selectedProfile.handle); setChatPeerId(selectedProfile.user_id); setActiveSection('messaggi'); loadDirectMessages(); }} className="flex-1 rounded-full border border-violet-300/40 px-4 py-3 text-sm font-bold text-violet-100">✉ Messaggio</button>
              <button type="button" onClick={() => blockProfile(selectedProfile.user_id)} className="rounded-full border border-rose-300/30 px-4 py-3 text-sm font-bold text-rose-200">Blocca</button>
            </div>}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {posts.filter((post) => post.user_id === selectedProfile.user_id).map((post) => <button key={post.id} type="button" onClick={() => setActiveSection('feed')} className="aspect-square overflow-hidden rounded-xl border border-white/10 bg-black/30">{post.media_type === 'video' ? <video src={post.mediaUrl} muted playsInline preload="metadata" className="h-full w-full object-cover"/> : <img src={post.mediaUrl} alt={post.caption || 'Post'} loading="lazy" className="h-full w-full object-cover"/>}</button>)}
            </div>
            {!posts.some((post) => post.user_id === selectedProfile.user_id) && <p className="mt-3 text-sm text-slate-400">Nessun post caricato nel feed per questo profilo.</p>}
          </section>}
          {activeSection === 'cerca' && <section className="mt-4 rounded-2xl border border-cyan-300/20 bg-white/[.04] p-4"><h2 className="font-bold">Cerca nella community</h2><input value={searchQuery} onChange={(event) => { setSearchQuery(event.target.value); searchUsers(event.target.value); }} placeholder="Cerca persone, profili o didascalie…" className="mt-3 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white" /><div className="mt-3 space-y-2">{searchResults.map((item) => <article key={item.user_id} className="flex items-center gap-3 rounded-xl bg-black/20 p-3">{item.avatar_url ? <img src={item.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover"/> : <span className="grid h-10 w-10 place-items-center rounded-full bg-slate-700 font-bold">{(item.display_name || '?').charAt(0).toUpperCase()}</span>}<button type="button" onClick={() => openPublicProfile(item.user_id)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-bold">{item.display_name}</span><span className="block truncate text-xs text-slate-400">@{item.handle}</span></button>{currentUser && currentUser.id !== item.user_id && <><button type="button" onClick={() => toggleFollow(item.user_id)} className="rounded-full border border-cyan-300/40 px-3 py-1.5 text-xs font-bold text-cyan-100">{followedIds.includes(item.user_id) ? 'Seguito ✓' : 'Segui'}</button><button type="button" onClick={() => { setMessageRecipient(item.handle); setChatPeerId(item.user_id); setActiveSection('messaggi'); loadDirectMessages(); }} className="rounded-full border border-violet-300/40 px-3 py-1.5 text-xs font-bold text-violet-100">✉ Chat</button></>}</article>)}{searchQuery.trim().length >= 2 && !searchResults.length && <p className="text-sm text-slate-400">Nessun profilo trovato con questo nome.</p>}</div><p className="mt-2 text-xs text-slate-400">La ricerca trova tutti i profili ScrollChat; il feed sotto si filtra anche per didascalia.</p></section>}
          {['sicurezza','impostazioni'].includes(activeSection) && <section className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-400/[.06] p-4"><h2 className="font-extrabold text-amber-100">{{messaggi:'Messaggi privati',live:'Streaming Live',notifiche:'Centro notifiche',sicurezza:'Privacy e sicurezza',impostazioni:'Impostazioni account'}[activeSection]}</h2><p className="mt-2 text-sm leading-6 text-slate-200">{{messaggi:'La sezione è prevista per chat private, gruppi, invio di foto e gestione delle conversazioni. Il servizio messaggi deve ancora essere collegato al database.',live:'Qui troverai avvio diretta, elenco Live, spettatori, chat e moderazione. Per trasmettere davvero serve collegare un servizio streaming: non è ancora attivo.',notifiche:'Qui compariranno nuovi follower, Mi piace, commenti, menzioni e inviti alle dirette. Il centro notifiche deve ancora essere collegato.',sicurezza:'Qui saranno disponibili blocco utenti, segnalazioni, privacy del profilo e controllo dei contenuti. Le relative funzioni server devono ancora essere attivate.',impostazioni:'Qui saranno disponibili preferenze, sessioni, account e gestione della privacy. Le impostazioni avanzate sono ancora da collegare.'}[activeSection]}</p><div className="mt-4 grid gap-2"><a href="https://www.riverspend.com/diritti-autore" target="_blank" rel="noreferrer" className="rounded-xl border border-amber-300/30 bg-black/20 px-4 py-3 text-sm font-extrabold text-amber-100">©️ Diritti d’autore e guadagni creatori</a><a href="https://www.riverspend.com/guadagni-creatori" target="_blank" rel="noreferrer" className="rounded-xl border border-amber-300/30 bg-black/20 px-4 py-3 text-sm font-extrabold text-amber-100">🪙 Monete River e Soldi di Carta del Fiume · in arrivo, nessun acquisto attivo</a><a href="https://www.riverspend.com/diritti-autore#segnala" target="_blank" rel="noreferrer" className="rounded-xl border border-rose-300/30 bg-black/20 px-4 py-3 text-sm font-extrabold text-rose-100">🚩 Segnala una violazione copyright</a></div></section>}
          {activeSection !== 'profilo' && <nav aria-label="Navigazione ScrollChat" className="scrollchat-mobile-nav fixed inset-x-0 bottom-0 z-30 border-t border-cyan-300/20 bg-[#0b3047]/95 px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-2 backdrop-blur-xl">
            <div className="mx-auto grid max-w-[520px] grid-cols-5 gap-1">
              <button type="button" onClick={()=>{toggleActiveSection('feed');setTab('per-te');}} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold ${activeSection==='feed'?'text-cyan-300':'text-slate-400'}`}><span className="text-[30px] leading-none">⌂</span>Home</button>
              <button type="button" onClick={()=>toggleActiveSection('cerca')} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold ${activeSection==='cerca'?'text-cyan-300':'text-slate-400'}`}><span className="text-[30px] leading-none">⌕</span>Cerca</button>
              <button type="button" onClick={()=>{setComposerOpen((open)=>!open);if(!composerOpen)fileRef.current?.click();}} aria-label="Crea un contenuto" className="flex flex-col items-center gap-1 rounded-xl py-1 text-[10px] font-bold text-white"><span className="grid h-11 w-12 place-items-center rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-700 text-3xl shadow-[0_0_22px_rgba(34,211,238,0.35)]">＋</span>Crea</button>
              <button type="button" onClick={()=>{toggleActiveSection('messaggi');loadDirectMessages();}} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold ${activeSection==='messaggi'?'text-cyan-300':'text-slate-400'}`}><span className="text-[30px] leading-none">✉</span>Chat</button>
              <button type="button" onClick={()=>toggleActiveSection('profilo')} aria-label="Apri il tuo profilo" className={`flex flex-col items-center gap-1 rounded-xl py-1 text-[10px] font-bold ${activeSection==='profilo'?'text-cyan-300':'text-slate-400'}`}><span className="grid h-11 w-11 place-items-center overflow-hidden rounded-xl border-2 border-cyan-300/70 bg-gradient-to-br from-[#0c3150] to-[#06172b] text-base shadow-[0_0_18px_rgba(34,211,238,0.22)] font-extrabold text-cyan-100">{(profile.avatar_url || currentUser?.user_metadata?.avatar_url || currentUser?.user_metadata?.picture) ? <img src={profile.avatar_url || currentUser.user_metadata.avatar_url || currentUser.user_metadata.picture} alt="La tua immagine profilo" className="h-full w-full object-cover" /> : <span>{(profile.display_name || profile.handle || currentUser?.email || "P").trim().charAt(0).toUpperCase()}</span>}</span>Profilo</button>
            </div>
          </nav>}
          {(preview || linkUrl.trim()) && <section className="mt-5 rounded-2xl border border-violet-300/30 bg-white/5 p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><strong className="text-sm">{appendToPostId ? "Aggiungi foto al Reel" : "Anteprima contenuto"}</strong><button onClick={() => { previewItems.forEach((item) => URL.revokeObjectURL(item.url)); if (preview && !previewItems.length) URL.revokeObjectURL(preview); setPreview(''); setPreviewItems([]); setSelectedFiles([]); setSelectedFile(null); setLinkUrl(''); setCaption(''); if(fileRef.current) fileRef.current.value=''; }} className="text-sm text-rose-200">Rimuovi</button></div>
            {selectedFiles.length > 1 ? <div className="grid grid-cols-2 gap-2">{previewItems.map((item, index) => <div key={item.url} className="relative"><img src={item.url} alt={`Anteprima foto ${index + 1}`} className="aspect-square w-full rounded-lg bg-black object-cover" /><span className="absolute bottom-1 right-1 rounded bg-black/70 px-2 py-1 text-[10px]">{index + 1}/{selectedFiles.length}</span></div>)}</div> : selectedFile?.type.startsWith('video/') ? <video src={preview} controls playsInline className="max-h-[55vh] w-full rounded-xl bg-black" /> : selectedFile ? <img src={preview} alt="Anteprima del contenuto" className="max-h-[55vh] w-full rounded-xl object-contain" /> : getExternalMedia(linkUrl)?.kind === 'youtube' ? <iframe src={getExternalMedia(linkUrl).embedUrl} title="Anteprima YouTube" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen className="aspect-video w-full rounded-xl bg-black" /> : getExternalMedia(linkUrl)?.kind === 'image' ? <img src={getExternalMedia(linkUrl).href} alt="Anteprima della foto collegata" referrerPolicy="no-referrer" className="max-h-[55vh] w-full rounded-xl object-contain" /> : getExternalMedia(linkUrl)?.kind === 'video' ? <video src={getExternalMedia(linkUrl).href} controls playsInline preload="metadata" className="max-h-[55vh] w-full rounded-xl bg-black" /> : <p className="rounded-xl bg-black/20 p-4 text-sm text-cyan-100">Link esterno: l’anteprima dipende dal sito. Nel post sarà disponibile un collegamento sicuro.</p>}
            <label className="mt-3 block text-sm font-semibold" htmlFor="scrollchat-caption">Didascalia</label>
            <textarea id="scrollchat-caption" value={caption} onChange={(event) => setCaption(event.target.value.slice(0,500))} maxLength={500} rows={3} placeholder="Scrivi qualcosa..." className="mt-2 w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white placeholder:text-slate-400" />
            <div className="mt-2"><button type="button" onClick={() => setRiverEmojiOpen((open) => !open)} aria-expanded={riverEmojiOpen} className="rounded-full border border-cyan-200/30 bg-[#0b526b] px-3 py-2 text-xs font-bold text-cyan-50">🌊 RiverSpendEmoji · {riverEmojiOpen ? 'Chiudi' : 'Apri'}</button>{riverEmojiOpen && <div className="mt-2 rounded-xl border border-cyan-200/20 bg-[#082f43] p-3"><p className="mb-2 text-xs font-semibold text-cyan-100">RiverSpendEmoji v1.0 · scegli una faccina</p><RiverSpendEmojiPicker onSelect={(glyph) => setCaption((value) => (value + glyph).slice(0,500))} /></div>}</div>
            <p className="mt-1 text-right text-xs text-slate-400">{caption.length}/500 · Fino a 20 foto (15 MB ciascuna) oppure 1 video · Link HTTPS</p>
            {publishing && selectedFiles.some((file) => file.type.startsWith('video/')) && <div className="mt-3" role="status" aria-live="polite"><div className="mb-1 flex justify-between text-xs text-slate-300"><span>RiverTurbo · caricamento video</span><span>{uploadProgress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${uploadProgress}%` }} /></div><p className="mt-1 text-xs text-slate-400">Trasferimento ottimizzato a blocchi; puoi riprendere selezionando di nuovo lo stesso file dopo un’interruzione.</p></div>}
            <p className="mt-3 rounded-xl border border-amber-300/30 bg-amber-400/10 p-3 text-xs leading-5 text-amber-100">©️ Pubblica solo foto, video e musica tuoi o con permesso. Contenuti di altri senza diritti possono essere rimossi e i guadagni bloccati. <a href="https://www.riverspend.com/diritti-autore" target="_blank" rel="noreferrer" className="font-extrabold underline">Regole diritti d’autore e guadagni</a> · <a href="https://www.riverspend.com/guadagni-creatori" target="_blank" rel="noreferrer" className="font-extrabold underline">🪙 Monete e Soldi di Carta (in arrivo)</a></p>
            <button disabled={publishing || (!selectedFiles.length && !selectedFile && !linkUrl.trim()) || (tab === 'storie' && !selectedFile)} onClick={tab === 'storie' ? publishStory : publishPost} className="mt-3 w-full rounded-full bg-violet-500 px-5 py-3 text-sm font-extrabold disabled:opacity-50">{publishing ? 'Pubblicazione…' : tab === 'storie' ? 'Pubblica la Storia' : appendToPostId ? 'Aggiungi al Reel' : 'Pubblica nel feed'}</button>
          </section>}
          {message && <p role="status" className="mt-4 rounded-xl border border-white/10 bg-white/10 p-3 text-sm text-cyan-100">{message}</p>}
          {tab === 'seguiti' ? <section className="mt-5 space-y-4">
            {visiblePosts.map((post) => renderPostCard(post))}
            {visiblePosts.length === 0 && <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center"><div className="text-4xl">👥</div><h2 className="mt-3 text-xl font-extrabold">Il tuo feed Seguiti</h2><p className="mt-2 text-sm text-slate-300">Segui i profili dalla sezione Per te per vedere qui i loro contenuti.</p></div>}
          </section> : tab === 'storie' ? <section className="mt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Storie della community</h2>
              <span className="text-xs text-cyan-200">Scadono dopo 24 ore</span>
            </div>
            {stories.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {stories.map((story) => <article key={story.id} className="overflow-hidden rounded-2xl border border-violet-300/20 bg-white/5">
                <div className="border-b border-white/10 px-3 py-2">
                  <div className="truncate text-sm font-bold">{profiles[story.user_id]?.display_name || 'Membro ScrollChat'}</div>
                  <div className="truncate text-xs text-slate-400">{profiles[story.user_id]?.handle ? '@' + profiles[story.user_id].handle : 'profilo non configurato'}</div>
                </div>
                {story.media_type === 'video'
                  ? <video src={story.mediaUrl} controls playsInline className="aspect-[3/4] w-full bg-black object-cover" />
                  : <img src={story.mediaUrl} alt={story.caption || 'Storia ScrollChat'} loading="lazy" className="aspect-[3/4] w-full bg-black object-cover" />}
                <div className="p-3">
                  <p className="text-sm">{story.caption || 'Storia ScrollChat'}</p>
                  <p className="mt-1 text-[11px] text-slate-400">Scade {formatDate(story.expires_at)}</p>
                  {currentUser?.id === story.user_id && <button
                    type="button"
                    onClick={() => deleteStory(story)}
                    disabled={deletingStoryId === story.id}
                    className="mt-3 rounded-full border border-rose-300/30 px-3 py-2 text-xs font-bold text-rose-200 disabled:opacity-50"
                  >{deletingStoryId === story.id ? 'Elimino…' : 'Elimina la tua Storia'}</button>}
                </div>
              </article>)}
            </div> : <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center">
              <div className="text-4xl">⭕</div>
              <h3 className="mt-3 text-lg font-extrabold">Nessuna Storia ancora</h3>
              <p className="mt-2 text-sm text-slate-300">Scegli una foto o un video e pubblica la tua prima Storia.</p>
            </div>}
          </section> : <section className="mt-5 space-y-4 snap-y snap-proximity">
            {loading ? <p className="py-8 text-center text-sm text-slate-400">Caricamento feed…</p> :
              visiblePosts.length ? visiblePosts.flatMap((post, index) => [
                renderPostCard(post),
                ...(index === 2 ? [<article key="rs-spons-feed-invitation" className="overflow-hidden rounded-2xl border border-amber-300/40 bg-gradient-to-r from-[#0c4058] via-[#14536a] to-[#0d354b] p-4 shadow-lg">
                  <div className="flex items-start gap-3">
                    <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-amber-300/50 bg-amber-300/10 text-2xl text-amber-200">★</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-amber-200">RS Spons · Dai valore al tuo talento</p>
                      <h3 className="mt-1 text-base font-extrabold text-white">Vuoi far conoscere i tuoi lavori?</h3>
                      <p className="mt-1 text-sm leading-5 text-cyan-50/90">Promuovi i tuoi post, fai crescere il profilo e candidati per collaborare con aziende e brand. Se hai una community, potresti essere scelto per campagne retribuite.</p>
                      <button type="button" onClick={() => { setActiveSection('profilo'); setShowSponsPanel(true); setSponsDraftReady(false); }} className="mt-3 rounded-full border border-amber-300 bg-amber-300 px-4 py-2.5 text-xs font-extrabold text-[#102d3b] shadow-md">Scopri RS Spons e promuovi i tuoi lavori →</button>
                      <p className="mt-2 text-[10px] leading-4 text-cyan-100/70">Le collaborazioni con aziende sono soggette a selezione e approvazione. Le campagne e i pagamenti non sono ancora attivi.</p>
                    </div>
                  </div>
                </article>] : [])
              ]) : <div className="rounded-3xl border border-white/10 bg-white/[.04] p-8 text-center"><div className="text-4xl">🎬</div><h2 className="mt-3 text-xl font-extrabold">Il feed ti aspetta</h2><p className="mt-2 text-sm leading-6 text-slate-300">Pubblica il primo video o la prima foto per iniziare la community.</p></div>}
          </section>}
          <footer className="mt-6 text-center text-xs text-slate-500">ScrollChat by RiverSpend · Collegato a SpaceSignals</footer>
        </section>
      <style jsx global>{`
        @media (max-width: 639px) {
          html, body { width: 100%; overflow-x: hidden; }
          .scrollchat-mobile-shell { width: 100%; min-height: 100svh; min-height: 100dvh; overflow-x: clip; }
          .scrollchat-mobile-shell::after { content: ''; position: fixed; inset: 5px; z-index: 60; border: 2px solid rgba(245, 190, 65, .88); border-radius: 18px; box-shadow: inset 0 0 10px rgba(245, 190, 65, .12), 0 0 12px rgba(245, 190, 65, .22); pointer-events: none; }
          .scrollchat-mobile-header { padding-top: max(.75rem, env(safe-area-inset-top)); }
          .scrollchat-mobile-content {
            width: 100%;
            max-width: none;
            padding-left: max(12px, env(safe-area-inset-left));
            padding-right: max(12px, env(safe-area-inset-right));
            padding-bottom: calc(7rem + env(safe-area-inset-bottom));
          }
          .scrollchat-mobile-nav { padding-bottom: calc(8px + env(safe-area-inset-bottom)); }
          .scrollchat-mobile-nav > div { width: 100%; max-width: none; }
          .scrollchat-mobile-nav button { min-width: 0; min-height: 52px; }
          .scrollchat-mobile-header { border-color: rgba(103,232,249,.22); }
          .scrollchat-mobile-content { scroll-behavior: smooth; }
          .scrollchat-mobile-shell { background-image: radial-gradient(ellipse at 50% 0%, rgba(34,211,238,.18), transparent 42%); }
        }
      `}</style>
      </main>
    </>
  );
}