import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import { normalizeRiverAICategory, rankRiverAIRecommendations, recordRiverAIEvent } from '../lib/river-ai-personalization';
import SignalsFieldTools from '../components/SignalsFieldTools';
import SignalsArea51 from '../components/SignalsArea51';
import SignalsGroupMeeting from '../components/SignalsGroupMeeting';
import { ensureEnigmaDevice, encryptEnigmaText, decryptEnigmaText, encryptEnigmaFile, decryptEnigmaFile, isEnigmaCiphertext, isEnigmaConsentActive } from '../lib/signals-enigma';
import { isFreeSignalsMessage } from '../lib/signals-entitlements';
import { createRiverDbSignalsClient } from '../lib/riverdb/signals-client.mjs';
import { mapRiverDbConversation, mapRiverDbMessage, mapRiverDbMember, mapRiverDbUnreadCounts } from '../lib/riverdb/signals-view-model.mjs';

const SIGNALS_RIVER_AI_FEATURES = Object.freeze([
  { id: 'assistant', label: 'Nova · assistente', category: 'assistant', description: 'Scrittura, traduzioni e aiuto dentro Signals.', freshness: 0.8, quality: 1 },
  { id: 'enigma', label: 'ENIGMA · privacy', category: 'privacy', description: 'Protezione delle conversazioni con consenso reciproco.', freshness: 0.9, quality: 1 },
  { id: 'morse', label: 'Morse · Walkie', category: 'tools', description: 'Strumenti vocali e comunicazione alternativa.', freshness: 0.7, quality: 0.9 },
  { id: 'meetings', label: 'RiverMeet · Riunioni', category: 'collaboration', description: 'Incontri audio e video nei gruppi.', freshness: 0.9, quality: 0.9 },
  { id: 'calls', label: 'Chiamate audio e video', category: 'communication', description: 'Avvia una chiamata dalla conversazione aperta.', freshness: 0.9, quality: 1 },
  { id: 'area51', label: 'AREA51 · Top Secret', category: 'discovery', description: 'Apri l’area riservata e gli strumenti speciali.', freshness: 0.9, quality: 0.9 },
  { id: 'scrollchat', label: 'ScrollChat', category: 'video', description: 'Video, storie e contenuti della community.', freshness: 0.9, quality: 0.9, href: '/scrollchat' },
  { id: 'relax', label: 'Karma · Zen Relax', category: 'wellbeing', description: 'Mandala, relax e momenti di pausa.', freshness: 0.8, quality: 0.9, href: '/karma-zen-relax.html' },
  { id: 'community', label: 'Comunità RiverSpend', category: 'community', description: 'Scopri persone e contenuti della rete.', freshness: 0.8, quality: 0.9, href: '/riverspend-social-network' },
  { id: 'shop', label: 'RiverSpendShop', category: 'shopping', description: 'Esplora il marketplace RiverSpend.', freshness: 0.8, quality: 0.9, href: '/' }
]);

function getSignalsWallpaperBackground(customWallpaper, wallpaperPreset, brightness) {
  const dim = Math.max(0, Math.min(1, (100 - Number(brightness || 78)) / 100));
  const overlay = 'linear-gradient(rgba(0,0,0,' + dim + '), rgba(0,0,0,' + dim + '))';
  const presets = {
    stadium: 'linear-gradient(145deg, rgba(2,8,14,.92), rgba(12,35,48,.84)), radial-gradient(ellipse at 50% 100%, #17634e, #06131b 68%)',
    dojo: 'linear-gradient(145deg, rgba(2,8,14,.9), rgba(30,12,8,.82)), repeating-linear-gradient(135deg, #392016 0 2px, #120d0b 2px 12px)',
    ocean: 'linear-gradient(145deg, rgba(2,8,14,.86), rgba(4,38,57,.8)), radial-gradient(ellipse at 30% 20%, #087e8b, #041a2b 75%)',
    forest: 'linear-gradient(145deg, rgba(2,8,14,.9), rgba(7,28,18,.84)), radial-gradient(ellipse at 70% 20%, #285c3c, #06140d 72%)',
    plain: 'linear-gradient(145deg, #05090d, #101820)',
    galaxy: 'radial-gradient(ellipse at 70% 15%, rgba(84,42,130,.34), transparent 45%), radial-gradient(ellipse at 15% 80%, rgba(0,116,140,.22), transparent 42%), linear-gradient(145deg, #05090d, #10101f)'
  };
  const background = customWallpaper ? 'linear-gradient(rgba(2,8,14,.78), rgba(2,8,14,.88)), url(' + JSON.stringify(customWallpaper) + ')' : (presets[wallpaperPreset] || presets.galaxy);
  return overlay + ', ' + background;
}
function SignalsAvatar({ appearance, fallback, label }) {
  return <div className="signals-holo-avatar" title={label}>{appearance?.avatar_kind === 'photo' && appearance?.avatarUrl ? <img src={appearance.avatarUrl} alt={label} /> : <span>{appearance?.avatar_preset || fallback}</span>}</div>;
}

export default function SpaceSignals() {
  // TEMPORARY CEO/testing release: premium gates and checkout are disabled on this PR preview.
  const SIGNALS_TEMPORARY_FREE_ACCESS = true;
  const [user, setUser] = useState(null);
  const riverDbSignalsEnabled = process.env.NEXT_PUBLIC_RIVERDB_SIGNALS_ENABLED === 'true';
  const riverDbSignals = useMemo(() => createRiverDbSignalsClient({ getAccessToken: async () => {
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    return data?.session?.access_token || null;
  } }), []);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
  const [myAppearance, setMyAppearance] = useState({ avatar_kind: 'preset', avatar_preset: '🌊', avatar_path: null, beam_color: 'cyan' });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState('');
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const [appearanceBusy, setAppearanceBusy] = useState(false);
  useEffect(() => {
    if (!coverFile) { setCoverPreviewUrl(''); return; }
    const previewUrl = URL.createObjectURL(coverFile);
    setCoverPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [coverFile]);
  useEffect(() => {
    if (!avatarFile) { setAvatarPreviewUrl(''); return; }
    const previewUrl = URL.createObjectURL(avatarFile);
    setAvatarPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [avatarFile]);
  const [statuses, setStatuses] = useState([]);
  const [viewStatus, setViewStatus] = useState(null);
  const [statusCaption, setStatusCaption] = useState('');
  const [statusFile, setStatusFile] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [unreadBadgeCount, setUnreadBadgeCount] = useState(0);
  const [notificationPermission, setNotificationPermission] = useState('default');
  const [pushSubscriptionReady, setPushSubscriptionReady] = useState(false);
  const [incomingToast, setIncomingToast] = useState('');
  const [messages, setMessages] = useState([]);
  const [beamSignal, setBeamSignal] = useState(null);
  const [active, setActive] = useState('');
  const [draft, setDraft] = useState('');
  const [editingMessage, setEditingMessage] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [stickerCategory, setStickerCategory] = useState('siamesi');
  const stickerSets = {
    siamesi:['🐱','😻','😽','😹','😿','😾','🐾','🐈'],
    felini:['🐈','🐈‍⬛','🦁','🐯','🐅','🐆','😺','😸'],
    cani:['🐶','🐕','🐩','🦮','🐕‍🦺','🐾','🦴','🐶'],
    selvatici:['🦁','🐯','🐘','🐼','🦒','🦓','🐻','🦍','🦊','🦝','🦛','🦏'],
    volatili:['🦅','🦉','🦜','🦚','🦩','🦆','🐧','🐦','🦢','🐤','🪶','🦃'],
    dinosauri:['🦖','🦕','🥚','🌋','🦴','🦖','🦕','🔥'],
    fantasy:['🐉','🐲','👹','👺','👾','👻','🧌','🦄','🐉','✨','🔥','💜'],
    spazio:['🤖','👽','🛸','🚀','🪐','🌌','👾','🛰️','🤖','💫','⭐','🌠']
  };
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [pwaUpdateAvailable, setPwaUpdateAvailable] = useState(false);
  const [pwaCanApplyUpdate, setPwaCanApplyUpdate] = useState(false);
  const [pwaUpdateApplying, setPwaUpdateApplying] = useState(false);
  const [installMessage, setInstallMessage] = useState('');
  const [installPanelOpen, setInstallPanelOpen] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [attachment, setAttachment] = useState(null);
  const [mediaUrls, setMediaUrls] = useState({});
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState('');
  const [moneyAction, setMoneyAction] = useState('');
  const [moneyAmount, setMoneyAmount] = useState('');
  const [moneyReason, setMoneyReason] = useState('');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [signalsMenuOpen, setSignalsMenuOpen] = useState(false);
  const [themeMode, setThemeMode] = useState('dark');
  const [resolvedTheme, setResolvedTheme] = useState('dark');
  const [customWallpaper, setCustomWallpaper] = useState('');
  const [wallpaperPreset, setWallpaperPreset] = useState('galaxy');
  const [appIconFinish, setAppIconFinish] = useState('gold');
  const [visualSettings, setVisualSettings] = useState({ accent: '#20c6d2', font: 'system', fontSize: 'normal', texture: 'none', brightness: 78 });
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [groupInitialMessage, setGroupInitialMessage] = useState('');
  const [groupMemberSearch, setGroupMemberSearch] = useState('');
  const [groupSearchResults, setGroupSearchResults] = useState([]);
  const [groupSelectedIds, setGroupSelectedIds] = useState([]);
  const [groupSearchBusy, setGroupSearchBusy] = useState(false);
  const [groupManageOpen, setGroupManageOpen] = useState(false);
  const [groupManageMembers, setGroupManageMembers] = useState([]);
  const [groupManageBusy, setGroupManageBusy] = useState(false);
  const [groupRosterSearch, setGroupRosterSearch] = useState('');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantDraft, setAssistantDraft] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantError, setAssistantError] = useState('');
  const [riverAiPanelOpen, setRiverAiPanelOpen] = useState(false);
  const [riverAiEnabled, setRiverAiEnabled] = useState(false);
  const [riverAiMode, setRiverAiMode] = useState('balanced');
  const [riverAiMutedCategories, setRiverAiMutedCategories] = useState([]);
  const [riverAiEvents, setRiverAiEvents] = useState([]);
  const [riverAiPreferencesLoading, setRiverAiPreferencesLoading] = useState(false);
  const [riverAiPreferencesSaving, setRiverAiPreferencesSaving] = useState(false);
  const [fieldToolsOpen, setFieldToolsOpen] = useState(false);
  const [fieldToolsTab, setFieldToolsTab] = useState('nato');
  const [area51Open, setArea51Open] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState(null);
  const [enigmaConsents, setEnigmaConsents] = useState([]);
  const [enigmaBusy, setEnigmaBusy] = useState(false);
  const [lifetimeUnlocked, setLifetimeUnlocked] = useState(false);
  const signalsUnlocked = SIGNALS_TEMPORARY_FREE_ACCESS || lifetimeUnlocked;
  const [entitlementReady, setEntitlementReady] = useState(false);
  const [entitlementLoading, setEntitlementLoading] = useState(false);
  const [paymentsAvailable, setPaymentsAvailable] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeBusy, setUpgradeBusy] = useState(false);
  const [upgradeMessage, setUpgradeMessage] = useState('');
  const [selectedSignalsPlan, setSelectedSignalsPlan] = useState('silver');
  const upgradeReturnHandledRef = useRef('');
  const recorderRef = useRef(null);
  const messagesEndRef = useRef(null);
  const mediaUrlsRef = useRef({});
  const messageLoadSequenceRef = useRef(0);
  const riverDbSyncCursorRef = useRef({});
  const pendingMessageIdRef = useRef(null);
  const pendingMessageFingerprintRef = useRef(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callInfo, setCallInfo] = useState(null);
  const [callStatus, setCallStatus] = useState('');
  const [callError, setCallError] = useState('');
  const [groupMeetingOpen, setGroupMeetingOpen] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const callRef = useRef(null);
  const incomingCallRef = useRef(null);
  const callTimeoutRef = useRef(null);
  const incomingTimeoutRef = useRef(null);
  const processedCallSignalIdsRef = useRef(new Set());
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('racShare') !== '1') return;
      const raw = window.localStorage.getItem('riverspace-rac-pending-share');
      if (!raw) return;
      const payload = JSON.parse(raw);
      const messages = Array.isArray(payload?.messages) ? payload.messages.slice(0, 20) : [];
      if (!messages.length) return;
      const bundle = messages.map((item, index) => {
        const heading = item.title || 'Messaggio RAC ' + (index + 1);
        return '👽 ' + heading + '\n' + (item.original || '') + '\nRAC: ' + (item.rac || '');
      }).join('\n\n');
      setGroupInitialMessage('MESSAGGI CONDIVISI · RIVER ALIEN CODE\n\n' + bundle);
      setGroupNameDraft('Condivisione RAC');
      setGroupDialogOpen(true);
      setNotice(messages.length + ' messaggi RAC pronti per l’invio a più utenti. Seleziona i destinatari.');
      window.localStorage.removeItem('riverspace-rac-pending-share');
      window.history.replaceState({}, '', window.location.pathname);
    } catch (shareError) {
      setError('Non è stato possibile recuperare il pacchetto RAC da condividere.');
    }
  }, []);

  useEffect(() => {
    let savedMode = 'dark';
    try {
      const stored = window.localStorage.getItem('riverspace-signals-theme');
      if (['light', 'dark', 'system'].includes(stored)) savedMode = stored;
      setCustomWallpaper(window.localStorage.getItem('riverspace-signals-wallpaper') || '');
      const savedWallpaperPreset = window.localStorage.getItem('riverspace-signals-wallpaper-preset');
      if (['galaxy','stadium','dojo','ocean','forest','plain'].includes(savedWallpaperPreset)) setWallpaperPreset(savedWallpaperPreset);
      const savedIconFinish = window.localStorage.getItem('riverspace-signals-app-icon');
      if (['bronze','silver','gold','rose-gold','platinum','diamond','amethyst','ruby','sapphire','emerald','aqua','rainbow','obsidian'].includes(savedIconFinish)) setAppIconFinish(savedIconFinish);
      const savedVisualSettings = window.localStorage.getItem('riverspace-signals-visual-settings');
      if (savedVisualSettings) { try { setVisualSettings(v => ({ ...v, ...JSON.parse(savedVisualSettings) })); } catch {} }
    } catch {}
    setThemeMode(savedMode);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => setResolvedTheme(savedMode === 'system' ? (media.matches ? 'dark' : 'light') : savedMode);
    applyTheme();
    const onSystemThemeChange = () => { if (savedMode === 'system') applyTheme(); };
    media.addEventListener?.('change', onSystemThemeChange);
    return () => media.removeEventListener?.('change', onSystemThemeChange);
  }, []);

  const appIconFinishes = [
    {id:'bronze',name:'Bronzo',base:'#8c4b24',light:'#f5bd83',dark:'#3b1d12'},
    {id:'silver',name:'Argento',base:'#aebbc7',light:'#ffffff',dark:'#53616e'},
    {id:'gold',name:'Oro',base:'#c58b22',light:'#fff0a8',dark:'#67420a'},
    {id:'rose-gold',name:'Oro rosa',base:'#c77b78',light:'#ffe0d3',dark:'#713b45'},
    {id:'platinum',name:'Platino',base:'#d8e1e8',light:'#ffffff',dark:'#71808d'},
    {id:'diamond',name:'Diamante',base:'#8ce8f5',light:'#ffffff',dark:'#286b94'},
    {id:'amethyst',name:'Ametista',base:'#8748d8',light:'#e6c6ff',dark:'#32105e'},
    {id:'ruby',name:'Rubino',base:'#d62855',light:'#ffc0d0',dark:'#650d2a'},
    {id:'sapphire',name:'Zaffiro',base:'#176bd1',light:'#a8dcff',dark:'#08265f'},
    {id:'emerald',name:'Smeraldo',base:'#159b68',light:'#a8ffd6',dark:'#06452f'},
    {id:'aqua',name:'Acquamarina',base:'#19b9c5',light:'#c5ffff',dark:'#07546b'},
    {id:'rainbow',name:'Cristallo arcobaleno',base:'#b17cff',light:'#ffffff',dark:'#235cc4'},
    {id:'obsidian',name:'Ossidiana',base:'#222832',light:'#cbd5e1',dark:'#05070b'}
  ];
  function appIconSvg(finishId) {
    const f = appIconFinishes.find(item => item.id === finishId) || appIconFinishes[2];
    const gradient = finishId === 'rainbow' ? '<stop offset="0" stop-color="#ff5c8a"/><stop offset=".33" stop-color="#f8d45c"/><stop offset=".66" stop-color="#55d6c2"/><stop offset="1" stop-color="#8d75ff"/>' : '<stop offset="0" stop-color="' + f.light + '"/><stop offset=".48" stop-color="' + f.base + '"/><stop offset="1" stop-color="' + f.dark + '"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' + gradient + '</linearGradient><radialGradient id="shine"><stop stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><filter id="s"><feGaussianBlur stdDeviation="7"/></filter></defs><rect width="512" height="512" rx="112" fill="#07111d"/><rect x="18" y="18" width="476" height="476" rx="100" fill="url(#g)" stroke="#fff" stroke-opacity=".7" stroke-width="8"/><circle cx="180" cy="130" r="180" fill="url(#shine)"/><path d="M105 295 C105 205 171 145 256 145 C341 145 407 205 407 295 C407 375 343 423 256 423 C222 423 192 414 165 396 L105 414 L124 354 C112 336 105 316 105 295Z" fill="#07111d" fill-opacity=".72" stroke="#fff" stroke-width="19" stroke-linejoin="round"/><path d="M169 305 C169 247 206 209 257 209 C307 209 344 247 344 305" fill="none" stroke="url(#g)" stroke-width="26" stroke-linecap="round"/><path d="M198 337 L314 221" stroke="#fff" stroke-width="20" stroke-linecap="round"/><path d="M256 221 L256 337" stroke="#fff" stroke-width="17" stroke-linecap="round" opacity=".92"/><path d="M220 280 L291 280" stroke="#fff" stroke-width="17" stroke-linecap="round" opacity=".92"/><path d="M375 78 L375 137 M346 107 L404 107" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="M34 140 Q256 5 478 140" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="9"/></svg>';
  }
  function chooseAppIcon(finishId) {
    setAppIconFinish(finishId);
    try { window.localStorage.setItem('riverspace-signals-app-icon', finishId); } catch {}
    setNotice('Finitura icona selezionata. Puoi scaricare l’icona per usarla come collegamento personalizzato.');
  }
  function downloadAppIcon() {
    const svg = appIconSvg(appIconFinish);
    const blob = new Blob([svg], {type:'image/svg+xml'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = 'spacesignals-' + appIconFinish + '.svg';
    document.body.appendChild(link); link.click(); link.remove();
    URL.revokeObjectURL(url);
  }

  function updateVisualSetting(key, value) {
    setVisualSettings(current => {
      const next = { ...current, [key]: value };
      try { window.localStorage.setItem('riverspace-signals-visual-settings', JSON.stringify(next)); } catch {}
      return next;
    });
  }
  function resetVisualSettings() {
    const defaults = { accent: '#20c6d2', font: 'system', fontSize: 'normal', texture: 'none', brightness: 78 };
    setVisualSettings(defaults);
    try { window.localStorage.setItem('riverspace-signals-visual-settings', JSON.stringify(defaults)); } catch {}
    setNotice('Aspetto ripristinato ai valori iniziali.');
  }

  function chooseWallpaperPreset(preset) {
    if (!['galaxy','stadium','dojo','ocean','forest','plain'].includes(preset)) return;
    setWallpaperPreset(preset);
    try { window.localStorage.setItem('riverspace-signals-wallpaper-preset', preset); } catch {}
    setNotice('Stile dello sfondo aggiornato.');
  }

  function saveCustomWallpaper(file) {
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) { setError('Scegli un’immagine JPG, PNG o WebP.'); return; }
    if (file.size > 3 * 1024 * 1024) { setError('Per lo sfondo scegli un’immagine fino a 3 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const dataUrl = String(reader.result || '');
        window.localStorage.setItem('riverspace-signals-wallpaper', dataUrl);
        setCustomWallpaper(dataUrl);
        setNotice('Il tuo sfondo personale è stato applicato su questo dispositivo.');
      } catch {
        setError('Immagine troppo grande per la memoria disponibile del dispositivo.');
      }
    };
    reader.onerror = () => setError('Non è stato possibile leggere questa immagine.');
    reader.readAsDataURL(file);
  }
  function clearCustomWallpaper() {
    try { window.localStorage.removeItem('riverspace-signals-wallpaper'); } catch {}
    setCustomWallpaper('');
    setNotice('Sfondo predefinito ripristinato.');
  }

  const chooseTheme = (mode) => {
    if (!['light', 'dark', 'system'].includes(mode)) return;
    setThemeMode(mode);
    try { window.localStorage.setItem('riverspace-signals-theme', mode); } catch {}
    if (mode === 'system') setResolvedTheme(window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    else setResolvedTheme(mode);
  };

  const activeConversation = conversations.find(c => c.id === active);
  const otherId = activeConversation && activeConversation.conversation_type !== 'group'
    ? (activeConversation.participant_one === user?.id ? activeConversation.participant_two : activeConversation.participant_one)
    : '';
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const otherIdRef = useRef(otherId);
  otherIdRef.current = otherId;
  const otherProfile = profiles.find(p => p.id === otherId);
  const enigmaActive = activeConversation?.conversation_type !== 'group' && isEnigmaConsentActive(enigmaConsents, active, user?.id, otherId);
  const myEnigmaConsent = activeConversation?.conversation_type !== 'group' && isEnigmaConsentActive(enigmaConsents, active, user?.id);

  useEffect(() => {
    const canReloadNow = () => (
      !callRef.current &&
      !incomingCallRef.current &&
      !callInfo &&
      !incomingCall &&
      !draft.trim() &&
      !attachment &&
      !uploading &&
      !recording &&
      !assistantDraft.trim() &&
      !assistantBusy &&
      !busy &&
      !upgradeBusy &&
      !statusBusy
    );
    window.__rsSignalsCanReload = canReloadNow;
    setPwaCanApplyUpdate(canReloadNow());
    window.dispatchEvent(new Event('riversignals:safe-to-update'));
    return () => {
      delete window.__rsSignalsCanReload;
    };
  }, [callInfo, incomingCall, draft, attachment, uploading, recording, assistantDraft, assistantBusy, busy, upgradeBusy, statusBusy]);

  useEffect(() => {
    const onUpdateAvailable = () => setPwaUpdateAvailable(true);
    if (window.__riverspendPwaUpdateAvailable) onUpdateAvailable();
    window.addEventListener('riverspend:pwa-update-available', onUpdateAvailable);
    return () => window.removeEventListener('riverspend:pwa-update-available', onUpdateAvailable);
  }, []);

  function applyAvailablePwaUpdate() {
    if (!pwaUpdateAvailable || pwaUpdateApplying) return;
    if (!pwaCanApplyUpdate) return;
    const apply = window.__riverspendApplyPwaUpdate;
    if (typeof apply !== 'function' || !apply()) {
      setNotice('Aggiornamento rilevato, ma il download non è ancora pronto. Riproveremo automaticamente.');
      return;
    }
    setPwaUpdateApplying(true);
  }

  useEffect(() => {
    if (typeof Notification !== 'undefined') setNotificationPermission(Notification.permission);
  }, []);

  function decodeVapidPublicKey(value) {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }

  async function enableSignalsNotifications() {
    if (typeof Notification === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setNotice('Questo browser non supporta le notifiche push Signals.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission !== 'granted') {
        setNotice('Le notifiche sono bloccate. Puoi abilitarle dalle impostazioni del browser o del dispositivo.');
        return;
      }
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Accedi a Signals prima di attivare le notifiche.');
      const keyResponse = await fetch('/api/signals/push/key');
      const keyResult = await keyResponse.json().catch(() => ({}));
      if (!keyResponse.ok || !keyResult.publicKey) throw new Error(keyResult.error || 'Chiave pubblica VAPID non configurata sul server.');
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidPublicKey(keyResult.publicKey)
        });
      }
      const saveResponse = await fetch('/api/signals/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ subscription: subscription.toJSON() })
      });
      const saveResult = await saveResponse.json().catch(() => ({}));
      if (!saveResponse.ok) throw new Error(saveResult.error || 'Registrazione push non riuscita.');
      setPushSubscriptionReady(true);
      setNotice('Notifiche push Signals attivate su questo dispositivo.');
      await registration.showNotification('SpaceSignals', {
        body: 'Questo dispositivo è pronto a ricevere messaggi e chiamate.',
        icon: '/icons/riverspace-signals-192.svg?v=20261209-gold-static',
        badge: '/icons/riverspace-signals-192.svg?v=20261209-gold-static',
        tag: 'signals-notifications-enabled'
      });
    } catch (error) {
      setNotice(error?.message || 'Non è stato possibile attivare le notifiche push.');
    }
  }

  useEffect(() => {
    if (!user || typeof window === 'undefined' || typeof Notification === 'undefined' ||
        Notification.permission !== 'granted' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushSubscriptionReady(false);
      return;
    }
    let alive = true;
    (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) return;
        const keyResponse = await fetch('/api/signals/push/key');
        const keyResult = await keyResponse.json().catch(() => ({}));
        if (!keyResponse.ok || !keyResult.publicKey) return;
        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidPublicKey(keyResult.publicKey)
        });
        const response = await fetch('/api/signals/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ subscription: subscription.toJSON() })
        });
        if (response.ok && alive) setPushSubscriptionReady(true);
      } catch (error) {
        console.warn('Signals push subscription restore:', error?.message || error);
      }
    })();
    return () => { alive = false; };
  }, [user]);

  async function dispatchSignalsPush(kind, id) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token || !id) return;
      const dispatchUrl = kind === 'riverdb-call'
        ? '/api/riverdb/signals/call-push-dispatch'
        : kind === 'riverdb-message'
          ? '/api/riverdb/signals/message-push-dispatch'
          : '/api/signals/push/dispatch';
      const response = await fetch(dispatchUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ kind: kind === 'riverdb-call' ? 'call' : kind === 'riverdb-message' ? 'message' : kind, id })
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        console.warn('Signals push dispatch unavailable:', result.error || response.status);
      }
    } catch (error) {
      console.warn('Signals push dispatch unavailable:', error?.message || error);
    }
  }

  function openLifetimeUpgrade(feature) {
    if (SIGNALS_TEMPORARY_FREE_ACCESS) {
      setNotice((feature ? feature + ': ' : '') + 'Accesso di collaudo temporaneo attivo. Tutte le funzioni sono disponibili senza pagamento.');
      return;
    }
    setUpgradeMessage(feature
      ? feature + ' è una funzione Signals Premium. Con 2 € una sola volta sblocchi tutto per sempre.'
      : 'Sblocca per sempre tutte le funzioni avanzate di SpaceSignals con un unico pagamento di 2 €.');
    setUpgradeOpen(true);
  }

  function requireLifetimeUnlock(feature) {
    if (SIGNALS_TEMPORARY_FREE_ACCESS || lifetimeUnlocked) return true;
    openLifetimeUpgrade(feature);
    return false;
  }

  async function beginLifetimePurchase() {
    if (upgradeBusy) return;
    if (!paymentsAvailable) { setUpgradeMessage(paymentMessage || 'Pagamento non ancora attivato.'); return; }
    setUpgradeBusy(true); setUpgradeMessage('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Accedi al tuo account Signals prima di acquistare la licenza.');
      const response = await fetch('/api/signals/upgrade/paypal/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({})
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error || 'Pagamento Signals non disponibile.');
      if (result.unlocked || result.alreadyUnlocked) {
        setLifetimeUnlocked(true); setUpgradeOpen(false);
        setNotice('Licenza SpaceSignals a vita già attiva su questo account.');
        return;
      }
      if (!result.approvalUrl) throw new Error('PayPal non ha restituito il link di pagamento.');
      window.location.assign(result.approvalUrl);
    } catch (e) {
      setUpgradeMessage(e?.message || 'Non è stato possibile avviare il pagamento.');
    } finally {
      setUpgradeBusy(false);
    }
  }


  function stopActiveCall(notify = false) {
    const call = callRef.current;
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    if (incomingTimeoutRef.current) clearTimeout(incomingTimeoutRef.current);
    callTimeoutRef.current = null;
    incomingTimeoutRef.current = null;
    if (notify && call) {
      sendCallSignal(call, 'hangup', {}).catch(() => {});
    }
    callRef.current = null;
    if (call?.pc) {
      call.pc.onicecandidate = null;
      call.pc.ontrack = null;
      call.pc.onconnectionstatechange = null;
      try { call.pc.close(); } catch {}
    }
    for (const stream of [call?.localStream, call?.remoteStream]) {
      stream?.getTracks?.().forEach(track => { try { track.stop(); } catch {} });
    }
    setLocalStream(null);
    setRemoteStream(null);
    setCallInfo(null);
    setCallStatus('');
    setCallError('');
    setMicMuted(false);
    setCameraOff(false);
  }

  async function requestRiverDbCallSignals(method, body, query = {}) {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const token = sessionData?.session?.access_token;
    if (!token) throw new Error('Accedi a SpaceSignals per continuare.');
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null) params.set(key, String(value));
    const response = await fetch('/api/riverdb/signals/call-signals' + (params.size ? '?' + params.toString() : ''), {
      method,
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Segnalazione chiamata RiverDB non disponibile.');
    return result;
  }

  async function sendCallSignal(call, eventType, payload) {
    if (!call?.conversationId || !call?.peerId || !call?.callId) throw new Error('Sessione chiamata non valida.');
    if (riverDbSignalsEnabled) {
      const result = await requestRiverDbCallSignals('POST', {
        conversationId: call.conversationId,
        callId: call.callId,
        recipientId: call.peerId,
        eventType,
        payload: payload || {}
      });
      if (eventType === 'invite' && result?.signal?.id) {
        void dispatchSignalsPush('riverdb-call', result.signal.id);
      }
      return;
    }
    const signalId = createCallId();
    const { error: signalError } = await supabase.from('rs_chat_call_signals').insert({
      id: signalId,
      conversation_id: call.conversationId,
      call_id: call.callId,
      sender_id: user?.id,
      recipient_id: call.peerId,
      event_type: eventType,
      payload: payload || {}
    });
    if (signalError) throw signalError;
    if (eventType === 'invite') void dispatchSignalsPush('call', signalId);
  }

  async function createCallPeerConnection(call) {
    if (typeof RTCPeerConnection === 'undefined') throw new Error('Questo browser non supporta WebRTC.');
    let iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (token) {
        const response = await fetch('/api/signals/turn-credentials', {
          headers: { Authorization: 'Bearer ' + token }
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && Array.isArray(result.iceServers) && result.iceServers.length) iceServers = result.iceServers;
      }
    } catch (turnError) {
      console.warn('Signals TURN credentials unavailable; using STUN:', turnError?.message || turnError);
    }
    const pc = new RTCPeerConnection({ iceServers });
    call.pc = pc;
    call.localStream.getTracks().forEach(track => pc.addTrack(track, call.localStream));
    pc.onicecandidate = event => {
      if (event.candidate && callRef.current === call) {
        sendCallSignal(call, 'ice', { candidate: event.candidate.toJSON() })
          .catch(e => setCallError('Invio del collegamento di rete non riuscito: ' + (e.message || 'errore')));
      }
    };
    pc.ontrack = event => {
      if (callRef.current !== call) return;
      const stream = event.streams?.[0] || call.remoteStream || new MediaStream();
      if (!event.streams?.[0] && event.track && !stream.getTracks().some(track => track.id === event.track.id)) stream.addTrack(event.track);
      call.remoteStream = stream;
      setRemoteStream(stream);
    };
    pc.onconnectionstatechange = () => {
      if (callRef.current !== call) return;
      if (pc.connectionState === 'connected') {
        if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = null;
        setCallStatus('connected');
        setCallError('');
      } else if (pc.connectionState === 'failed') {
        setCallStatus('failed');
        setCallError('Connessione non riuscita. La rete potrebbe richiedere un server TURN.');
      } else if (pc.connectionState === 'disconnected') {
        setCallStatus('reconnecting');
        if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = setTimeout(() => {
          if (callRef.current === call && call.pc?.connectionState === 'disconnected') {
            setCallError('Connessione interrotta.');
            stopActiveCall(true);
          }
        }, 12000);
      }
    };
    return pc;
  }

  function createCallId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    return hex.slice(0,8) + '-' + hex.slice(8,12) + '-' + hex.slice(12,16) + '-' + hex.slice(16,20) + '-' + hex.slice(20);
  }

  function armCallConnectionTimeout(call) {
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    callTimeoutRef.current = setTimeout(() => {
      if (callRef.current === call && call.pc?.connectionState !== 'connected') {
        setCallError('Non è stato possibile stabilire la connessione. Verifica rete e server TURN.');
        stopActiveCall(true);
      }
    }, 30000);
  }

  async function startCall(kind) {
    if (!user || !activeConversation || activeConversation.conversation_type === 'group' || !otherId) {
      setError('Le chiamate sono disponibili nelle conversazioni private uno-a-uno.');
      return;
    }
    if (callRef.current || incomingCallRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Il dispositivo o il browser non consente l’accesso a microfono e fotocamera. Apri Signals tramite HTTPS.');
      return;
    }
    setError(''); setCallError('');
    const call = {
      callId: createCallId(),
      conversationId: active,
      peerId: otherId,
      kind,
      role: 'caller',
      pc: null,
      localStream: null,
      remoteStream: null,
      pendingCandidates: []
    };
    callRef.current = call;
    setCallInfo({ kind, peerId: otherId, conversationId: active, role: 'caller' });
    setCallStatus('outgoing');
    try {
      call.localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: kind === 'video' ? { facingMode: 'user' } : false
      });
      if (callRef.current !== call) { call.localStream.getTracks().forEach(track => track.stop()); return; }
      setLocalStream(call.localStream);
      await createCallPeerConnection(call);
      await sendCallSignal(call, 'invite', { kind });
      callTimeoutRef.current = setTimeout(() => {
        if (callRef.current === call) {
          setCallError('Nessuna risposta. La chiamata è terminata.');
          stopActiveCall(true);
        }
      }, 45000);
    } catch (e) {
      stopActiveCall(false);
      setError('Avvio chiamata non riuscito: ' + (e?.message || 'controlla i permessi di microfono e fotocamera.'));
    }
  }

  async function acceptIncomingCall() {
    const incoming = incomingCallRef.current;
    if (!incoming || callRef.current) return;
    incomingCallRef.current = null;
    if (incomingTimeoutRef.current) clearTimeout(incomingTimeoutRef.current);
    incomingTimeoutRef.current = null;
    setIncomingCall(null);
    setActive(incoming.conversationId);
    setCallError('');
    const call = {
      callId: incoming.callId,
      conversationId: incoming.conversationId,
      peerId: incoming.peerId,
      kind: incoming.kind,
      role: 'callee',
      pc: null,
      localStream: null,
      remoteStream: null,
      pendingCandidates: []
    };
    callRef.current = call;
    setCallInfo({ kind: call.kind, peerId: call.peerId, conversationId: call.conversationId, role: 'callee' });
    setCallStatus('connecting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microfono e fotocamera richiedono un browser compatibile e HTTPS.');
      call.localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: call.kind === 'video' ? { facingMode: 'user' } : false
      });
      if (callRef.current !== call) { call.localStream.getTracks().forEach(track => track.stop()); return; }
      setLocalStream(call.localStream);
      await createCallPeerConnection(call);
      await sendCallSignal(call, 'accept', {});
      armCallConnectionTimeout(call);
    } catch (e) {
      await sendCallSignal(call, 'reject', { reason: 'media_permission_denied' }).catch(() => {});
      stopActiveCall(false);
      setError('Impossibile accettare la chiamata: ' + (e?.message || 'permessi non concessi.'));
    }
  }

  async function rejectIncomingCall() {
    const incoming = incomingCallRef.current;
    incomingCallRef.current = null;
    if (incomingTimeoutRef.current) clearTimeout(incomingTimeoutRef.current);
    incomingTimeoutRef.current = null;
    setIncomingCall(null);
    if (incoming) {
      await sendCallSignal({
        callId: incoming.callId,
        conversationId: incoming.conversationId,
        peerId: incoming.peerId
      }, 'reject', {}).catch(() => {});
    }
  }

  async function processCallSignal(signal) {
    if (!signal || signal.sender_id === user?.id) return;
    if (signal.id && processedCallSignalIdsRef.current.has(signal.id)) return;
    if (signal.id) processedCallSignalIdsRef.current.add(signal.id);
    const signalCall = {
      callId: signal.call_id,
      conversationId: signal.conversation_id,
      peerId: signal.sender_id
    };
    try {
      if (signal.event_type === 'invite') {
        if (incomingCallRef.current?.callId === signal.call_id) return;
        if (callRef.current || incomingCallRef.current) {
          await sendCallSignal(signalCall, 'busy', {});
          return;
        }
        const kind = signal.payload?.kind === 'video' ? 'video' : 'audio';
        const caller = profiles.find(profile => profile.id === signal.sender_id);
        const incoming = {
          callId: signal.call_id,
          conversationId: signal.conversation_id,
          peerId: signal.sender_id,
          kind,
          callerName: caller?.display_name || 'Contatto RiverSpend'
        };
        incomingCallRef.current = incoming;
        setIncomingCall(incoming);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate([450, 180, 450, 180, 700]);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          navigator.serviceWorker?.ready.then(registration => registration.showNotification(
            incoming.kind === 'video' ? 'Videochiamata SpaceSignals' : 'Chiamata SpaceSignals',
            {
              body: incoming.callerName + ' ti sta chiamando',
              icon: '/icons/riverspace-signals-192.svg?v=20261209-gold-static',
              badge: '/icons/riverspace-signals-192.svg?v=20261209-gold-static',
              tag: 'signals-call-' + incoming.callId,
              renotify: true,
              requireInteraction: true,
              vibrate: [450, 180, 450, 180, 700],
              actions: [{ action: 'answer', title: 'Rispondi' }, { action: 'reject', title: 'Rifiuta' }],
              data: { kind: 'signals-call', callId: incoming.callId, url: '/riverspace-signals' }
            }
          )).catch(() => {});
        }
        incomingTimeoutRef.current = setTimeout(() => {
          if (incomingCallRef.current?.callId === incoming.callId) rejectIncomingCall().catch(() => {});
        }, 45000);
        return;
      }
      const call = callRef.current;
      if (!call || call.callId !== signal.call_id || call.peerId !== signal.sender_id) return;
      if (signal.event_type === 'reject' || signal.event_type === 'busy' || signal.event_type === 'hangup') {
        const message = signal.event_type === 'reject' ? 'Chiamata rifiutata.' : signal.event_type === 'busy' ? 'Il contatto è già impegnato in un’altra chiamata.' : 'Chiamata terminata dal contatto.';
        stopActiveCall(false);
        setNotice(message);
        return;
      }
      if (signal.event_type === 'accept' && call.role === 'caller') {
        if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = null;
        setCallStatus('connecting');
        const offer = await call.pc.createOffer();
        await call.pc.setLocalDescription(offer);
        await sendCallSignal(call, 'offer', { sdp: call.pc.localDescription });
        armCallConnectionTimeout(call);
      } else if (signal.event_type === 'offer' && call.role === 'callee') {
        await call.pc.setRemoteDescription(new RTCSessionDescription(signal.payload.sdp));
        for (const candidate of call.pendingCandidates.splice(0)) await call.pc.addIceCandidate(new RTCIceCandidate(candidate));
        const answer = await call.pc.createAnswer();
        await call.pc.setLocalDescription(answer);
        await sendCallSignal(call, 'answer', { sdp: call.pc.localDescription });
      } else if (signal.event_type === 'answer' && call.role === 'caller') {
        await call.pc.setRemoteDescription(new RTCSessionDescription(signal.payload.sdp));
        for (const candidate of call.pendingCandidates.splice(0)) await call.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } else if (signal.event_type === 'ice' && signal.payload?.candidate) {
        if (call.pc?.remoteDescription) await call.pc.addIceCandidate(new RTCIceCandidate(signal.payload.candidate));
        else call.pendingCandidates.push(signal.payload.candidate);
      }
    } catch (e) {
      setCallError('Segnalazione WebRTC non riuscita: ' + (e?.message || 'errore'));
      stopActiveCall(true);
    } finally {
      if (signal.id) {
        if (riverDbSignalsEnabled) {
          requestRiverDbCallSignals('DELETE', { signalId: signal.id })
            .catch(error => console.warn('RiverDB call signal cleanup:', error?.message || error));
        } else {
          const { error: deleteError } = await supabase.from('rs_chat_call_signals').delete().eq('id', signal.id);
          if (deleteError) console.warn('Signals call signal cleanup:', deleteError.message);
        }
      }
    }
  }

  function toggleCallMicrophone() {
    const next = !micMuted;
    callRef.current?.localStream?.getAudioTracks().forEach(track => { track.enabled = !next; });
    setMicMuted(next);
  }

  function toggleCallCamera() {
    const next = !cameraOff;
    callRef.current?.localStream?.getVideoTracks().forEach(track => { track.enabled = !next; });
    setCameraOff(next);
  }

  useEffect(() => {
    const onServiceWorkerMessage = (event) => {
      const data = event.data || {};
      if (data.type !== 'RS_SIGNALS_CALL_ACTION') return;
      const incoming = incomingCallRef.current;
      if (!incoming || (data.callId && incoming.callId !== data.callId)) return;
      if (data.action === 'answer') acceptIncomingCall().catch(error => setCallError(error?.message || 'Impossibile rispondere alla chiamata.'));
      if (data.action === 'reject') rejectIncomingCall().catch(() => {});
    };
    navigator.serviceWorker?.addEventListener('message', onServiceWorkerMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onServiceWorkerMessage);
  }, []);

  useEffect(() => {
    if (!user) return;
    if (riverDbSignalsEnabled) {
      let stopped = false;
      let polling = false;
      // Rehydrate short-lived signaling events after a temporary offline period from RiverDB.
      const pollCallSignals = async () => {
        if (stopped || polling) return;
        polling = true;
        try {
          const result = await requestRiverDbCallSignals('GET', null, { limit: 50 });
          for (const signal of result.signals || []) {
            if (stopped) break;
            await processCallSignal(signal);
          }
        } catch (error) {
          if (!stopped) setCallError(error?.message || 'Segnalazioni chiamata non disponibili.');
        } finally {
          polling = false;
        }
      };
      pollCallSignals();
      const timer = setInterval(pollCallSignals, 1200);
      return () => { stopped = true; clearInterval(timer); };
    }
    // Legacy Supabase signaling remains available only while RiverDB is disabled.
    supabase.from('rs_chat_call_signals').delete()
      .or('sender_id.eq.' + user.id + ',recipient_id.eq.' + user.id)
      .lt('expires_at', new Date().toISOString())
      .then(({ error: pruneError }) => { if (pruneError) console.warn('Signals expired call cleanup:', pruneError.message); });
    const channel = supabase.channel('signals-call-signals-' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rs_chat_call_signals', filter: 'recipient_id=eq.' + user.id }, payload => {
        processCallSignal(payload.new).catch(e => setCallError(e?.message || 'Errore segnalazione chiamata.'));
      }).subscribe(status => {
        if (status !== 'SUBSCRIBED') return;
        supabase.from('rs_chat_call_signals').select('*').eq('recipient_id', user.id)
          .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: true }).limit(50)
          .then(({ data, error: pendingError }) => {
            if (pendingError) { console.warn('Signals pending call events:', pendingError.message); return; }
            (async () => {
              for (const signal of data || []) {
                try { await processCallSignal(signal); }
                catch (e) { setCallError(e?.message || 'Errore segnalazione chiamata.'); }
              }
            })();
          });
      });
    return () => { supabase.removeChannel(channel); };
  }, [user, riverDbSignalsEnabled]);

  useEffect(() => {
    if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream;
    if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
    if (remoteAudioRef.current && remoteStream) remoteAudioRef.current.srcObject = remoteStream;
  }, [localStream, remoteStream, callInfo?.kind]);

  useEffect(() => () => {
    if (callTimeoutRef.current) clearTimeout(callTimeoutRef.current);
    const call = callRef.current;
    callRef.current = null;
    try { call?.pc?.close(); } catch {}
    for (const stream of [call?.localStream, call?.remoteStream]) stream?.getTracks?.().forEach(track => { try { track.stop(); } catch {} });
  }, []);

  const loadStatuses = useCallback(async () => {
    if (!signalsUnlocked) { setStatuses([]); return; }
    const { data, error: e } = await supabase.from('rs_chat_statuses')
      .select('id,user_id,caption,media_path,media_type,created_at,expires_at')
      .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false });
    if (e) throw e;
    const rows = data || [];
    const media = await Promise.all(rows.map(async row => {
      if (!row.media_path) return { ...row, mediaUrl: '' };
      const { data: signed } = await supabase.storage.from('signals-status-media').createSignedUrl(row.media_path, 3600);
      return { ...row, mediaUrl: signed?.signedUrl || '' };
    }));
    setStatuses(media);
  }, [lifetimeUnlocked]);

  async function publishStatus() {
    if (!requireLifetimeUnlock('Stati e aggiornamenti')) return;
    if (!user || (!statusCaption.trim() && !statusFile) || statusBusy) return;
    setStatusBusy(true); setError('');
    let path = null;
    let type = 'text';
    if (statusFile) {
      type = statusFile.type.startsWith('video/') ? 'video' : 'image';
      path = user.id + '/' + Date.now() + '-' + statusFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-90);
      const { error: uploadError } = await supabase.storage.from('signals-status-media')
        .upload(path, statusFile, { contentType: statusFile.type, upsert: false });
      if (uploadError) { setError('Caricamento dello stato non riuscito: ' + uploadError.message); setStatusBusy(false); return; }
    }
    const { error: insertError } = await supabase.from('rs_chat_statuses').insert({
      user_id: user.id, caption: statusCaption.trim(), media_path: path, media_type: type
    });
    if (insertError) {
      if (path) await supabase.storage.from('signals-status-media').remove([path]);
      setError('Pubblicazione dello stato non riuscita: ' + insertError.message);
    } else {
      setStatusCaption(''); setStatusFile(null);
      await loadStatuses();
    }
    setStatusBusy(false);
  }

  const loadPeople = useCallback(async (uid) => {
    const rows=[]; let offset=0;
    for (;;) {
      const { data, error: e } = await supabase.from('profiles').select('id,display_name').neq('id', uid).order('display_name').order('id').range(offset, offset+999);
      if (e) throw e;
      rows.push(...(data || []));
      if (!data || data.length<1000) break;
      offset+=1000;
    }
    const ids = [...rows.map(row => row.id), uid];
    const { data: appearanceRows, error: appearanceError } = await supabase.from('rs_signals_profile_appearance').select('user_id,avatar_kind,avatar_preset,avatar_path,cover_path,beam_color').in('user_id', ids);
    if (appearanceError) throw appearanceError;
    const appearances = await Promise.all((appearanceRows || []).map(async item => {
      let avatarUrl = '';
      if (item.avatar_kind === 'photo' && item.avatar_path) {
        const { data: signed, error: signedError } = await supabase.storage.from('signals-avatars').createSignedUrl(item.avatar_path, 86400);
        if (signedError) throw signedError;
        avatarUrl = signed?.signedUrl || '';
      }
      let coverUrl = '';
      if (item.cover_path) {
        const { data: coverSigned, error: coverError } = await supabase.storage.from('signals-avatars').createSignedUrl(item.cover_path, 86400);
        if (coverError) throw coverError;
        coverUrl = coverSigned?.signedUrl || '';
      }
      return [item.user_id, { ...item, avatarUrl, coverUrl }];
    }));
    const byUser = Object.fromEntries(appearances);
    setProfiles(rows.map(row => ({ ...row, appearance: byUser[row.id] || null })));
    setMyAppearance(byUser[uid] || { avatar_kind: 'preset', avatar_preset: '🌊', avatar_path: null, cover_path: null, coverUrl: '', beam_color: 'cyan' });
  }, []);
  useEffect(() => {
    if ((!groupDialogOpen && !groupManageOpen) || !user) { setGroupSearchResults([]); return; }
    setGroupSearchBusy(true);
    const activeGroupMemberIds = new Set(groupManageMembers.filter(m => !m.left_at).map(m => m.user_id));
    const matches = profiles.filter(p => p.id !== user.id &&
      (p.display_name || 'Membro RiverSpend').toLowerCase().includes(groupMemberSearch.trim().toLowerCase()) &&
      (!groupManageOpen || !activeGroupMemberIds.has(p.id))
    ).slice(0,100);
    setGroupSearchResults(matches);
    setGroupSearchBusy(false);
  }, [groupDialogOpen, groupManageOpen, user, groupMemberSearch, profiles, groupManageMembers]);


  const loadConversations = useCallback(async (uid) => {
    if (riverDbSignalsEnabled) {
      const result = await riverDbSignals.listConversations({ limit: 100 });
      setConversations((result.conversations || []).map(mapRiverDbConversation));
      return;
    }
    const ids = [];
    let offset = 0;
    for (;;) {
      const { data: memberships, error: membershipError } = await supabase.from('rs_chat_conversation_members')
        .select('conversation_id').eq('user_id', uid).is('left_at', null)
        .order('conversation_id').range(offset, offset + 999);
      if (membershipError) throw membershipError;
      ids.push(...(memberships || []).map(row => row.conversation_id));
      if (!memberships || memberships.length < 1000) break;
      offset += 1000;
    }
    if (!ids.length) { setConversations([]); return; }

    // Batch the conversation lookup as well: PostgREST applies its row limit
    // to the result, not only to the membership query.
    const rows = [];
    for (let i = 0; i < ids.length; i += 500) {
      const batch = ids.slice(i, i + 500);
      const { data, error: e } = await supabase.from('rs_chat_conversations')
        .select('id,participant_one,participant_two,conversation_type,group_name,created_at,last_message_at')
        .in('id', batch)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (e) throw e;
      rows.push(...(data || []));
    }
    rows.sort((a, b) => {
      const messageTime = row => row.last_message_at ? Date.parse(row.last_message_at) : -1;
      const byMessage = messageTime(b) - messageTime(a);
      return byMessage || Date.parse(b.created_at) - Date.parse(a.created_at);
    });
    setConversations(rows);
  }, [riverDbSignalsEnabled, riverDbSignals]);

  useEffect(() => {
    const total = Object.values(unreadCounts).reduce((sum, count) => sum + (Number(count) || 0), 0);
    setUnreadBadgeCount(total);
    if (typeof navigator === 'undefined') return;
    if (total > 0 && typeof navigator.setAppBadge === 'function') {
      navigator.setAppBadge(total).catch(() => {});
    } else if (total === 0 && typeof navigator.clearAppBadge === 'function') {
      navigator.clearAppBadge().catch(() => {});
    }
    if (typeof document !== 'undefined') {
      document.title = (total > 0 ? '(' + Math.min(total, 99) + ') ' : '') + 'SpaceSignals · RiverSpend';
    }
  }, [unreadCounts]);

  const refreshUnreadCounts = useCallback(async (uid) => {
    if (!uid) { setUnreadCounts({}); return; }
    if (riverDbSignalsEnabled) {
      try {
        const result = await riverDbSignals.getUnreadCounts();
        setUnreadCounts(mapRiverDbUnreadCounts(result.unread || []));
      } catch (error) { console.warn('RiverDB unread count refresh:', error?.message || error); }
      return;
    }
    const { data, error: e } = await supabase.from('rs_chat_messages')
      .select('id,conversation_id').neq('sender_id', uid).is('read_at', null);
    if (e) { console.warn('Unread count refresh:', e.message); return; }
    const groupIds = new Set(conversationsRef.current.filter(c => c.conversation_type === 'group').map(c => c.id));
    const groupUnreadIds = (data || []).filter(row => groupIds.has(row.conversation_id)).map(row => row.id);
    let readGroupIds = new Set();
    if (groupUnreadIds.length) {
      const { data: receipts, error: receiptError } = await supabase.from('rs_chat_message_reads')
        .select('message_id').eq('user_id', uid).in('message_id', groupUnreadIds);
      if (receiptError) { console.warn('Group read receipts:', receiptError.message); }
      else readGroupIds = new Set((receipts || []).map(row => row.message_id));
    }
    const counts = {};
    for (const row of data || []) {
      if (groupIds.has(row.conversation_id) && readGroupIds.has(row.id)) continue;
      counts[row.conversation_id] = (counts[row.conversation_id] || 0) + 1;
    }
    setUnreadCounts(counts);
  }, [riverDbSignalsEnabled, riverDbSignals]);

  const loadMessages = useCallback(async (conversationId) => {
    const requestId = ++messageLoadSequenceRef.current;
    if (!conversationId) { setMessages([]); setMediaUrls({}); return; }
    if (riverDbSignalsEnabled) {
      if (user?.id) {
        await riverDbSignals.markConversationRead(conversationId);
        refreshUnreadCounts(user.id).catch(() => {});
      }
      let page = [], before = null;
      for (let pageIndex = 0; pageIndex < 3; pageIndex += 1) {
        const result = await riverDbSignals.listMessages(conversationId, { limit: 100, ...(before ? { before } : {}) });
        const rows = result.messages || [];
        page.push(...rows);
        if (rows.length < 100) break;
        before = rows[rows.length - 1]?.id;
        if (!before) break;
      }
      const mapped = page.map(mapRiverDbMessage).reverse();
      if (requestId === messageLoadSequenceRef.current) { setMessages(mapped); setMediaUrls({}); }
      return;
    }
    const { data, error: e } = await supabase.from('rs_chat_messages')
      .select('id,conversation_id,sender_id,body,created_at,read_at,edited_at,deleted_at,message_type,attachment_path,attachment_name,attachment_mime,attachment_size,metadata')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(300);
    if (e) throw e;
    // Mark incoming messages as read as soon as the active conversation is loaded.
    // This is scoped to the signed-in user and the currently open conversation.
    if (user?.id) {
      const unreadIds = (data || []).filter(message => message.sender_id !== user.id && !message.read_at).map(message => message.id);
      if (unreadIds.length) {
        const { error: readError } = await supabase.rpc('signals_mark_messages_read', { p_conversation_id: conversationId, p_message_ids: unreadIds });
        if (readError) console.warn('Signals read receipt update:', readError.message);
        else refreshUnreadCounts(user.id).catch(() => {});
      }
    }
    const media = {};
    const decoded = await Promise.all([...(data || [])].reverse().map(async message => {
      const row = { ...message, displayBody: message.body };
      if (isEnigmaCiphertext(message.body)) {
        if (conversationsRef.current.find(c => c.id === conversationId)?.conversation_type === 'group') {
          row.displayBody = '🔒 Messaggio cifrato di gruppo non supportato da questa versione: contenuto non decifrato.';
        } else {
          try {
            const peerId = message.sender_id === user?.id ? otherIdRef.current : message.sender_id;
            const peerDeviceId = message.sender_id === user?.id ? message.metadata?.enigma_recipient_device_id : message.metadata?.enigma_sender_device_id;
            row.displayBody = await decryptEnigmaText(supabase, user.id, conversationId, peerId, peerDeviceId, message.body);
          } catch { row.displayBody = '🔒 Messaggio ENIGMA: impossibile decifrare su questo dispositivo.'; }
        }
      }
      if (message.attachment_path) {
        let signedUrl = '';
        if (riverDbSignalsEnabled) {
          try {
            const signed = await riverDbSignals.getAttachmentUrl(message.id);
            signedUrl = signed?.url || '';
          } catch (signedError) {
            console.warn('Signals RiverDB attachment URL unavailable:', signedError?.message || signedError);
          }
        } else {
          const { data: signed, error: signedError } = await supabase.storage.from('signals-private-media').createSignedUrl(message.attachment_path, 3600);
          if (!signedError) signedUrl = signed?.signedUrl || '';
        }
        if (signedUrl) {
          if (message.metadata?.enigma && message.metadata?.enigma_file && conversationsRef.current.find(c => c.id === conversationId)?.conversation_type !== 'group') {
            try {
              const response = await fetch(signedUrl);
              if (!response.ok) throw new Error('Download cifrato non riuscito');
              const encryptedBlob = await response.blob();
              const peerId = message.sender_id === user?.id ? otherIdRef.current : message.sender_id;
              const peerDeviceId = message.sender_id === user?.id ? message.metadata.enigma_recipient_device_id : message.metadata.enigma_sender_device_id;
              const result = await decryptEnigmaFile(supabase, user.id, conversationId, peerId, peerDeviceId, encryptedBlob, message.metadata.enigma_file);
              media[message.id] = URL.createObjectURL(result.blob);
              row.attachment_name = result.meta.name; row.attachment_mime = result.meta.mime;
            } catch { row.displayBody = '🔒 Allegato ENIGMA: impossibile decifrare su questo dispositivo.'; }
          } else media[message.id] = signed.signedUrl;
        }
      }
      return row;
    }));
    if (requestId !== messageLoadSequenceRef.current) {
      Object.values(media).forEach(url => { if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url); });
      return;
    }
    const nextMediaValues = Object.values(media);
    Object.values(mediaUrlsRef.current).forEach(url => {
      if (typeof url === 'string' && url.startsWith('blob:') && !nextMediaValues.includes(url)) URL.revokeObjectURL(url);
    });
    mediaUrlsRef.current = media;
    setMessages(decoded); setMediaUrls(media);
  }, [user, refreshUnreadCounts, riverDbSignalsEnabled, riverDbSignals]);

  useEffect(() => {
    function beforeInstall(event) {
      event.preventDefault();
      window.__riverspendInstallPrompt = event;
      setInstallPrompt(event);
      if (window.location.search.includes('install=1')) setInstallPanelOpen(true);
    }
    function installed() {
      setInstallPrompt(null);
      setIsInstalled(true);
      setInstallMessage('SpaceSignals è stata installata sul dispositivo. Ora puoi aprirla dalla sua icona.');
    }
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    setIsInstalled(standalone);
    if (window.location.search.includes('install=1') && !standalone) setInstallPanelOpen(true);
    if (new URLSearchParams(window.location.search).get('tools') === '1') setNotice('Gli strumenti avanzati si sbloccano con la licenza Signals a vita.');
    const installReady = () => setInstallPrompt(window.__riverspendInstallPrompt || null);
    setInstallPrompt(window.__riverspendInstallPrompt || null);
    window.addEventListener('beforeinstallprompt', beforeInstall);
    window.addEventListener('riverspend:install-ready', installReady);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', beforeInstall);
      window.removeEventListener('riverspend:install-ready', installReady);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  async function installApp() {
    if (!installPrompt) {
      const isAndroid = /Android/i.test(navigator.userAgent);
      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const isChrome = /Chrome|CriOS/i.test(navigator.userAgent);
      if (isAndroid && isChrome) {
        setInstallMessage('Per installare SpaceSignals su Android: apri il menu ⋮ di Chrome (in alto a destra), scegli “Installa app” oppure “Aggiungi a schermata Home”, poi conferma. Non viene scaricato un APK: l’app si installa direttamente dal sito.');
      } else if (isIOS) {
        setInstallMessage('Su iPhone/iPad: apri questa pagina in Safari, tocca Condividi e scegli “Aggiungi alla schermata Home”.');
      } else {
        setInstallMessage('L’installazione automatica non è disponibile in questo browser. Apri il menu del browser e cerca “Installa app” o “Aggiungi alla schermata Home”. SpaceSignals è una PWA: non viene scaricato un file APK.');
      }
      return;
    }
    try {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallMessage(choice?.outcome === 'accepted' ? 'Installazione avviata. Attendi la conferma del dispositivo.' : 'Installazione non completata. Puoi riprovare.');
      setInstallPrompt(null);
      if (choice?.outcome === 'accepted') setInstallPanelOpen(false);
    } catch (installError) {
      setInstallMessage('Il browser non ha completato l’installazione. Usa il menu ⋮ di Chrome e scegli “Installa app” o “Aggiungi a schermata Home”.');
    }
  }

  useEffect(() => {
    if (!authReady || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const authError = url.searchParams.get('error_description') || url.searchParams.get('error');
    if (authError) {
      setError('Accesso email non completato: ' + authError.replace(/\+/g, ' '));
      url.searchParams.delete('error_description');
      url.searchParams.delete('error');
      url.searchParams.delete('error_code');
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
      return;
    }
    if (user && url.searchParams.get('auth_return') === '1') {
      setNotice('Accesso confermato. La sessione SpaceSignals è stata ripristinata su questo dispositivo.');
      url.searchParams.delete('auth_return');
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    }
  }, [authReady, user]);

  useEffect(() => {
    let alive = true;
    // Restore the saved device session. Do not let a late getSession response
    // overwrite a newer SIGNED_IN / TOKEN_REFRESHED event from Supabase.
    let authEventReceived = false;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      authEventReceived = true;
      setUser(session?.user || null);
      setAuthReady(true);
    });
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!alive || authEventReceived) return;
      if (sessionError) setError('Ripristino sessione non riuscito: ' + sessionError.message);
      setUser(data?.session?.user || null);
      setAuthReady(true);
    }).catch(error => {
      if (!alive || authEventReceived) return;
      setError('Non riesco a ripristinare la sessione: ' + (error?.message || 'errore sconosciuto'));
      setAuthReady(true);
    });
    return () => { alive = false; listener?.subscription?.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (SIGNALS_TEMPORARY_FREE_ACCESS && user) {
      setLifetimeUnlocked(true);
      setEntitlementReady(true);
      setEntitlementLoading(false);
      setPaymentsAvailable(false);
      setPaymentMessage('Pagamenti temporaneamente disattivati per il collaudo CEO di SpaceSignals.');
      setUpgradeOpen(false);
      return;
    }
    if (!user) {
      stopActiveCall(false);
      incomingCallRef.current = null;
      if (incomingTimeoutRef.current) clearTimeout(incomingTimeoutRef.current);
      incomingTimeoutRef.current = null;
      setIncomingCall(null);
      setProfiles([]); setConversations([]); setMessages([]); setActive('');
      setDeviceInfo(null); setUnreadCounts({}); setStatuses([]);
      setLifetimeUnlocked(false); setEntitlementReady(false); setEntitlementLoading(false);
      setPaymentsAvailable(false); setPaymentMessage('');
      return;
    }
    let alive = true;
    setEntitlementReady(false); setEntitlementLoading(true);
    (async () => {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        const token = sessionData?.session?.access_token;
        if (!token) throw new Error('Sessione non disponibile per verificare la licenza.');
        const response = await fetch('/api/signals/entitlement', {
          headers: { Authorization: 'Bearer ' + token }
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result?.error || 'Verifica licenza Signals non riuscita.');
        if (!alive) return;
        setLifetimeUnlocked(result.unlocked === true);
        setPaymentsAvailable(result.paymentsAvailable === true);
        setPaymentMessage(result.paymentMessage || '');
        setEntitlementReady(true);
      } catch (e) {
        if (alive) {
          setLifetimeUnlocked(false);
          setPaymentsAvailable(false);
          setPaymentMessage(e?.message || 'Verifica licenza non disponibile.');
          setEntitlementReady(true);
          setUpgradeMessage(e?.message || 'Verifica licenza non disponibile.');
        }
      } finally {
        if (alive) setEntitlementLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    (async () => {
      try {
        setError('');
        await Promise.all([loadPeople(user.id), loadConversations(user.id), refreshUnreadCounts(user.id)]);
      } catch (e) { if (alive) setError(e.message || 'Errore nel caricamento di Signals.'); }
    })();
    return () => { alive = false; };
  }, [user, loadPeople, loadConversations, refreshUnreadCounts]);

  useEffect(() => {
    if (!user || !signalsUnlocked) {
      setDeviceInfo(null);
      setStatuses([]);
      return;
    }
    let alive = true;
    ensureEnigmaDevice(supabase, user.id)
      .then(device => { if (alive) setDeviceInfo(device); })
      .catch(e => { if (alive) setError('ENIGMA non inizializzato: ' + (e.message || 'errore dispositivo')); });
    loadStatuses().catch(e => { if (alive) setError('Stati Signals non caricati: ' + (e.message || 'errore')); });
    return () => { alive = false; };
  }, [user, lifetimeUnlocked, loadStatuses]);

  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const status = url.searchParams.get('signals_upgrade');
    const paypalOrderId = url.searchParams.get('token');
    const purchaseId = url.searchParams.get('purchase_id');
    if (status === 'cancel') {
      if (purchaseId && upgradeReturnHandledRef.current !== 'cancel:' + purchaseId) {
        upgradeReturnHandledRef.current = 'cancel:' + purchaseId;
        supabase.auth.getSession().then(({ data: sessionData }) => {
          const token = sessionData?.session?.access_token;
          if (!token) return;
          return fetch('/api/signals/upgrade/paypal/cancel', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({ purchaseId })
          });
        }).catch(() => {});
      }
      setUpgradeMessage('Pagamento annullato. Nessun addebito è stato eseguito.');
      setUpgradeOpen(true);
      url.searchParams.delete('signals_upgrade'); url.searchParams.delete('purchase_id');
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
      return;
    }
    if (status === 'success' && paypalOrderId && upgradeReturnHandledRef.current !== paypalOrderId) {
      upgradeReturnHandledRef.current = paypalOrderId;
      (async () => {
        setUpgradeBusy(true);
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const token = sessionData?.session?.access_token;
          if (!token) throw new Error('Accedi di nuovo per confermare la licenza Signals.');
          const response = await fetch('/api/signals/upgrade/paypal/capture-order', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({ paypalOrderId })
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || result.unlocked !== true) throw new Error(result?.error || 'PayPal non ha confermato il pagamento.');
          setLifetimeUnlocked(true); setUpgradeOpen(false);
          setNotice('Signals Premium sbloccato per tutta la vita su questo account. Grazie!');
        } catch (e) {
          setUpgradeMessage(e?.message || 'Conferma pagamento non riuscita.');
          setUpgradeOpen(true);
        } finally {
          setUpgradeBusy(false);
          url.searchParams.delete('signals_upgrade'); url.searchParams.delete('token');
          window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
        }
      })();
    }
  }, [user]);

  useEffect(() => {
    setBeamSignal(null);
    if (riverDbSignalsEnabled) {
      setEnigmaConsents([]);
      if (!user) { setMessages([]); return; }
      let stopped = false;
      let syncingMessages = false;
      let initialLoading = Boolean(active);
      const syncRiverDb = () => {
        loadConversations(user.id).catch(e => setError(e.message || 'Aggiornamento conversazioni RiverDB non riuscito.'));
        refreshUnreadCounts(user.id).catch(() => {});
      };
      const syncActiveMessages = async () => {
        if (stopped || initialLoading || syncingMessages || !active || document.visibilityState === 'hidden') return;
        syncingMessages = true;
        try {
          const since = riverDbSyncCursorRef.current[active] || null;
          const result = await riverDbSignals.syncMessages(active, { ...(since ? { since } : {}), limit: 100 });
          if (stopped) return;
          const rows = (result.messages || []).map(mapRiverDbMessage);
          if (rows.length) {
            if (rows.some(message => message.attachment_path)) {
              // Attachments need fresh server-signed URLs; use the full hydration path.
              await loadMessages(active);
            } else {
              setMessages(previous => {
                const byId = new Map(previous.map(message => [message.id, message]));
                for (const message of rows) byId.set(message.id, { ...byId.get(message.id), ...message });
                return [...byId.values()].sort((left, right) =>
                  String(left.created_at || '').localeCompare(String(right.created_at || '')) ||
                  String(left.id).localeCompare(String(right.id))
                );
              });
            }
            const incoming = rows.find(message => message.sender_id !== user.id && !message.deleted_at);
            if (incoming) {
              setBeamSignal({ id: incoming.id, senderId: incoming.sender_id });
              setIncomingToast('Nuovo messaggio ricevuto');
              await riverDbSignals.markConversationRead(active);
              refreshUnreadCounts(user.id).catch(() => {});
            }
            loadConversations(user.id).catch(() => {});
          }
          if (result.serverTime) riverDbSyncCursorRef.current[active] = result.serverTime;
        } catch (e) {
          if (!stopped) setError(e.message || 'Sincronizzazione messaggi RiverDB temporaneamente non disponibile.');
        } finally {
          syncingMessages = false;
        }
      };
      syncRiverDb();
      const loadInitialConversation = async () => {
        if (active) {
          try { await loadMessages(active); }
          catch (e) { if (!stopped) setError(e.message || 'Caricamento cronologia RiverDB non riuscito.'); }
        }
        initialLoading = false;
        if (!stopped) syncActiveMessages();
      };
      loadInitialConversation();
      const listTimer = window.setInterval(syncRiverDb, 5000);
      const messageTimer = window.setInterval(syncActiveMessages, 1500);
      const onResume = () => {
        if (document.visibilityState === 'hidden') return;
        syncRiverDb();
        // Retry immediately after the app returns to the foreground or the
        // browser reports connectivity again. The regular timer remains the
        // fallback if Android suppresses one of these lifecycle events.
        syncActiveMessages();
      };
      document.addEventListener('visibilitychange', onResume);
      window.addEventListener('online', onResume);
      window.addEventListener('pageshow', onResume);
      window.addEventListener('focus', onResume);
      return () => {
        stopped = true;
        window.clearInterval(listTimer);
        window.clearInterval(messageTimer);
        document.removeEventListener('visibilitychange', onResume);
        window.removeEventListener('online', onResume);
        window.removeEventListener('pageshow', onResume);
        window.removeEventListener('focus', onResume);
      };
    }
    if (!active) { setMessages([]); setEnigmaConsents([]); return; }
    supabase.from('rs_chat_enigma_consents').select('conversation_id,user_id,accepted_at,revoked_at').eq('conversation_id', active)
      .then(({ data, error: consentError }) => { if (consentError) setError(consentError.message); else setEnigmaConsents(data || []); });
    const consentChannel = supabase.channel('signals-enigma-consent-' + active)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_chat_enigma_consents', filter: 'conversation_id=eq.' + active }, () => {
        supabase.from('rs_chat_enigma_consents').select('conversation_id,user_id,accepted_at,revoked_at').eq('conversation_id', active)
          .then(({ data, error: consentError }) => { if (consentError) setError(consentError.message); else setEnigmaConsents(data || []); });
      }).subscribe();
    loadMessages(active).catch(e => setError(e.message || 'Non riesco a caricare i messaggi.'));
    const channel = supabase.channel('signals-messages-' + active)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_chat_messages', filter: 'conversation_id=eq.' + active }, payload => {
        if (payload.eventType === 'INSERT' && payload.new?.id) setBeamSignal({ id: payload.new.id, senderId: payload.new.sender_id });
        loadMessages(active).catch(e => setError(e.message));
      }).subscribe(status => {
        if (status === 'SUBSCRIBED') {
          loadMessages(active).catch(e => setError(e.message || 'Ripristino messaggi non riuscito.'));
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setError('Connessione in tempo reale interrotta. Signals riproverà e riallineerà i messaggi.');
        }
      });
    return () => { supabase.removeChannel(channel); supabase.removeChannel(consentChannel); };
  }, [active, loadMessages, user, riverDbSignalsEnabled, loadConversations, refreshUnreadCounts]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  useEffect(() => () => {
    Object.values(mediaUrlsRef.current).forEach(url => {
      if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    const channel = supabase.channel('signals-statuses-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_chat_statuses' }, () => {
        loadStatuses().catch(e => setError(e.message));
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, loadStatuses]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase.channel('signals-conversations-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_chat_conversations' }, () => {
        loadConversations(user.id).catch(e => setError(e.message));
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, loadConversations]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase.channel('signals-membership-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_chat_conversation_members', filter: 'user_id=eq.' + user.id }, () => {
        loadConversations(user.id).catch(e => setError(e.message));
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, loadConversations]);


  useEffect(() => {
    if (!user) return;
    const channel = supabase.channel('signals-incoming-global-' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rs_chat_messages' }, payload => {
        const msg = payload.new;
        if (!msg || msg.sender_id === user.id) return;
        if (msg.conversation_id === active) { loadMessages(active).catch(e => setError(e.message)); return; }
        refreshUnreadCounts(user.id);
        setIncomingToast('Nuovo messaggio ricevuto');
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          navigator.serviceWorker?.ready.then(registration => registration.showNotification('SpaceSignals', {
            body: 'Hai ricevuto un nuovo messaggio',
            icon: '/icons/riverspace-signals-192.svg?v=20261209-gold-static',
            badge: '/icons/riverspace-signals-192.svg?v=20261209-gold-static',
            tag: 'signals-message-' + msg.id,
            data: { url: '/riverspace-signals' }
          })).catch(() => {});
        }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, active, loadMessages, refreshUnreadCounts]);

  useEffect(() => { if (!incomingToast) return; const id = setTimeout(() => setIncomingToast(''), 5000); return () => clearTimeout(id); }, [incomingToast]);

  async function sendLogin(e) {
    e.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) { setError('Inserisci la tua email.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      if (!otpSent) {
        const { error: authError } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: {
            shouldCreateUser: true,
            emailRedirectTo: window.location.origin + '/riverspace-signals?auth=1'
          }
        });
        if (authError) throw authError;
        setOtpSent(true);
        setNotice('Codice di attivazione inviato via email. Inseriscilo qui sotto per entrare in Signals.');
      } else {
        const token = emailOtp.replace(/\s/g, '');
        if (!/^(?:\d{6}|\d{8})$/.test(token)) throw new Error('Inserisci il codice numerico di 6 oppure 8 cifre ricevuto via email.');
        const { data, error: verifyError } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token,
          type: 'email'
        });
        if (verifyError) throw verifyError;
        if (!data?.session || !data?.user) throw new Error('Il codice non ha attivato una sessione valida. Richiedi un nuovo codice.');
        setNotice('Account attivato. Benvenuto in SpaceSignals.');
      }
    } catch (authError) {
      setError(String(authError?.message || 'Attivazione non riuscita.'));
    } finally {
      setBusy(false);
    }
  }

  async function resendLoginCode() {
    if (busy) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) { setError('Inserisci prima la tua email.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const { error: authError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
            shouldCreateUser: true,
            emailRedirectTo: window.location.origin + '/riverspace-signals?auth=1'
          }
      });
      if (authError) throw authError;
      setEmailOtp('');
      setOtpSent(true);
      setNotice('Nuovo codice richiesto. Controlla Posta in arrivo, Spam e Promozioni. Usa il codice più recente ricevuto.');
    } catch (authError) {
      setError(String(authError?.message || 'Non è stato possibile inviare un nuovo codice. Attendi qualche minuto e riprova.'));
    } finally {
      setBusy(false);
    }
  }

  async function startChat(person) {
    if (!user || !person?.id || person.id === user.id || busy) return;
    setBusy(true); setError(''); setNotice('');
    let conversationId = null;
    try {
      if (riverDbSignalsEnabled) {
        const result = await riverDbSignals.createDirectConversation(person.id);
        conversationId = result.conversation?.id;
      } else {
        const { data, error: createError } = await supabase.rpc('signals_create_direct', { p_peer_id: person.id });
        if (createError) throw createError;
        conversationId = data;
      }
      if (!conversationId) throw new Error('Il server non ha restituito l’identificativo della chat.');
      // Switch to the confirmed conversation even if refreshing the sidebar later fails.
      setActive(conversationId);
      try { await loadConversations(user.id); }
      catch (refreshError) { setNotice('Chat creata e aperta; elenco chat da aggiornare: ' + (refreshError.message || 'errore')); }
    } catch (e) { setError(e.message || 'Creazione chat non riuscita.'); }
    finally { setBusy(false); }
  }

  async function loadGroupMembers(conversationId) {
    if (!conversationId) return;
    if (riverDbSignalsEnabled) {
      const result = await riverDbSignals.listMembers(conversationId);
      const memberships = (result.members || []).map(mapRiverDbMember).filter(m => !m.left_at);
      const ids = memberships.map(m => m.user_id);
      const profileRows = [];
      for (let i = 0; i < ids.length; i += 500) {
        const batch = ids.slice(i, i + 500);
        if (!batch.length) continue;
        const { data, error: profileError } = await supabase.from('profiles').select('id,display_name').in('id', batch);
        if (profileError) throw profileError;
        profileRows.push(...(data || []));
      }
      const names = new Map(profileRows.map(p => [p.id, p.display_name]));
      setGroupManageMembers(memberships.map(m => ({ ...m, display_name: names.get(m.user_id) || 'Membro RiverSpend' })));
      return;
    }
    let memberships = [], offset = 0;
    for (;;) {
      const { data, error: memberError } = await supabase.from('rs_chat_conversation_members')
        .select('user_id,member_role,joined_at,left_at').eq('conversation_id', conversationId).is('left_at', null)
        .order('joined_at', { ascending: true }).order('user_id', { ascending: true }).range(offset, offset + 999);
      if (memberError) throw memberError;
      memberships = memberships.concat(data || []);
      if (!data || data.length < 1000) break;
      offset += 1000;
    }
    const ids = memberships.map(m => m.user_id);
    const profileRows = [];
    for (let i=0;i<ids.length;i+=500) {
      const batch = ids.slice(i,i+500);
      if (!batch.length) continue;
      const { data, error: profileError } = await supabase.from('profiles').select('id,display_name').in('id', batch);
      if (profileError) throw profileError;
      profileRows.push(...(data || []));
    }
    const names = new Map(profileRows.map(p => [p.id,p.display_name]));
    setGroupManageMembers(memberships.map(m => ({ ...m, display_name: names.get(m.user_id) || 'Membro RiverSpend' })));
  }

  async function openGroupManagement() {
    if (!activeConversation || activeConversation.conversation_type !== 'group') return;
    setGroupMemberSearch(''); setGroupSelectedIds([]); setGroupRosterSearch('');
    setGroupManageBusy(true); setGroupManageOpen(true); setError('');
    try { await loadGroupMembers(activeConversation.id); }
    catch (e) { setError('Caricamento membri gruppo non riuscito: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function addGroupMembers() {
    if (!active || !groupSelectedIds.length || groupManageBusy) return;
    setGroupManageBusy(true); setError('');
    try {
      if (riverDbSignalsEnabled) await riverDbSignals.addMembers(active, groupSelectedIds);
      else {
        const { error: rpcError } = await supabase.rpc('signals_group_add_members', { p_conversation_id: active, p_member_ids: groupSelectedIds });
        if (rpcError) throw rpcError;
      }
      setNotice('Membri aggiunti al gruppo.'); setGroupSelectedIds([]); setGroupMemberSearch('');
      await Promise.all([loadGroupMembers(active),loadConversations(user.id)]);
    } catch (e) { setError('Aggiunta membri non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function removeGroupMember(member) {
    if (!active || !member?.user_id || member.member_role === 'owner' || !window.confirm('Rimuovere ' + member.display_name + ' dal gruppo?')) return;
    setGroupManageBusy(true); setError('');
    try {
      if (riverDbSignalsEnabled) await riverDbSignals.removeMember(active, member.user_id);
      else {
        const { error: rpcError } = await supabase.rpc('signals_group_remove_member', { p_conversation_id: active, p_member_id: member.user_id });
        if (rpcError) throw rpcError;
      }
      await Promise.all([loadGroupMembers(active),loadConversations(user.id)]);
      setNotice('Membro rimosso dal gruppo.');
    } catch (e) { setError('Rimozione membro non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function setGroupMemberRole(member, role) {
    if (!active || !member?.user_id || !['admin','member'].includes(role) || !window.confirm('Modificare il ruolo di ' + member.display_name + '?')) return;
    setGroupManageBusy(true); setError('');
    try {
      if (riverDbSignalsEnabled) await riverDbSignals.changeMemberRole(active, member.user_id, role);
      else {
        const { error: rpcError } = await supabase.rpc('signals_group_set_role', { p_conversation_id: active, p_member_id: member.user_id, p_role: role });
        if (rpcError) throw rpcError;
      }
      await loadGroupMembers(active); setNotice('Ruolo aggiornato.');
    } catch (e) { setError('Modifica ruolo non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function leaveGroup() {
    if (!active || !window.confirm('Vuoi uscire da questo gruppo?')) return;
    setGroupManageBusy(true); setError('');
    try {
      if (riverDbSignalsEnabled) await riverDbSignals.leaveConversation(active);
      else {
        const { error: rpcError } = await supabase.rpc('signals_group_leave', { p_conversation_id: active });
        if (rpcError) throw rpcError;
      }
      await loadConversations(user.id); setActive(''); setGroupManageOpen(false); setNotice('Hai lasciato il gruppo.');
    } catch (e) { setError('Uscita dal gruppo non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function createSignalsGroup() {
    if (!requireLifetimeUnlock('Chat di gruppo')) return;
    if (!user || !groupNameDraft.trim() || !groupSelectedIds.length || busy) return;
    setBusy(true); setError('');
    try {
      let groupId;
      if (riverDbSignalsEnabled) {
        const result = await riverDbSignals.createGroupConversation({ name: groupNameDraft.trim(), memberIds: groupSelectedIds });
        groupId = result.conversation?.id;
      } else {
        const { data, error: groupError } = await supabase.rpc('signals_create_group', { p_name: groupNameDraft.trim(), p_member_ids: groupSelectedIds });
        if (groupError) throw groupError;
        groupId = data;
      }
      if (!groupId) throw new Error('Il server non ha restituito l’identificativo del gruppo.');
      if (groupInitialMessage.trim()) {
        const messageBody = groupInitialMessage.trim();
        if (riverDbSignalsEnabled) {
          await riverDbSignals.sendMessage({ conversationId: groupId, body: messageBody, messageType: 'text', metadata: { rac_bundle: true } });
        } else {
          const racMessageId = createCallId();
          const { error: sendError } = await supabase.from('rs_chat_messages').insert({
            id: racMessageId, conversation_id: groupId, sender_id: user.id, body: messageBody,
            message_type: 'text', metadata: { rac_bundle: true }
          });
          if (sendError) throw sendError;
          void dispatchSignalsPush('message', racMessageId);
        }
      }
      await loadConversations(user.id);
      setActive(groupId);
      if (groupInitialMessage.trim()) {
        await loadMessages(groupId);
        setNotice('Gruppo creato e messaggi RAC inviati a ' + groupSelectedIds.length + ' destinatari.');
      } else {
        setNotice('Gruppo creato con ' + (groupSelectedIds.length + 1) + ' membri.');
      }
      setGroupDialogOpen(false); setGroupNameDraft(''); setGroupMemberSearch(''); setGroupSelectedIds([]); setGroupInitialMessage('');
    } catch (e) { setError('Creazione gruppo non riuscita: ' + (e.message || 'errore')); }
    finally { setBusy(false); }
  }

  async function enableEnigma() {
    if (riverDbSignalsEnabled) { setNotice('ENIGMA sarà riattivato quando la cifratura end-to-end sarà collegata anche al runtime RiverDB.'); return; }
    if (!requireLifetimeUnlock('Cifratura ENIGMA')) return;
    if (!user || !active || enigmaBusy) return;
    if (activeConversation?.conversation_type === 'group') { setNotice('ENIGMA multi-dispositivo per gruppi non è ancora implementato. I messaggi di questo gruppo non vengono cifrati ENIGMA.'); return; }
    setEnigmaBusy(true); setError('');
    try {
      const device = deviceInfo || await ensureEnigmaDevice(supabase, user.id);
      setDeviceInfo(device);
      const { error: consentError } = await supabase.from('rs_chat_enigma_consents').upsert({
        conversation_id: active, user_id: user.id, accepted_at: new Date().toISOString(), revoked_at: null
      }, { onConflict: 'conversation_id,user_id' });
      if (consentError) throw consentError;
      const { data, error: reloadError } = await supabase.from('rs_chat_enigma_consents')
        .select('conversation_id,user_id,accepted_at,revoked_at').eq('conversation_id', active);
      if (reloadError) throw reloadError;
      setEnigmaConsents(data || []);
    } catch (e) { setError('Non riesco ad attivare ENIGMA: ' + (e.message || 'errore')); }
    setEnigmaBusy(false);
  }

  async function disableEnigma() {
    if (riverDbSignalsEnabled) { setNotice('ENIGMA non è attivo nella modalità RiverDB.'); return; }
    if (!user || !active || enigmaBusy) return;
    if (activeConversation?.conversation_type === 'group') { setNotice('ENIGMA non è attivo nelle chat di gruppo.'); return; }
    setEnigmaBusy(true); setError('');
    const { error: revokeError } = await supabase.from('rs_chat_enigma_consents').update({ revoked_at: new Date().toISOString() })
      .eq('conversation_id', active).eq('user_id', user.id);
    if (revokeError) setError(revokeError.message);
    else setEnigmaConsents(rows => rows.map(x => x.user_id === user.id ? { ...x, revoked_at: new Date().toISOString() } : x));
    setEnigmaBusy(false);
  }

  async function saveSignalsAppearance() {
    if (!user || appearanceBusy) return;
    setAppearanceBusy(true); setError('');
    try {
      let avatarPath = myAppearance.avatar_path || null;
      let avatarKind = myAppearance.avatar_kind || 'preset';
      if (avatarFile) {
        if (!['image/jpeg','image/png','image/webp'].includes(avatarFile.type)) throw new Error('Usa un’immagine JPG, PNG o WebP.');
        if (avatarFile.size > 5 * 1024 * 1024) throw new Error('L’immagine deve essere inferiore a 5 MB.');
        const extension = avatarFile.type === 'image/png' ? 'png' : avatarFile.type === 'image/webp' ? 'webp' : 'jpg';
        avatarPath = user.id + '/profile-' + Date.now() + '.' + extension;
        const { error: uploadError } = await supabase.storage.from('signals-avatars').upload(avatarPath, avatarFile, { contentType: avatarFile.type, upsert: false });
        if (uploadError) throw uploadError;
        avatarKind = 'photo';
      }
      let coverPath = myAppearance.cover_path || null;
      if (coverFile) {
        if (!['image/jpeg','image/png','image/webp'].includes(coverFile.type)) throw new Error('La copertina deve essere JPG, PNG o WebP.');
        if (coverFile.size > 8 * 1024 * 1024) throw new Error('La copertina deve essere inferiore a 8 MB.');
        const extension = coverFile.type === 'image/png' ? 'png' : coverFile.type === 'image/webp' ? 'webp' : 'jpg';
        coverPath = user.id + '/cover-' + Date.now() + '.' + extension;
        const { error: coverUploadError } = await supabase.storage.from('signals-avatars').upload(coverPath, coverFile, { contentType: coverFile.type, upsert: false });
        if (coverUploadError) throw coverUploadError;
      }
      const payload = { user_id: user.id, avatar_kind: avatarKind, avatar_preset: myAppearance.avatar_preset || '🌊', avatar_path: avatarKind === 'photo' ? avatarPath : null, cover_path: coverPath, beam_color: myAppearance.beam_color || 'cyan', updated_at: new Date().toISOString() };
      const { error: saveError } = await supabase.from('rs_signals_profile_appearance').upsert(payload, { onConflict: 'user_id' });
      if (saveError) throw saveError;
      setAvatarFile(null);
      setCoverFile(null);
      await loadPeople(user.id);
      setNotice('Aspetto Signals salvato.');
      setAvatarDialogOpen(false);
    } catch (e) { setError('Salvataggio avatar non riuscito: ' + (e?.message || 'errore')); }
    finally { setAppearanceBusy(false); }
  }

  async function sendMessage(e) {
    e.preventDefault();
    const body = draft.trim(), file = attachment, conversationId = active, conversation = activeConversation;
    if ((!body && !file) || !conversationId || !user || busy) return;
    if (editingMessage) {
      if (!body || file) { setError('La modifica riguarda solo il testo del messaggio.'); return; }
      setBusy(true); setError('');
      try {
        if (riverDbSignalsEnabled) await riverDbSignals.editMessage(editingMessage.id, body);
        else {
          const { error: editError } = await supabase.rpc('signals_edit_own_message', { p_message_id: editingMessage.id, p_body: body });
          if (editError) throw editError;
        }
        setDraft(''); setEditingMessage(null);
        await loadMessages(conversationId);
        setNotice('Messaggio modificato.');
      } catch (e) { setError('Modifica non riuscita: ' + (e?.message || 'errore')); }
      finally { setBusy(false); }
      return;
    }
    const messageType = !file ? 'text' : file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'audio' : 'file';
    if (riverDbSignalsEnabled && enigmaActive) {
      setError('ENIGMA resta temporaneamente disattivato nel percorso RiverDB finché non completiamo lo scambio chiavi e la cifratura end-to-end.');
      return;
    }
    if (file && ((messageType === 'image' && file.size > 10 * 1024 * 1024) || (messageType === 'video' && file.size > 50 * 1024 * 1024))) {
      setError(messageType === 'image' ? 'Foto troppo grande: limite Signals 10 MB per immagine.' : 'Video troppo grande: limite Signals 50 MB per video.'); return;
    }
    if (file && !['image','video'].includes(messageType) && !signalsUnlocked) { setError('Nel piano gratuito sono consentite solo foto e video.'); openLifetimeUpgrade('Allegati avanzati'); return; }
    if (!signalsUnlocked && !isFreeSignalsMessage({ conversationType: conversation?.conversation_type || 'direct', messageType, metadata: { enigma: enigmaActive } })) { setError('Questa funzione è riservata a Signals Premium.'); openLifetimeUpgrade('Questo tipo di messaggio'); return; }
    if (riverDbSignalsEnabled) {
      setBusy(true); setUploading(Boolean(file)); setError('');
      const sendFingerprint = JSON.stringify([conversationId, body, file?.name || null, file?.size || null, file?.lastModified || null, file?.type || null]);
      if (pendingMessageFingerprintRef.current !== sendFingerprint) {
        pendingMessageIdRef.current = createCallId();
        pendingMessageFingerprintRef.current = sendFingerprint;
      }
      let uploadedPath = null;
      let messageRequestStarted = false;
      let persisted = false;
      const safeName = file ? file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) : null;
      try {
        if (file) {
          const ticket = await riverDbSignals.createAttachmentUpload({
            conversationId,
            messageType,
            attachmentName: file.name,
            attachmentMime: file.type || 'application/octet-stream',
            attachmentSize: file.size
          });
          uploadedPath = ticket.path;
          const { error: uploadError } = await supabase.storage.from('signals-private-media')
            .uploadToSignedUrl(ticket.path, ticket.token, file, {
              contentType: file.type || 'application/octet-stream',
              upsert: false
            });
          if (uploadError) throw uploadError;
        }
        const storedBody = body || (messageType === 'image' ? 'Immagine' : messageType === 'video' ? 'Video messaggio' : 'Allegato');
        messageRequestStarted = true;
        const result = await riverDbSignals.sendMessage({
          conversationId,
          body: storedBody,
          messageType,
          attachmentPath: uploadedPath,
          attachmentName: safeName,
          attachmentMime: file ? (file.type || 'application/octet-stream') : null,
          attachmentSize: file?.size || null,
          metadata: file ? { upload_status: 'sent' } : {},
          clientMessageId: pendingMessageIdRef.current
        });
        persisted = true;
        if (result?.message?.id) void dispatchSignalsPush('riverdb-message', result.message.id);
        if (uploadedPath && result?.message?.attachment_path !== uploadedPath) {
          try { await riverDbSignals.deleteAttachmentUpload(conversationId, uploadedPath); }
          catch (cleanupError) { console.warn('Signals duplicate RiverDB upload cleanup:', cleanupError?.message || cleanupError); }
          uploadedPath = null;
        }
        pendingMessageIdRef.current = null;
        pendingMessageFingerprintRef.current = null;
        setDraft(''); setAttachment(null);
        setBeamSignal({ id: result?.message?.id || null, senderId: user.id });
        await Promise.all([loadMessages(conversationId), loadConversations(user.id)]);
      } catch (sendError) {
        // On an ambiguous network/server failure keep the uploaded object: the
        // message may already have committed and a retry must not lose its file.
        if (uploadedPath && (!messageRequestStarted || [400, 403, 404, 409].includes(sendError?.status))) {
          try { await riverDbSignals.deleteAttachmentUpload(conversationId, uploadedPath); }
          catch (cleanupError) { console.warn('Signals rejected RiverDB upload cleanup:', cleanupError?.message || cleanupError); }
        }
        if (persisted) {
          setNotice('Messaggio inviato e salvato. La chat verrà riallineata appena la connessione sarà disponibile.');
        } else {
          setError('Invio non riuscito. Testo e allegato restano nel composer: ' + (sendError?.message || 'errore'));
        }
      } finally { setBusy(false); setUploading(false); }
      return;
    }
    setBusy(true); setUploading(Boolean(file)); setError('');
    let storedBody = body || (messageType === 'image' ? 'Immagine' : 'Video messaggio'), uploadFile = file;
    let messageMetadata = file ? { upload_status: 'uploading' } : {};
    let storedName = file?.name || null, storedMime = file?.type || null, storedSize = file?.size || null;
    let uploadedPath = null;
    let messagePersisted = false;
    const safeName = file ? file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) : null;
    const attachmentPath = file ? conversationId + '/' + user.id + '/' + crypto.randomUUID() + '-' + safeName : null;
    try {
      if (enigmaActive) {
        const { data: peerKeys, error: peerKeyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (peerKeyError) throw peerKeyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Il destinatario deve aprire Signals su un dispositivo per configurare ENIGMA.');
        storedBody = await encryptEnigmaText(supabase, user.id, conversationId, otherId, peerDeviceId, storedBody);
        messageMetadata = { enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
        if (file) {
          const encrypted = await encryptEnigmaFile(supabase, user.id, conversationId, otherId, peerDeviceId, file);
          uploadFile = new File([encrypted.blob], 'enigma.bin', { type: 'application/octet-stream' });
          messageMetadata.enigma_file = encrypted.envelope; storedName = 'enigma.bin'; storedMime = uploadFile.type; storedSize = uploadFile.size;
        }
      }
      // Upload first: never create a visible message pointing to a missing object.
      if (file) {
        const { error: uploadError } = await supabase.storage.from('signals-private-media').upload(attachmentPath, uploadFile, { contentType: uploadFile.type || 'application/octet-stream', upsert: false });
        if (uploadError) throw uploadError;
        uploadedPath = attachmentPath;
      }
      const sendFingerprint = JSON.stringify([body, file?.name || null, file?.size || null, file?.lastModified || null, file?.type || null]);
      if (pendingMessageFingerprintRef.current !== sendFingerprint) {
        pendingMessageIdRef.current = createCallId();
        pendingMessageFingerprintRef.current = sendFingerprint;
      }
      const messageId = pendingMessageIdRef.current;
      const messagePayload = {
        id: messageId,
        conversation_id: conversationId, sender_id: user.id, body: storedBody,
        message_type: messageType, attachment_path: uploadedPath,
        attachment_name: storedName, attachment_mime: storedMime,
        attachment_size: storedSize, metadata: file ? { ...messageMetadata, upload_status: 'sent' } : messageMetadata
      };
      const { error: insertError } = await supabase.from('rs_chat_messages').insert(messagePayload);
      if (insertError) {
        // A timeout can hide a successful database commit. Confirm by the stable
        // client message ID before retrying or deleting the uploaded object.
        const { data: existingMessage, error: confirmError } = await supabase.from('rs_chat_messages')
          .select('id,conversation_id,sender_id,attachment_path').eq('id', messageId).maybeSingle();
        if (confirmError) throw new Error('Esito del salvataggio non verificabile: ' + confirmError.message);
        if (!existingMessage || existingMessage.sender_id !== user.id || existingMessage.conversation_id !== conversationId) throw insertError;
        messagePersisted = true;
        if (uploadedPath && existingMessage.attachment_path !== uploadedPath) {
          const { error: duplicateUploadCleanupError } = await supabase.storage.from('signals-private-media').remove([uploadedPath]);
          if (duplicateUploadCleanupError) console.warn('Signals duplicate retry upload cleanup:', duplicateUploadCleanupError.message);
          uploadedPath = null;
        }
      }
      messagePersisted = true;
      pendingMessageIdRef.current = null;
      pendingMessageFingerprintRef.current = null;
      void dispatchSignalsPush('message', messageId);
      setBeamSignal({ id: messageId, senderId: user.id });
      setDraft(''); setAttachment(null);
      try {
        await Promise.all([loadMessages(conversationId), loadConversations(user.id)]);
      } catch (refreshError) {
        setNotice('Messaggio inviato e salvato. Aggiornamento della chat in corso: ' + (refreshError?.message || 'connessione temporaneamente non disponibile.'));
      }
    } catch (sendError) {
      // Never delete an attachment after the message row has been persisted.
      // An ambiguous database outcome also keeps the object for safe recovery.
      if (!messagePersisted && uploadedPath && !String(sendError?.message || '').startsWith('Esito del salvataggio non verificabile:')) {
        const { error: cleanupError } = await supabase.storage.from('signals-private-media').remove([uploadedPath]);
        if (cleanupError) console.warn('Signals orphan media cleanup:', cleanupError.message);
      }
      if (messagePersisted) {
        setNotice('Messaggio inviato e salvato. La chat verrà riallineata appena la connessione sarà disponibile.');
      } else {
        setError('Invio non riuscito. Testo e allegato restano nel composer: ' + (sendError?.message || 'errore'));
      }
    } finally { setBusy(false); setUploading(false); }
  }

  async function deleteOwnMessage(message) {
    if (!user || message?.sender_id !== user.id || message?.deleted_at) return;
    if (!window.confirm('Vuoi eliminare questo messaggio? Il contenuto verrà rimosso dalla conversazione.')) return;
    setError('');
    try {
      if (riverDbSignalsEnabled) await riverDbSignals.deleteMessage(message.id);
      else {
        const { error: deleteError } = await supabase.rpc('signals_delete_own_message', { p_message_id: message.id });
        if (deleteError) throw deleteError;
      }
      await loadMessages(active); await loadConversations(user.id);
      setNotice('Messaggio eliminato.');
    } catch (e) { setError('Eliminazione non riuscita: ' + (e?.message || 'errore')); }
  }

  async function removeFailedAttachmentMessage(message) {
    if (!user || message?.sender_id !== user.id || message?.metadata?.upload_status !== 'failed') return;
    if (!window.confirm('Rimuovere il messaggio con allegato non caricato?')) return;
    setError('');
    const { error: deleteError } = await supabase.from('rs_chat_messages').delete().eq('id', message.id).eq('sender_id', user.id);
    if (deleteError) { setError('Non è stato possibile rimuovere il messaggio: ' + deleteError.message); return; }
    await Promise.all([loadMessages(active), loadConversations(user.id)]);
  }

  async function startMediaRecording(kind) {
    if (kind === 'audio' && !requireLifetimeUnlock('Messaggi vocali')) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setError('Registrazione non supportata da questo browser.'); return; }
    try {
      setError('');
      const stream = await navigator.mediaDevices.getUserMedia(kind === 'video' ? { audio: true, video: { facingMode: 'user' } } : { audio: true });
      const candidates = kind === 'video' ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const mimeType = candidates.find(value => MediaRecorder.isTypeSupported?.(value));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = []; recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
      recorder.onerror = () => { setError('Errore durante la registrazione.'); stream.getTracks().forEach(track => track.stop()); recorderRef.current = null; setRecording(''); };
      recorder.onstop = () => {
        const type = recorder.mimeType || (kind === 'video' ? 'video/webm' : 'audio/webm');
        const blob = new Blob(chunks, { type });
        const extension = type.includes('mp4') ? (kind === 'video' ? 'mp4' : 'm4a') : 'webm';
        if (blob.size) setAttachment(new File([blob], (kind === 'video' ? 'video-messaggio-' : 'messaggio-vocale-') + Date.now() + '.' + extension, { type }));
        stream.getTracks().forEach(track => track.stop()); recorderRef.current = null; setRecording('');
      };
      recorder.start(500); setRecording(kind); setAttachMenuOpen(false);
    } catch (e) { setError(e.message || 'Accesso a microfono o fotocamera non riuscito.'); }
  }
  function stopMediaRecording() { if (recorderRef.current?.state === 'recording') recorderRef.current.stop(); }
  async function sendLocation() {
    if (!requireLifetimeUnlock('Condivisione posizione')) return;
    if (!navigator.geolocation || !active || !user || busy) return;
    setBusy(true); setError('');
    navigator.geolocation.getCurrentPosition(async position => {
      const { latitude, longitude } = position.coords;
      let body = '📍 La mia posizione: https://www.google.com/maps?q=' + latitude + ',' + longitude;
      let metadata = { latitude, longitude, accuracy_m: Math.round(position.coords.accuracy) };
      if (riverDbSignalsEnabled) {
        try {
          if (enigmaActive) throw new Error('ENIGMA non è ancora supportato dal runtime RiverDB.');
          await riverDbSignals.sendMessage({ conversationId: active, body, messageType: 'location', metadata });
          setBusy(false);
          await Promise.all([loadMessages(active), loadConversations(user.id)]);
        } catch (error) { setBusy(false); setError('Posizione non inviata: ' + (error?.message || 'errore')); }
        return;
      }
      if (enigmaActive) {
        try {
          const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
          if (keyError) throw keyError;
          const peerDeviceId = peerKeys?.[0]?.device_id;
          if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
          body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, body);
          metadata = { enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
        } catch (e) { setBusy(false); setError('Posizione non inviata: ' + e.message); return; }
      }
      const messageId = createCallId();
      const { error: sendError } = await supabase.from('rs_chat_messages').insert({
        id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'location', metadata
      });
      setBusy(false);
      if (sendError) setError(sendError.message);
      else { void dispatchSignalsPush('message', messageId); await loadMessages(active); }
    }, err => { setBusy(false); setError(err.message || 'Posizione non disponibile.'); }, { enableHighAccuracy: true, timeout: 12000 });
  }

  async function sendSticker(sticker) {
    if (!requireLifetimeUnlock('Sticker')) return;
    if (!active || !user || busy) return;
    if (riverDbSignalsEnabled) {
      if (enigmaActive) { setError('Disattiva ENIGMA prima di inviare sticker con il runtime RiverDB.'); return; }
      setBusy(true); setError('');
      try {
        await riverDbSignals.sendMessage({ conversationId: active, body: sticker, messageType: 'sticker', metadata: { sticker } });
        setStickerOpen(false);
        await Promise.all([loadMessages(active), loadConversations(user.id)]);
      } catch (error) { setError('Sticker non inviato: ' + (error?.message || 'errore')); }
      finally { setBusy(false); }
      return;
    }
    setBusy(true); setError('');
    let body = sticker;
    let metadata = { sticker };
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, sticker);
        metadata = { enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
      } catch (e) { setBusy(false); setStickerOpen(false); setError('Sticker non inviato: ' + e.message); return; }
    }
    const messageId = createCallId();
    const { error: e } = await supabase.from('rs_chat_messages').insert({ id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'sticker', metadata });
    setBusy(false); setStickerOpen(false);
    if (e) setError(e.message); else { void dispatchSignalsPush('message', messageId); await Promise.all([loadMessages(active), loadConversations(user.id)]); }
  }

  function addEmoji(emoji) { setDraft(v => v + emoji); setEmojiOpen(false); }

  async function sendMoneyIntent(e) {
    e.preventDefault();
    const amount = Number(String(moneyAmount).replace(',', '.'));
    if (!active || !user || busy || !Number.isFinite(amount) || amount <= 0 || amount > 10000) return;
    const labels = { send: '💸 Proposta di invio denaro', request: '💰 Richiesta di denaro', donate: '🎁 Proposta di donazione', receive_donation: '🙏 Richiesta di donazione' };
    let body = labels[moneyAction] + '\\nImporto: € ' + amount.toFixed(2) + (moneyReason.trim() ? '\\nCausale: ' + moneyReason.trim() : '') + '\\n\\nStato: da concordare. Nessun pagamento è stato eseguito.';
    let metadata = { kind: 'money_intent', action: moneyAction, amount, currency: 'EUR', reason: moneyReason.trim(), status: 'awaiting_provider' };
    if (riverDbSignalsEnabled) {
      if (enigmaActive) { setError('ENIGMA non è ancora supportato dal runtime RiverDB.'); return; }
      setBusy(true); setError('');
      try {
        await riverDbSignals.sendMessage({ conversationId: active, body, messageType: 'text', metadata });
        setMoneyAction(''); setMoneyAmount(''); setMoneyReason('');
        await Promise.all([loadMessages(active), loadConversations(user.id)]);
      } catch (error) { setError('Non è stato possibile inviare la proposta: ' + (error?.message || 'errore')); }
      finally { setBusy(false); }
      return;
    }
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, body);
        metadata = { enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
      } catch (e) { setBusy(false); setError('Proposta non inviata: ' + e.message); return; }
    }
    setBusy(true); setError('');
    const messageId = createCallId();
    const { error: e1 } = await supabase.from('rs_chat_messages').insert({
      id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'text', metadata
    });
    setBusy(false);
    if (e1) { setError('Non è stato possibile inviare la proposta: ' + e1.message); return; }
    void dispatchSignalsPush('message', messageId);
    setMoneyAction(''); setMoneyAmount(''); setMoneyReason('');
    await Promise.all([loadMessages(active), loadConversations(user.id)]);
  }

  async function sendAssistantMessage(e) {
    e?.preventDefault?.();
    if (!requireLifetimeUnlock('RiverSSAI dentro Signals')) return;
    const content = assistantDraft.trim();
    if (!content || assistantBusy) return;
    const nextMessages = [...assistantMessages, { role: 'user', content }].slice(-10);
    setAssistantMessages(nextMessages);
    setAssistantDraft('');
    setAssistantBusy(true);
    setAssistantError('');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('La sessione non è attiva. Accedi di nuovo a SpaceSignals.');
      const response = await fetch('/api/river-ai/signals-base', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ messages: nextMessages })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || 'Nova · Nova non disponibile.');
      if (typeof payload.answer !== 'string' || !payload.answer.trim()) throw new Error('Nova · Nova non ha restituito una risposta valida.');
      setAssistantMessages(current => [...current, { role: 'assistant', content: payload.answer.trim() }].slice(-10));
    } catch (assistantError) {
      setAssistantError(assistantError?.message || 'Connessione Nova · Nova non riuscita.');
      setAssistantDraft(content);
    } finally {
      setAssistantBusy(false);
    }
  }

  useEffect(() => {
    let alive = true;
    async function loadRiverAiSignalsPreferences() {
      if (!user?.id) {
        setRiverAiEnabled(false);
        setRiverAiEvents([]);
        setRiverAiMode('balanced');
        setRiverAiMutedCategories([]);
        return;
      }
      setRiverAiPreferencesLoading(true);
      const { data: preference, error: preferenceError } = await supabase
        .from('rs_ai_personalization_preferences')
        .select('enabled,diversity_mode,muted_categories')
        .eq('user_id', user.id)
        .maybeSingle();
      if (!alive) return;
      if (!preferenceError && preference) {
        setRiverAiEnabled(Boolean(preference.enabled));
        setRiverAiMode(preference.diversity_mode || 'balanced');
        setRiverAiMutedCategories(preference.muted_categories || []);
      } else {
        setRiverAiEnabled(false);
        setRiverAiMode('balanced');
        setRiverAiMutedCategories([]);
      }
      if (!preferenceError && preference?.enabled) {
        // Cross-app RiverAI signals are feature/category metadata only.
        // Private message bodies, call content and attachments are never read here.
        const { data: events } = await supabase
          .from('rs_ai_personalization_events')
          .select('event_type,category,watch_seconds,created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(200);
        if (alive) setRiverAiEvents(events || []);
      } else if (alive) setRiverAiEvents([]);
      if (alive) setRiverAiPreferencesLoading(false);
    }
    loadRiverAiSignalsPreferences();
    return () => { alive = false; };
  }, [user?.id]);

  async function saveRiverAiSignalsPreferences(next = {}) {
    if (!user?.id) { setNotice('Accedi a SpaceSignals per gestire RiverAI.'); return; }
    setRiverAiPreferencesSaving(true);
    const enabled = next.enabled ?? riverAiEnabled;
    const diversityMode = next.diversityMode ?? riverAiMode;
    const mutedCategories = next.mutedCategories ?? riverAiMutedCategories;
    const { error: saveError } = await supabase.from('rs_ai_personalization_preferences').upsert({
      user_id: user.id,
      enabled,
      diversity_mode: diversityMode,
      muted_categories: mutedCategories,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    if (saveError) {
      setNotice('RiverAI non è ancora attivo sul database: serve la migrazione RiverAI.');
    } else {
      setRiverAiEnabled(enabled);
      setRiverAiMode(diversityMode);
      setRiverAiMutedCategories(mutedCategories);
      if (!enabled) setRiverAiEvents([]);
      setNotice(enabled ? 'RiverAI attivato: userà solo le tue interazioni RiverSpend consentite.' : 'RiverAI disattivato; i suggerimenti tornano neutrali.');
    }
    setRiverAiPreferencesSaving(false);
  }

  async function trackRiverAiSignalsFeature(featureId) {
    if (!user?.id || !riverAiEnabled) return false;
    const feature = SIGNALS_RIVER_AI_FEATURES.find((item) => item.id === featureId);
    if (!feature) return false;
    const result = await recordRiverAIEvent(supabase, {
      userId: user.id,
      surface: 'signals',
      eventType: 'feature_open',
      contentId: feature.id,
      category: feature.category
    });
    if (result.recorded) {
      setRiverAiEvents((previous) => [{
        event_type: 'feature_open',
        category: normalizeRiverAICategory(feature.category),
        watch_seconds: 0,
        created_at: new Date().toISOString()
      }, ...previous].slice(0, 200));
    }
    return Boolean(result.recorded);
  }

  const riverAiFeatureRecommendations = useMemo(
    () => rankRiverAIRecommendations(SIGNALS_RIVER_AI_FEATURES, riverAiEvents, {
      diversityMode: riverAiMode,
      mutedCategories: riverAiMutedCategories
    }),
    [riverAiEvents, riverAiMode, riverAiMutedCategories]
  );

  function openRiverAiFeature(featureId) {
    void trackRiverAiSignalsFeature(featureId);
    setRiverAiPanelOpen(false);
    if (featureId === 'assistant') {
      if (requireLifetimeUnlock('RiverSSAI dentro Signals')) setAssistantOpen(true);
    } else if (featureId === 'area51') {
      if (requireLifetimeUnlock('AREA51')) setArea51Open(true);
    } else if (featureId === 'morse') {
      if (requireLifetimeUnlock('Morse e Walkie')) { setFieldToolsTab('morse'); setFieldToolsOpen(true); }
    } else if (featureId === 'meetings') {
      if (activeConversation?.conversation_type === 'group' && requireLifetimeUnlock('RiverMeet · videochiamate di gruppo')) setGroupMeetingOpen(true);
      else setNotice('Apri una conversazione di gruppo per avviare RiverMeet.');
    } else if (featureId === 'calls') {
      if (active && !callInfo && !incomingCall) startCall('audio');
      else setNotice('Apri una conversazione per avviare una chiamata.');
    } else if (featureId === 'enigma') {
      if (activeConversation?.conversation_type === 'group') setNotice('ENIGMA è disponibile solo nelle chat private.');
      else if (signalsUnlocked && active) (enigmaActive ? disableEnigma() : enableEnigma());
      else if (!active) setNotice('Apri una chat privata per attivare ENIGMA con il consenso di entrambi.');
      else openLifetimeUpgrade('ENIGMA');
    }
  }

  const filteredPeople = useMemo(() => {
    const existingContacts = new Set(conversations.filter(c => c.conversation_type !== 'group').map(c => c.participant_one === user?.id ? c.participant_two : c.participant_one));
    return profiles.filter(p => !existingContacts.has(p.id) &&
      (p.display_name || 'Membro RiverSpend').toLowerCase().includes(search.toLowerCase())
    );
  }, [profiles, search, conversations, user]);

  return <>
    <Head>
      <title>SpaceSignals by RiverSpend</title>
      <meta name="description" content="Messaggi privati SpaceSignals" />
      <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
      <meta name="theme-color" content="#063b4b" />
      <link rel="icon" href="/icons/riverspace-signals-192.svg?v=20261209-gold-static" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/icons/riverspace-signals-192.svg?v=20261209-gold-static" />
    </Head>
    {installPanelOpen && !isInstalled && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-install-title">
      <section className="w-full max-w-sm rounded-3xl border border-amber-300/70 bg-white p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-teal-50"><img src="/icons/riverspace-signals-192.svg?v=20261209-gold-static" alt="SpaceSignals" className="h-full w-full object-contain" /></div>
        <h2 id="signals-install-title" className="text-2xl font-black text-[#073b4c]">Installa SpaceSignals</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">Aggiungi Signals al telefono e aprilo dalla sua icona, come una normale app.</p>
        <button type="button" onClick={installApp} className="mt-5 w-full rounded-xl bg-[#087e8b] px-4 py-3 font-extrabold text-white shadow-lg">{installPrompt ? 'INSTALLA SPACESIGNALS' : 'COME INSTALLARE'}</button>
        {installMessage && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">{installMessage}</p>}
        {!installPrompt && <p className="mt-3 text-xs text-slate-300">Su Android con Chrome: menu ⋮ → “Installa app” oppure “Aggiungi a schermata Home”. Su iPhone: Safari → Condividi → “Aggiungi alla schermata Home”. SpaceSignals è una web app installabile: questo pulsante non scarica un APK.</p>}
        <button type="button" onClick={() => setInstallPanelOpen(false)} className="mt-4 text-sm font-semibold text-slate-500 underline">Continua sul sito</button>
      </section>
    </div>}
    <SignalsArea51 open={area51Open && signalsUnlocked} onClose={() => setArea51Open(false)} onOpenFieldTools={(tab) => { if (requireLifetimeUnlock('Strumenti avanzati')) { setFieldToolsTab(tab); setFieldToolsOpen(true); } }} onOpenEnigma={() => { if (requireLifetimeUnlock('ENIGMA')) setNotice(active ? 'ENIGMA è disponibile nella barra di sicurezza della conversazione aperta.' : 'Apri una conversazione per attivare ENIGMA con il consenso di entrambi.'); }} />
    <SignalsFieldTools open={fieldToolsOpen && signalsUnlocked} onClose={() => setFieldToolsOpen(false)} initialTab={fieldToolsTab} canTalk={Boolean(user && active && signalsUnlocked)} onVoiceReady={(file) => {
      setAttachment(file);
      setAttachMenuOpen(false);
      setNotice('Messaggio PTT pronto nella conversazione. Puoi ascoltarlo e premere Invia.');
    }} />
    <main translate="no" data-theme={resolvedTheme} data-texture={visualSettings.texture} style={{ fontFamily: visualSettings.font === 'serif' ? 'Georgia, serif' : visualSettings.font === 'mono' ? 'ui-monospace, monospace' : visualSettings.font === 'rounded' ? 'Trebuchet MS, sans-serif' : 'system-ui, sans-serif', fontSize: visualSettings.fontSize === 'large' ? '17px' : visualSettings.fontSize === 'small' ? '14px' : '16px', backgroundImage: getSignalsWallpaperBackground(customWallpaper, wallpaperPreset, visualSettings.brightness), backgroundSize: 'cover', backgroundPosition: 'center', backgroundAttachment: 'fixed', '--signals-accent': visualSettings.accent }} className="signals-app flex h-[100dvh] flex-col overflow-hidden bg-[#05090d] text-slate-100">
      <header className="shrink-0 bg-[#073b4c] px-3 py-2 text-white shadow md:px-4 md:py-3">
        <div className="relative flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <img src="/icons/riverspace-signals-192.svg?v=20261209-gold-static" alt="SpaceSignals" className="h-8 w-8 shrink-0 rounded-full bg-white p-1 md:h-10 md:w-10" />
            <div className="min-w-0"><div className="truncate text-base font-bold tracking-wide md:text-lg">SpaceSignals by RiverSpend</div><div className="truncate text-[10px] text-teal-100 md:text-xs">YOUR SPACE · YOUR SIGNAL</div></div>
          </div>
          <button type="button" onClick={() => setMoreMenuOpen(v => !v)} aria-label="Apri le opzioni SpaceSignals" aria-expanded={moreMenuOpen} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-200/50 bg-white/10 text-2xl font-bold text-white shadow-sm hover:bg-white/20">⋮</button>
          {moreMenuOpen && <nav aria-label="Opzioni SpaceSignals" className="absolute right-12 top-12 z-[60] max-h-[75dvh] w-[min(88vw,320px)] overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1 text-sm text-slate-800 shadow-2xl">
            {activeConversation?.conversation_type === 'group' && <button type="button" onClick={() => { setMoreMenuOpen(false); openGroupManagement(); }} className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left font-semibold hover:bg-teal-50"><span className="text-lg">⚙️</span><span>Gestisci gruppo</span></button>}
            {[
              ['🎭','Aspetto e avatar','__APPEARANCE__'],
              ['👥','Crea gruppo','__CREATE_GROUP__'],
              ['📱','Collega un dispositivo','Apri Signals sul secondo dispositivo e completa il collegamento ENIGMA.'],
              ['🛟','Centro assistenza','Centro assistenza SpaceSignals in preparazione.'],
              ['✉️','Invia un feedback','Feedback SpaceSignals: funzione di invio da collegare.'],
              ['🛡️','Info sulla privacy','ENIGMA è beta e richiede il consenso di entrambi.'],
              ['🚩','Segnalazioni persone e canali','Le segnalazioni richiedono ancora un flusso dedicato.'],
              ['ℹ️','Info App','SpaceSignals · RiverSpend']
            ].map(([icon,label,detail]) => <button key={label} type="button" onClick={() => { setMoreMenuOpen(false); if (label === 'Aspetto e avatar') setAvatarDialogOpen(true); else if (label === 'Crea gruppo') { if (!requireLifetimeUnlock('Chat di gruppo')) return; setGroupNameDraft(''); setGroupMemberSearch(''); setGroupSelectedIds([]); setGroupDialogOpen(true); } else if (label === 'Collega un dispositivo') { if (!requireLifetimeUnlock('Collegamento dispositivi ENIGMA')) return; setNotice(detail); } else setNotice(detail); }} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-teal-50"><span className="text-lg">{icon}</span><span>{label}{['Crea gruppo','Collega un dispositivo'].includes(label) && !signalsUnlocked ? ' 🔒' : ''}</span></button>)}
            <button type="button" onClick={() => { setMoreMenuOpen(false); if (requireLifetimeUnlock('AREA51')) setArea51Open(true); }} className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-left font-semibold text-emerald-900 hover:bg-emerald-50"><span className="text-lg">🚨</span><span>AREA51 · TOP SECRET{signalsUnlocked ? '' : ' 🔒'}</span></button>
          </nav>}
          <button type="button" onClick={() => setSignalsMenuOpen(v => !v)} aria-label="Apri il menu SpaceSignals" aria-expanded={signalsMenuOpen} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-200/50 bg-white/10 text-2xl font-bold text-white shadow-sm hover:bg-white/20">☰</button>
          {signalsMenuOpen && <nav aria-label="Menu SpaceSignals" className="absolute right-0 top-12 z-50 grid w-[min(88vw,340px)] grid-cols-2 gap-2 rounded-2xl border border-cyan-200/30 bg-[#06283b] p-3 text-sm text-white shadow-2xl">
            <div className="col-span-2 rounded-xl border border-white/15 bg-white/5 p-2">
              <div className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-cyan-100">Aspetto SpaceSignals</div>
              <div className="grid grid-cols-3 gap-1">
                <button type="button" aria-pressed={themeMode === 'light'} onClick={() => chooseTheme('light')} className={`rounded-lg px-2 py-2 text-xs font-semibold ${themeMode === 'light' ? 'bg-white text-slate-950' : 'bg-slate-950/60 text-white'}`}>☀️ Giorno</button>
                <button type="button" aria-pressed={themeMode === 'dark'} onClick={() => chooseTheme('dark')} className={`rounded-lg px-2 py-2 text-xs font-semibold ${themeMode === 'dark' ? 'bg-white text-slate-950' : 'bg-slate-950/60 text-white'}`}>🌙 Notte</button>
                <button type="button" aria-pressed={themeMode === 'system'} onClick={() => chooseTheme('system')} className={`rounded-lg px-2 py-2 text-xs font-semibold ${themeMode === 'system' ? 'bg-white text-slate-950' : 'bg-slate-950/60 text-white'}`}>🔄 Auto</button>
              </div>
            </div>
            {user && !pushSubscriptionReady && <button type="button" onClick={() => { enableSignalsNotifications(); setSignalsMenuOpen(false); }} className="col-span-2 rounded-xl border border-red-200/40 bg-red-950/40 px-3 py-3 text-left font-semibold">🔔 {notificationPermission === 'granted' ? 'Completa gli avvisi' : 'Attiva avvisi'}</button>}
            {user && <button type="button" onClick={() => { setRiverAiPanelOpen(true); setSignalsMenuOpen(false); }} className="col-span-2 rounded-xl border border-cyan-200/50 bg-gradient-to-r from-[#06465a] to-[#173c58] px-3 py-3 text-left font-bold text-cyan-50">✦ RiverAI · I tuoi suggerimenti</button>}
            <button type="button" onClick={() => { void trackRiverAiSignalsFeature('area51'); if (requireLifetimeUnlock('AREA51')) setArea51Open(true); setSignalsMenuOpen(false); }} className="rounded-xl border border-amber-300/50 bg-[#263b2a] px-3 py-3 text-left font-bold text-amber-100">🚨 AREA51 · TOP SECRET {signalsUnlocked ? '' : '🔒'}</button>
            <button type="button" onClick={() => { setNotice('Tutte le funzioni SpaceSignals sono disponibili gratuitamente in questa versione.'); setSignalsMenuOpen(false); }} className="rounded-xl bg-emerald-300 px-3 py-3 text-left font-bold text-slate-900">✓ Tutte le funzioni gratuite</button>
            <button type="button" onClick={() => { void trackRiverAiSignalsFeature('enigma'); if (activeConversation?.conversation_type === 'group') setNotice('ENIGMA è disponibile solo nelle chat private.'); else if (signalsUnlocked && active) (enigmaActive ? disableEnigma() : enableEnigma()); else if (!active) setNotice('Apri una chat privata per attivare ENIGMA con il consenso di entrambi.'); else openLifetimeUpgrade('ENIGMA'); setSignalsMenuOpen(false); }} className="rounded-xl border border-amber-300/50 bg-amber-50/10 px-3 py-3 text-left font-semibold text-amber-100">🔐 ENIGMA · {enigmaActive ? 'Disattiva' : signalsUnlocked ? 'Attiva' : 'Sblocca'}</button>
            <button type="button" onClick={() => { setMoneyAction('send'); setMoreMenuOpen(false); setSignalsMenuOpen(false); if (!active) setNotice('Apri una conversazione per inviare o richiedere denaro. Le opzioni sono disponibili senza Premium.'); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">💸 Invia / richiedi denaro</button>
            <button type="button" onClick={() => { void trackRiverAiSignalsFeature('morse'); if (requireLifetimeUnlock('Morse e Walkie')) { setFieldToolsTab('nato'); setFieldToolsOpen(true); } setSignalsMenuOpen(false); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">🔠 Morse · Walkie</button>
            <button type="button" onClick={() => { void trackRiverAiSignalsFeature('morse'); if (requireLifetimeUnlock('Morse e Walkie')) { setFieldToolsTab('morse'); setFieldToolsOpen(true); } setSignalsMenuOpen(false); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">📡 Alfabeto Morse</button>
            <Link href="/river-alien-code" onClick={() => setSignalsMenuOpen(false)} className="col-span-2 rounded-xl border border-cyan-300/50 bg-gradient-to-r from-[#07566a] to-[#26345e] px-3 py-3 font-bold text-white">👽 RIVER ALIEN CODE · RAC</Link>
            <Link href="/scrollchat" onClick={() => { void trackRiverAiSignalsFeature('scrollchat'); setSignalsMenuOpen(false); }} className="col-span-2 rounded-xl border border-violet-300/50 bg-gradient-to-r from-violet-700 to-fuchsia-700 px-3 py-3 font-bold text-white">🎬 ScrollChat by RiverSpend · Video e storie</Link>
            <Link href="/karma-zen-relax.html" onClick={() => { void trackRiverAiSignalsFeature('relax'); setSignalsMenuOpen(false); }} className="col-span-2 rounded-xl border border-cyan-200/40 bg-gradient-to-r from-[#0c536d] to-[#263b52] px-3 py-3 font-semibold text-cyan-50">🪷 Karma · Zen Relax · Mandala</Link>
            <Link href="/riverworld-live" onClick={() => setSignalsMenuOpen(false)} className="rounded-xl bg-emerald-300 px-3 py-3 font-bold text-slate-900">🌍 Mondo in diretta</Link>
            <Link href="/riversignals-universe" onClick={() => setSignalsMenuOpen(false)} className="rounded-xl border border-amber-300/50 bg-white/10 px-3 py-3 font-semibold text-amber-100">✨ Universo Signals</Link>
            <button type="button" onClick={() => { installApp(); setSignalsMenuOpen(false); }} className="rounded-xl bg-amber-300 px-3 py-3 font-bold text-slate-900">📲 Installa app</button>
            <Link href="/" onClick={() => { void trackRiverAiSignalsFeature('shop'); setSignalsMenuOpen(false); }} className="rounded-xl border border-white/30 px-3 py-3 font-semibold">RiverSpendShop</Link>
            <Link href="/riverspend-social-network" onClick={() => { void trackRiverAiSignalsFeature('community'); setSignalsMenuOpen(false); }} className="col-span-2 rounded-xl border border-white/20 px-3 py-3 text-center font-semibold">Comunità RiverSpend</Link>
          </nav>}
        </div>
      </header>

      {pwaUpdateAvailable && <div role="status" aria-live="polite" className="shrink-0 border-b border-red-200 bg-red-50 px-3 py-2 text-red-900 shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-600 shadow-[0_0_0_4px_#fecaca]" />
            <span>Nuovo aggiornamento Signals disponibile</span>
          </div>
          <button type="button" onClick={applyAvailablePwaUpdate} disabled={!pwaCanApplyUpdate || pwaUpdateApplying} className="shrink-0 rounded-full bg-red-700 px-4 py-2 text-xs font-black text-white shadow hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50">
            {pwaUpdateApplying ? 'Download e riavvio…' : '⬇ Scarica e aggiorna'}
          </button>
          {!pwaCanApplyUpdate && <p className="w-full text-xs text-red-800">Completa o invia ciò che hai in corso: l’aggiornamento si attiverà appena Signals sarà libero.</p>}
        </div>
      </div>}



      {incomingToast && <div role="status" className="fixed left-3 right-3 top-3 z-50 mx-auto max-w-md rounded-2xl bg-[#073b4c] px-4 py-3 text-sm font-semibold text-white shadow-xl">💬 {incomingToast}</div>}
      {installMessage && <div role="status" className="mx-auto mt-3 max-w-6xl rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-900">{installMessage}</div>}
      {error && <div role="alert" className="mx-auto mt-3 max-w-6xl rounded-xl bg-red-100 px-4 py-3 text-sm text-red-800">{error}</div>}
      {notice && <div role="status" className="mx-auto mt-3 max-w-6xl rounded-xl bg-emerald-100 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      {!authReady ? <section className="mx-auto mt-12 max-w-md rounded-3xl bg-white p-7 text-center text-sm text-slate-600 shadow-lg">Ripristino della sessione…</section> : !user ? <section className="mx-auto mt-12 max-w-md rounded-3xl bg-white p-7 shadow-lg">
        <div className="mb-5 text-center text-5xl">💬</div>
        <h1 className="text-center text-2xl font-bold text-[#073b4c]">Entra in Signals</h1>
        <p className="mt-2 text-center text-sm text-slate-600">Accedi con la tua email per inviare e ricevere messaggi privati.</p>
        <form onSubmit={sendLogin} className="mt-6 space-y-3">
          <label className="block text-sm font-semibold">La tua email</label>
          <input type="email" required value={email} onChange={e => setEmail(e.target.value)} disabled={otpSent} placeholder="nome@email.com" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-teal-600 disabled:bg-slate-50" />
          {otpSent && <><label className="block text-sm font-semibold">Codice di attivazione</label><input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}|[0-9]{8}" maxLength={8} required value={emailOtp} onChange={e => setEmailOtp(e.target.value.replace(/\D/g,'').slice(0,8))} placeholder="12345678" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-2xl tracking-[0.4em] outline-none focus:border-teal-600" /></>}
          <button disabled={busy} className="w-full rounded-xl bg-[#087e8b] px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Attendi…' : otpSent ? 'Attiva e accedi' : 'Invia codice di attivazione'}</button>
          {otpSent && <button type="button" disabled={busy} onClick={resendLoginCode} className="w-full rounded-xl border border-teal-700 px-4 py-3 text-sm font-semibold text-teal-800 disabled:opacity-50">{busy ? 'Invio…' : '↻ Invia di nuovo il codice'}</button>}
          {otpSent && <button type="button" disabled={busy} onClick={() => { setOtpSent(false); setEmailOtp(''); setNotice('Puoi correggere l’indirizzo email e richiedere un nuovo codice.'); }} className="w-full py-2 text-sm text-teal-800 underline">Cambia email</button>}
        </form>
        <p className="mt-4 text-center text-xs text-slate-500">Il codice viene inviato all’indirizzo email. Dopo l’attivazione, la sessione resta salvata sul dispositivo.</p>
      </section> : <section className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 grid-cols-1 overflow-hidden bg-white shadow-xl md:grid-cols-[320px_1fr] md:rounded-3xl">
        <aside className={`min-h-0 overflow-y-auto border-r border-slate-200 ${active ? 'hidden md:block' : 'block'}`}>
          <div className="border-b border-slate-200 p-4">
            {signalsUnlocked ? (
            <div className="mb-3">
              <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold text-[#073b4c]">Stati · 24 ore</h2><span className="text-[10px] text-slate-400">RiverSpace</span></div>
              <div className="flex gap-4 overflow-x-auto pb-2">
                <div className="w-24 shrink-0 text-center">
                  <div className="relative mx-auto h-24 w-24">
                    <label className="grid h-24 w-24 cursor-pointer place-items-center rounded-full border-[3px] border-dashed border-teal-500 bg-teal-50 text-3xl text-teal-800" title="Scatta una foto o registra un video">📷
                      <input type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={e => setStatusFile(e.target.files?.[0] || null)} />
                    </label>
                    <label className="absolute -bottom-1 -right-1 grid h-8 w-8 cursor-pointer place-items-center rounded-full border-2 border-white bg-[#087e8b] text-lg text-white shadow" title="Scegli dalla galleria">＋
                      <input type="file" accept="image/*,video/*" className="hidden" onChange={e => setStatusFile(e.target.files?.[0] || null)} />
                    </label>
                  </div>
                  <span className="mt-2 block text-xs font-semibold">Il mio stato</span>
                </div>
                {statuses.map(s => {
                  const p = profiles.find(x => x.id === s.user_id);
                  return <button key={s.id} type="button" onClick={() => setViewStatus(s)} className="w-24 shrink-0 text-center">
                    <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-violet-600 p-[3px]"><span className="grid h-full w-full place-items-center overflow-hidden rounded-full border-2 border-white bg-teal-50 text-2xl">{s.mediaUrl && s.media_type === 'image' ? <img src={s.mediaUrl} alt="" className="h-full w-full object-cover" /> : s.media_type === 'video' ? '🎥' : '🌊'}</span></span>
                    <span className="mt-2 block truncate text-xs font-semibold">{p?.display_name || 'Membro'}</span>
                  </button>;
                })}
              </div>
              {(statusFile || statusCaption) && <div className="mt-2 rounded-xl bg-teal-50 p-2">
                {statusFile && <div className="mb-1 truncate text-xs">{statusFile.name}</div>}
                <input value={statusCaption} onChange={e => setStatusCaption(e.target.value)} placeholder="Aggiungi un testo allo stato…" className="w-full rounded-lg border border-teal-100 bg-white px-2 py-2 text-xs" />
                <div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => { setStatusFile(null); setStatusCaption(''); }} className="text-xs text-slate-500">Annulla</button><button type="button" disabled={statusBusy || (!statusFile && !statusCaption.trim())} onClick={publishStatus} className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{statusBusy ? 'Pubblico…' : 'Condividi'}</button></div>
              </div>}
            </div>
            ) : null}
            <div className="flex items-center justify-between"><h1 className="text-xl font-bold text-[#073b4c]">Messaggi</h1><span className="text-[11px] text-emerald-700">● Sessione salvata</span></div>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca persone…" className="mt-3 w-full rounded-xl bg-slate-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500" />
          </div>
          <div className="p-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Le tue conversazioni</div>
            {conversations.filter(c => signalsUnlocked || c.conversation_type !== 'group').map(c => {
              const id = c.conversation_type === 'group' ? '' : c.participant_one === user.id ? c.participant_two : c.participant_one;
              const person = profiles.find(p => p.id === id);
              const label = c.conversation_type === 'group' ? (c.group_name || 'Gruppo RiverSpace') : (person?.display_name || 'Membro RiverSpend');
              const lastMessagePreview = c.last_message_deleted_at
                ? 'Messaggio eliminato'
                : c.last_message_type === 'image' ? '📷 Foto'
                : c.last_message_type === 'video' ? '🎥 Video'
                : c.last_message_type === 'audio' ? '🎙️ Messaggio vocale'
                : c.last_message_type === 'file' ? ('📎 ' + (c.last_message_attachment_name || 'Documento'))
                : c.last_message_type === 'sticker' ? '🎨 Sticker'
                : (c.last_message_body || '').trim();
              const previewText = lastMessagePreview
                ? ((c.last_message_sender_id === user.id ? 'Tu: ' : '') + lastMessagePreview)
                : (c.conversation_type === 'group' ? 'Gruppo RiverSpace' : 'Inizia una conversazione');
              const lastMessageTime = c.last_message_at
                ? new Date(c.last_message_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
                : '';
              return <button key={c.id} onClick={() => setActive(c.id)} className={`mb-1 flex w-full items-center gap-3 rounded-xl p-3 text-left ${active === c.id ? 'bg-teal-50 ring-1 ring-teal-200' : 'hover:bg-slate-50'}`}>
                <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-cyan-200 bg-teal-100 text-xl shadow-sm">{c.conversation_type === 'group' ? '👥' : person?.appearance?.avatar_kind === 'photo' && person?.appearance?.avatarUrl ? <img key={person.appearance.avatarUrl} src={person.appearance.avatarUrl} alt={`Foto profilo di ${label}`} className="h-full w-full object-cover" /> : (person?.appearance?.avatar_preset || '👤')}</span>
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{label}</span><span className="block truncate text-xs text-slate-500">{previewText}</span></span>
                <span className="flex shrink-0 flex-col items-end gap-1">{lastMessageTime && <time className="text-[10px] text-slate-400">{lastMessageTime}</time>}{(unreadCounts[c.id] || 0) > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{unreadCounts[c.id]}</span>}</span>
              </button>;
            })}
            <div className="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-slate-400">Trova persone</div>
            {filteredPeople.map(p => <button key={p.id} disabled={busy} onClick={() => startChat(p)} className="mb-1 flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-slate-50 disabled:opacity-50">
              <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-amber-100 text-lg">{p.appearance?.avatar_kind === "photo" && p.appearance?.avatarUrl ? <img src={p.appearance.avatarUrl} alt="Avatar" className="h-full w-full object-cover" /> : (p.appearance?.avatar_preset || "👤")}</span>
              <span className="truncate font-medium">{p.display_name || 'Membro RiverSpend'}</span>
              <span className="ml-auto text-xs text-teal-700">Scrivi</span>
            </button>)}
            {!filteredPeople.length && <p className="px-3 text-sm text-slate-400">Nessun altro profilo disponibile.</p>}
          </div>
        </aside>

        <div className={`flex min-h-0 flex-col overflow-hidden ${active ? 'flex' : 'hidden md:flex'}`}>
          {active ? <>
            <div className="flex min-w-0 items-center gap-2 border-b border-slate-200 px-2 py-3 sm:gap-3 sm:px-4">
              <button onClick={async () => { setActive(''); if (user?.id) { try { await loadPeople(user.id); } catch (e) { setError('Aggiornamento delle immagini profilo non riuscito: ' + (e?.message || 'errore')); } } }} className="shrink-0 rounded-lg px-2 py-1 text-xl md:hidden" aria-label="Torna ai contatti">‹</button>
              <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-cyan-300 bg-teal-100 text-xl">{otherProfile?.appearance?.avatar_kind === "photo" && otherProfile?.appearance?.avatarUrl ? <img src={otherProfile.appearance.avatarUrl} alt="Avatar contatto" className="h-full w-full object-cover" /> : (otherProfile?.appearance?.avatar_preset || "👤")}</span>
              <div className="min-w-0 flex-1"><div className="truncate font-bold">{activeConversation?.conversation_type === 'group' ? (activeConversation.group_name || 'Gruppo RiverSpace') : (otherProfile?.display_name || 'Membro RiverSpend')}</div><div className="truncate text-xs text-emerald-600">{activeConversation?.conversation_type === 'group' ? 'Gruppo RiverSpace' : 'Conversazione privata'}</div></div>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {activeConversation?.conversation_type === 'group' ? <button type="button" onClick={() => { void trackRiverAiSignalsFeature('meetings'); if (requireLifetimeUnlock('RiverMeet · videochiamate di gruppo')) setGroupMeetingOpen(true); }} disabled={Boolean(callInfo || incomingCall || groupMeetingOpen)} aria-label="Avvia meeting di gruppo" title="RiverMeet · Videochiamata di gruppo" className="grid h-9 w-9 place-items-center rounded-full bg-cyan-100 text-lg text-cyan-900 disabled:opacity-40">👥</button> : <>
                  <button type="button" onClick={() => { void trackRiverAiSignalsFeature('calls'); startCall('audio'); }} disabled={Boolean(callInfo || incomingCall)} aria-label="Avvia chiamata audio" title="Chiama con audio" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-50 text-lg text-emerald-800 disabled:opacity-40">📞</button>
                  <button type="button" onClick={() => { void trackRiverAiSignalsFeature('calls'); startCall('video'); }} disabled={Boolean(callInfo || incomingCall)} aria-label="Avvia videochiamata" title="Videochiama" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-50 text-lg text-teal-800 disabled:opacity-40">🎥</button>
                </>}
                <Link href="/karma-zen-relax.html" className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/60 bg-[#073b4c] px-1.5 py-1.5 text-[11px] font-semibold text-white sm:px-2"><img src="/images/karma-zen-animated.svg?v=1" alt="" className="h-6 w-6 rounded-full object-cover" />Karma</Link>

              </div>
            </div>

            {moneyAction && active && <div className="shrink-0 border-b border-amber-200 bg-amber-50 p-3">
              <form onSubmit={sendMoneyIntent} className="mx-auto max-w-xl space-y-2">
                <div className="flex items-center justify-between gap-2"><strong className="text-sm text-amber-950">Pagamenti e denaro</strong><button type="button" onClick={() => setMoneyAction("")} className="rounded-full px-2 text-lg text-slate-500" aria-label="Chiudi">×</button></div>
                <div className="grid grid-cols-2 gap-2">
                  {[['send','💸 Invia denaro'],['request','💰 Richiedi denaro'],['donate','🎁 Fai una donazione'],['receive_donation','🙏 Richiedi donazione']].map(([value,label]) => <button key={value} type="button" onClick={() => setMoneyAction(value)} aria-pressed={moneyAction===value} className={'rounded-xl border px-3 py-2 text-xs font-bold '+(moneyAction===value?'border-teal-700 bg-teal-100 text-teal-950':'border-amber-200 bg-white text-slate-700')}>{label}</button>)}
                </div>
                <div className="grid grid-cols-[110px_1fr] gap-2"><label className="text-xs font-semibold text-slate-700" htmlFor="signals-money-amount">Importo (€)</label><input id="signals-money-amount" type="number" min="0.01" max="10000" step="0.01" required value={moneyAmount} onChange={e => setMoneyAmount(e.target.value)} placeholder="10.00" className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" /></div>
                <div className="grid grid-cols-[110px_1fr] gap-2"><label className="text-xs font-semibold text-slate-700" htmlFor="signals-money-reason">Causale</label><input id="signals-money-reason" maxLength={120} value={moneyReason} onChange={e => setMoneyReason(e.target.value)} placeholder="Motivo (facoltativo)" className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" /></div>
                <p className="text-[11px] leading-snug text-amber-900">Questa funzione invia una proposta nella chat. Non trasferisce denaro: il pagamento reale sarà attivato solo dopo il collegamento sicuro del gestore.</p>
                <div className="flex justify-end"><button type="submit" disabled={busy || !moneyAmount || Number(String(moneyAmount).replace(",", ".")) <= 0} className="rounded-lg bg-[#087e8b] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{busy ? "Invio…" : "Invia nella chat"}</button></div>
              </form>
            </div>}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[#f4fafa] p-3 md:p-4">
              {messages.length === 0 && <div className="mx-auto mt-12 max-w-xs text-center text-sm text-slate-400">Questa conversazione è pronta. Invia il tuo primo messaggio 👋</div>}
              {messages.map(m => {
                const mine = m.sender_id === user.id;
                const senderProfile = profiles.find(profile => profile.id === m.sender_id);
                const senderAppearance = mine ? myAppearance : senderProfile?.appearance;
                const senderLabel = mine ? 'Tu' : (senderProfile?.display_name || 'Contatto');
                return <div key={m.id} className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
                {!mine && <div className="mb-1 shrink-0 scale-75 origin-bottom"><SignalsAvatar appearance={senderAppearance} fallback="✨" label={senderLabel} /></div>}
                <div className={`max-w-[78%] rounded-2xl px-4 py-2 shadow-sm md:max-w-[68%] ${mine ? 'rounded-br-sm bg-[#087e8b] text-white' : 'rounded-bl-sm bg-white text-slate-800'}`}>
                  {m.metadata?.upload_status === 'uploading' && <div className="mb-2 text-xs opacity-80">⏳ Invio del file in corso…</div>}
                  {m.metadata?.upload_status === 'failed' && <div className="mb-2 text-xs text-red-600">⚠️ Invio del file non riuscito<div className="mt-1"><button type="button" onClick={() => removeFailedAttachmentMessage(m)} className="rounded-lg border border-red-300 px-2 py-1 text-xs font-semibold underline">Rimuovi messaggio non riuscito</button></div></div>}
                  {m.message_type === 'sticker' && <div className="py-1 text-center text-6xl">{m.displayBody || m.body}</div>}
                  {m.message_type === 'image' && mediaUrls[m.id] && <a href={mediaUrls[m.id]} target="_blank" rel="noreferrer"><img src={mediaUrls[m.id]} alt={m.attachment_name || 'Immagine condivisa'} className="mb-2 max-h-64 max-w-full rounded-xl object-contain" /></a>}
                  {m.message_type === 'audio' && mediaUrls[m.id] && <audio controls preload="metadata" src={mediaUrls[m.id]} className="mb-2 max-w-full" />}
                  {m.message_type === 'video' && mediaUrls[m.id] && <video controls playsInline preload="metadata" src={mediaUrls[m.id]} className="mb-2 max-h-64 max-w-full rounded-xl" />}
                  {m.message_type === 'file' && mediaUrls[m.id] && <a href={mediaUrls[m.id]} target="_blank" rel="noreferrer" className="mb-2 block rounded-lg bg-black/10 px-3 py-2 text-sm underline">📎 {m.attachment_name || 'Apri documento'}</a>}
                  {m.deleted_at ? <p className="whitespace-pre-wrap break-words text-sm italic opacity-75">Questo messaggio è stato eliminato</p> : <p className="whitespace-pre-wrap break-words text-sm">{m.displayBody || m.body}</p>}
                  <div className={`mt-1 text-right text-[10px] ${m.sender_id === user.id ? 'text-teal-100' : 'text-slate-400'}`}>{m.edited_at ? 'Modificato · ' : ''}{new Date(m.created_at).toLocaleString('it-IT', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}{m.sender_id === user.id && !m.deleted_at && m.message_type === 'text' && !m.metadata?.enigma && <><button type="button" onClick={() => { setEditingMessage(m); setDraft(m.body || ''); }} className="ml-2 underline">Modifica</button><button type="button" onClick={() => deleteOwnMessage(m)} className="ml-2 underline">Elimina</button></>}</div>
                </div>
                {mine && <div className="mb-1 shrink-0 scale-75 origin-bottom"><SignalsAvatar appearance={senderAppearance} fallback="🌊" label={senderLabel} /></div>}
              </div>;
              })}
              <div ref={messagesEndRef} aria-hidden="true" />
            </div>
            {editingMessage && <div className="flex items-center justify-between border-t border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"><span>Modifica messaggio</span><button type="button" onClick={() => { setEditingMessage(null); setDraft(''); }} className="font-semibold underline">Annulla</button></div>}
            <form onSubmit={sendMessage} className="relative flex items-end gap-1.5 border-t border-slate-200 bg-white p-2 md:gap-2 md:p-3">
              <div className="flex shrink-0 flex-col items-center gap-1"><button type="button" onClick={() => { void trackRiverAiSignalsFeature('assistant'); if (requireLifetimeUnlock('RiverSSAI dentro Signals')) setAssistantOpen(v => !v); }} aria-label="Apri Nova · RiverSSAI" title={signalsUnlocked ? 'Nova · RiverSSAI' : 'Nova · RiverSSAI · Premium'} className="grid h-8 w-8 place-items-center rounded-full border border-amber-300 bg-[#073b4c] text-lg text-white shadow-md">{signalsUnlocked ? '🤖' : '🔒'}</button><button type="button" onClick={() => { setAttachMenuOpen(v => !v); setEmojiOpen(false); }} className="rounded-xl bg-slate-100 px-2 py-2 text-lg md:px-3 md:py-3 md:text-xl" title="Apri allegati e condivisione" aria-label="Apri menu allegati">📎</button></div>
              {attachMenuOpen && <div className="absolute bottom-16 left-2 z-20 grid w-[min(310px,calc(100vw-24px))] grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-teal-50">🖼️ <span>Foto e video<input type="file" accept="image/*,video/*" className="hidden" onChange={e => { setAttachment(e.target.files?.[0] || null); setAttachMenuOpen(false); }} /></span></label>
                {signalsUnlocked ? <>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-teal-50">📄 <span>Documenti<input type="file" accept=".pdf,.txt,.doc,.docx,.xls,.xlsx" className="hidden" onChange={e => { setAttachment(e.target.files?.[0] || null); setAttachMenuOpen(false); }} /></span></label>
                  <button type="button" onClick={() => { setAttachMenuOpen(false); setStickerOpen(true); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎨 Sticker</button>
                  <button type="button" onClick={() => { setAttachMenuOpen(false); sendLocation(); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">📍 Posizione GPS</button>
                  <button type="button" onClick={() => startMediaRecording("audio")} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎙️ Registra vocale</button>
                </> : <button type="button" onClick={() => { setAttachMenuOpen(false); openLifetimeUpgrade('Documenti, sticker, posizione e messaggi vocali'); }} className="rounded-xl bg-amber-50 p-3 text-left text-sm font-semibold text-amber-950">🔒 Altri allegati e strumenti · Premium</button>}
                <button type="button" onClick={() => { setAttachMenuOpen(false); setEmojiOpen(true); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">😊 Emoji</button>
                <button type="button" onClick={() => startMediaRecording("video")} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎥 Registra video</button>
              </div>}
              {stickerOpen && signalsUnlocked && <div className="absolute bottom-16 left-2 z-30 w-[min(360px,calc(100vw-24px))] rounded-2xl border border-teal-200 bg-white p-3 shadow-2xl">
                <div className="mb-3 flex items-center justify-between"><div><div className="text-sm font-black text-[#073b4c]">RiverSpend™ Sticker Store</div><div className="text-[11px] text-slate-500">Scegli una collezione e invia il personaggio</div></div><button type="button" onClick={() => setStickerOpen(false)} aria-label="Chiudi sticker" className="rounded-full px-2 py-1 text-lg text-slate-500 hover:bg-slate-100">✕</button></div>
                <div className="mb-3 flex gap-2 overflow-x-auto pb-1">{[
                  {id:'siamesi',label:'Siamese',icon:'🐱'},
                  {id:'felini',label:'Gatti',icon:'🐈'},
                  {id:'cani',label:'Cani',icon:'🐶'},
                  {id:'selvatici',label:'Selvatici',icon:'🦁'},
                  {id:'volatili',label:'Volatili',icon:'🦜'},
                  {id:'dinosauri',label:'Dinosauri',icon:'🦖'},
                  {id:'fantasy',label:'Draghi & mostri',icon:'🐉'},
                  {id:'spazio',label:'Robot & spazio',icon:'🤖'}
                ].map(pack => <button key={pack.id} type="button" onClick={() => setStickerCategory(pack.id)} aria-pressed={stickerCategory===pack.id} className={'shrink-0 rounded-full border px-3 py-2 text-xs font-bold '+(stickerCategory===pack.id?'border-teal-700 bg-teal-700 text-white':'border-slate-200 bg-slate-50 text-slate-700')}>{pack.icon} {pack.label}</button>)}</div>
                <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto">{(stickerSets[stickerCategory] || []).map((x,i) => <button key={stickerCategory+'-'+i} type="button" onClick={() => sendSticker(x)} aria-label={'Invia sticker '+x} className="grid aspect-square place-items-center rounded-xl border border-teal-100 bg-gradient-to-br from-cyan-50 to-white text-4xl shadow-sm transition hover:scale-105 hover:border-teal-400">{x}</button>)}</div>
                <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-900">Catalogo iniziale RiverSpend™: questi sono sticker emoji già inviabili. Le illustrazioni originali dei personaggi e i pacchetti grafici scaricabili saranno aggiunti come contenuti separati.</div>
              </div>}
              {emojiOpen && <div className="absolute bottom-16 left-3 z-10 grid max-h-64 grid-cols-5 gap-1 overflow-y-auto rounded-2xl border bg-white p-3 shadow-xl">{['😀','😃','😄','😁','😆','😅','😂','🤣','🥹','😊','😇','🙂','😉','😍','🥰','😘','😋','😎','🤩','🥳','🤗','🤔','🙄','😴','😭','😡','🤯','😱','😌','🤝','🙏','👏','👍','👎','👌','✌️','🤞','💪','👋','❤️','🧡','💛','💚','💙','💜','🖤','🤍','💔','💕','💞','💖','💘','💝','🔥','✨','⭐','🌟','🎉','🎊','🎁','🌈','☀️','🌙','🌊','🪷','🌺','🌸','🌻','🍀','🐠','🐬','🦋','🚀','💎','💬','📍','🎵'].map(x => <button key={x} type="button" onClick={() => addEmoji(x)} className="rounded-lg p-1.5 text-3xl hover:bg-slate-100">{x}</button>)}</div>}
              {recording && <button type="button" onClick={stopMediaRecording} className="rounded-lg bg-red-100 px-2 py-2 text-xs font-semibold text-red-800">⏹ Ferma {recording === 'video' ? 'video' : 'vocale'}</button>}
              {attachment && <span className="max-w-28 truncate rounded-lg bg-teal-50 px-2 py-2 text-xs text-teal-900">{attachment.name} <button type="button" onClick={() => setAttachment(null)} aria-label="Rimuovi allegato">×</button></span>}
              <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} placeholder={editingMessage ? "Modifica il messaggio…" : "Scrivi un messaggio…"} className="max-h-24 min-h-10 flex-1 resize-y rounded-xl bg-slate-100 px-3 py-2 text-sm md:max-h-32 md:min-h-12 md:px-4 md:py-3 outline-none focus:ring-2 focus:ring-teal-500" />
              <button disabled={busy || Boolean(recording) || (!draft.trim() && !attachment)} className="rounded-xl bg-[#087e8b] px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-40 md:px-5 md:py-3 md:text-base">{editingMessage ? (busy ? 'Salvo…' : 'Salva modifica') : uploading ? 'Carico…' : busy ? '…' : 'Invia'}</button>
            </form>
          </> : <div className="grid flex-1 place-items-center p-8 text-center">
            <div><div className="text-6xl">🌊</div><h2 className="mt-4 text-2xl font-bold text-[#073b4c]">Il tuo spazio, i tuoi segnali</h2><p className="mt-2 max-w-sm text-sm text-slate-500">Scegli una conversazione oppure trova un membro RiverSpend per iniziare a scrivere.</p><Link href="/karma-zen-relax.html" className="mt-5 inline-block rounded-full border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800">🪷 Apri Karma Zen Relax</Link></div>
          </div>}
        </div>
      </section>}

      {avatarDialogOpen && user && <div className="fixed inset-0 z-[140] grid place-items-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-avatar-title">
        <section className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-cyan-300/60 bg-[#071f31] text-white shadow-2xl">
          <header className="flex shrink-0 items-center justify-between border-b border-cyan-200/20 px-5 py-4"><div><h2 id="signals-avatar-title" className="text-lg font-black">Il mio profilo</h2><p className="text-xs text-cyan-100/70">La tua identità su SpaceSignals</p></div><button type="button" onClick={() => setAvatarDialogOpen(false)} aria-label="Chiudi" className="text-2xl">×</button></header>
          <div className="overflow-y-auto">
          <div className="space-y-4 p-4">
            <div className="relative overflow-hidden rounded-2xl border border-cyan-200/20 bg-[#06131f]">
              <label className="relative block h-44 cursor-pointer sm:h-56" title="Cambia immagine di copertina">
                {coverPreviewUrl || myAppearance.coverUrl ? <img src={coverPreviewUrl || myAppearance.coverUrl} alt="Copertina profilo" className="h-full w-full object-cover" /> : <div className="grid h-full w-full place-items-center bg-[radial-gradient(ellipse_at_70%_20%,#087e8b,#06131f_70%)] text-center"><div><div className="text-4xl">🌊</div><div className="mt-2 text-sm font-bold text-cyan-100">La tua copertina SpaceSignals</div><div className="text-xs text-cyan-100/70">Aggiungi una foto panoramica</div></div></div>}
                <span className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full border-2 border-[#071f31] bg-white text-xl text-slate-900 shadow-lg">📷</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Cambia immagine di copertina" onChange={e => setCoverFile(e.target.files?.[0] || null)} />
              </label>
              <div className="flex flex-col items-center px-4 pb-4 text-center">
                <label className="-mt-12 relative block h-24 w-24 cursor-pointer" title="Cambia immagine profilo">
                  <span className="grid h-24 w-24 place-items-center overflow-hidden rounded-full border-4 border-[#071f31] bg-teal-900 text-4xl shadow-xl">{avatarPreviewUrl || (myAppearance.avatar_kind === 'photo' && myAppearance.avatarUrl) ? <img src={avatarPreviewUrl || myAppearance.avatarUrl} alt="Foto profilo" className="h-full w-full object-cover" /> : (myAppearance.avatar_preset || '🌊')}</span>
                  <span className="absolute bottom-0 right-0 grid h-8 w-8 place-items-center rounded-full border-2 border-[#071f31] bg-white text-base text-slate-900 shadow-lg">📷</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Cambia immagine profilo" onChange={e => { const file=e.target.files?.[0] || null; setAvatarFile(file); if(file) setMyAppearance(v=>({...v,avatar_kind:'photo'})); }} />
                </label>
                <h3 className="mt-3 text-xl font-black">{user.user_metadata?.full_name || user.user_metadata?.display_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Membro SpaceSignals'}</h3>
                <p className="text-sm text-cyan-100/70">@{user.user_metadata?.username || user.email?.split('@')[0] || 'utente'}</p>
                <div className="mt-4 grid w-full grid-cols-2 gap-2">
                  <button type="button" onClick={async () => { const shareData={title:'SpaceSignals by RiverSpend',text:'Sono su SpaceSignals. Entra anche tu nel mio spazio!',url:window.location.href}; try { if(navigator.share) await navigator.share(shareData); else { await navigator.clipboard.writeText(shareData.url); setNotice('Link SpaceSignals copiato.'); } } catch(e) { if(e?.name!=='AbortError') setError('Condivisione non riuscita.'); } }} className="rounded-xl bg-cyan-300 px-3 py-3 text-sm font-black text-[#052638]">↗ Condividi profilo</button>
                  <button type="button" onClick={() => setNotice('RS Spons: la condivisione del profilo è pronta; la promozione sponsorizzata sarà collegata al servizio RS Spons.')} className="rounded-xl border border-amber-300/60 bg-amber-300/10 px-3 py-3 text-sm font-bold text-amber-200">📣 RS Spons</button>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-amber-300/30 bg-gradient-to-r from-emerald-950 to-[#092d35] p-4">
              <div className="text-sm font-black text-emerald-200">RS Spons · Condividi e metti in evidenza</div>
              <p className="mt-1 text-xs leading-relaxed text-emerald-50/80">Condividi il tuo profilo SpaceSignals e prepara contenuti da promuovere nella rete RiverSpend.</p>
              <button type="button" onClick={async () => { const data={title:'SpaceSignals by RiverSpend',text:'Scopri il mio profilo SpaceSignals su RiverSpend',url:window.location.href}; try { if(navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(data.url); setNotice('Link copiato: puoi condividerlo.'); } } catch(e) { if(e?.name!=='AbortError') setError('Condivisione non riuscita.'); } }} className="mt-3 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-black text-emerald-950">Condividi con RS Spons</button>
            </div>
          </div>
          <div className="rounded-2xl border border-amber-200/30 bg-black/20 p-3">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-100">Collezione icone SpaceSignals</div>
              <div className="mb-3 flex items-center gap-3"><div className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl shadow-xl" style={{background:'linear-gradient(145deg,' + (appIconFinishes.find(x=>x.id===appIconFinish)?.light || '#fff') + ',' + (appIconFinishes.find(x=>x.id===appIconFinish)?.base || '#c58b22') + ',' + (appIconFinishes.find(x=>x.id===appIconFinish)?.dark || '#67420a') + ')'}}><span className="text-4xl font-black text-white drop-shadow-lg">SS</span></div><div><div className="font-bold">{appIconFinishes.find(x=>x.id===appIconFinish)?.name || 'Oro'}</div><p className="text-xs text-cyan-100/70">Seleziona una finitura e scarica la tua icona.</p></div></div>
              <div className="grid grid-cols-3 gap-2">{appIconFinishes.map(item => <button key={item.id} type="button" onClick={() => chooseAppIcon(item.id)} aria-pressed={appIconFinish===item.id} className={'rounded-xl border p-2 text-left '+(appIconFinish===item.id?'border-white ring-2 ring-cyan-300':'border-white/15')}><span className="mx-auto mb-1 grid h-10 w-10 place-items-center rounded-xl text-lg font-black text-white shadow" style={{background:'linear-gradient(145deg,'+item.light+','+item.base+','+item.dark+')'}}>SS</span><span className="block text-[11px]">{item.name}</span></button>)}</div>
              <button type="button" onClick={downloadAppIcon} className="mt-3 w-full rounded-xl bg-amber-300 px-3 py-2 text-sm font-black text-slate-950">Scarica icona {appIconFinishes.find(x=>x.id===appIconFinish)?.name}</button>
              <p className="mt-2 text-[10px] leading-relaxed text-cyan-100/60">Nota: il download crea un’icona personalizzata. Android non permette a una normale pagina web di sostituire automaticamente l’icona dell’app già installata; per applicarla al launcher può servire creare un nuovo collegamento o aggiornare/reinstallare l’app.</p>
            </div>
            <div className="space-y-4 p-5"><div className="rounded-2xl border border-cyan-200/30 bg-white/5 p-3">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Scegli uno stile di sfondo</div>
              <div className="grid grid-cols-3 gap-2">
                {[{id:'galaxy',name:'Galassia',style:{backgroundImage:'radial-gradient(circle at 70% 20%,#8b5cf6,#10101f 65%)'}},{id:'stadium',name:'Stadio',style:{backgroundImage:'linear-gradient(160deg,#102d28,#07131a 70%)'}},{id:'dojo',name:'Dojo',style:{backgroundImage:'repeating-linear-gradient(135deg,#59331d 0 3px,#17100c 3px 12px)'}},{id:'ocean',name:'Oceano',style:{backgroundImage:'linear-gradient(145deg,#087e8b,#041a2b)'}},{id:'forest',name:'Foresta',style:{backgroundImage:'linear-gradient(145deg,#285c3c,#06140d)'}},{id:'plain',name:'Nero',style:{backgroundImage:'linear-gradient(145deg,#05090d,#101820)'}}].map(item => <button key={item.id} type="button" onClick={() => chooseWallpaperPreset(item.id)} aria-pressed={wallpaperPreset === item.id && !customWallpaper} className={'h-16 rounded-xl border p-2 text-left text-xs font-bold text-white shadow ' + (wallpaperPreset === item.id && !customWallpaper ? 'border-white ring-2 ring-cyan-300' : 'border-white/20')} style={item.style}>{item.name}</button>)}
              </div>
              <div className="my-3 border-t border-white/10 pt-3">
              <div className="mb-3 text-xs font-bold uppercase tracking-wider text-cyan-100">Colori, luce e caratteri</div>
              <div className="mb-3"><div className="mb-2 text-xs text-cyan-100/80">Colore principale</div><div className="flex flex-wrap gap-2">{[{v:'#20c6d2',n:'Acqua'},{v:'#ffffff',n:'Bianco'},{v:'#f5c451',n:'Oro'},{v:'#e879f9',n:'Viola'},{v:'#fb7185',n:'Corallo'},{v:'#4ade80',n:'Verde'},{v:'#60a5fa',n:'Blu'}].map(x => <button key={x.v} type="button" onClick={() => updateVisualSetting('accent',x.v)} aria-label={x.n} aria-pressed={visualSettings.accent===x.v} className={'h-8 w-8 rounded-full border-2 '+(visualSettings.accent===x.v?'border-white ring-2 ring-cyan-300':'border-white/30')} style={{background:x.v}} />)}</div></div>
              <label className="mb-3 block text-xs text-cyan-100/80">Intensità illuminazione · {visualSettings.brightness}%<input type="range" min="35" max="100" value={visualSettings.brightness} onChange={e => updateVisualSetting('brightness',Number(e.target.value))} className="mt-2 w-full" /></label>
              <div className="mb-3"><div className="mb-2 text-xs text-cyan-100/80">Carattere</div><div className="grid grid-cols-2 gap-2">{[{v:'system',n:'Moderno'},{v:'serif',n:'Elegante'},{v:'mono',n:'Tecnologico'},{v:'rounded',n:'Morbido'}].map(x => <button key={x.v} type="button" onClick={() => updateVisualSetting('font',x.v)} className={'rounded-lg border px-3 py-2 text-xs '+(visualSettings.font===x.v?'border-white bg-white text-slate-950':'border-white/20 bg-white/5 text-white')}>{x.n}</button>)}</div></div>
              <div className="mb-3"><div className="mb-2 text-xs text-cyan-100/80">Dimensione lettere</div><div className="grid grid-cols-3 gap-2">{[{v:'small',n:'Piccole'},{v:'normal',n:'Normali'},{v:'large',n:'Grandi'}].map(x => <button key={x.v} type="button" onClick={() => updateVisualSetting('fontSize',x.v)} className={'rounded-lg border px-2 py-2 text-xs '+(visualSettings.fontSize===x.v?'border-white bg-white text-slate-950':'border-white/20 bg-white/5 text-white')}>{x.n}</button>)}</div></div>
              <div className="mb-2 text-xs text-cyan-100/80">Texture</div><div className="grid grid-cols-2 gap-2">{[{v:'none',n:'Pulita'},{v:'grid',n:'Griglia'},{v:'dots',n:'Punti'},{v:'lines',n:'Linee'}].map(x => <button key={x.v} type="button" onClick={() => updateVisualSetting('texture',x.v)} className={'rounded-lg border px-2 py-2 text-xs '+(visualSettings.texture===x.v?'border-white bg-white text-slate-950':'border-white/20 bg-white/5 text-white')}>{x.n}</button>)}</div>
              <button type="button" onClick={resetVisualSettings} className="mt-3 text-xs text-cyan-100 underline">Ripristina impostazioni</button>
            </div><div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Sfondo personale</div>
              <p className="mb-3 text-xs text-cyan-100/70">Scegli lo stemma della tua squadra, un’immagine di arti marziali, un paesaggio o qualsiasi immagine che ti rappresenta.</p>
              {customWallpaper && <div className="mb-3 h-24 rounded-xl border border-white/20 bg-cover bg-center" style={{backgroundImage: 'url("' + customWallpaper + '")'}} />}
              <label className="block cursor-pointer rounded-xl border border-dashed border-cyan-200/50 bg-white/10 p-3 text-sm font-semibold">🖼️ Scegli immagine per lo sfondo<input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full text-xs" onChange={e => saveCustomWallpaper(e.target.files?.[0] || null)} /></label>
              <div className="mt-2 text-[11px] text-cyan-100/60">JPG, PNG o WebP · massimo 3 MB · salvato solo su questo dispositivo</div>
              {customWallpaper && <button type="button" onClick={clearCustomWallpaper} className="mt-2 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white">Rimuovi sfondo personale</button>}
            </div>
            <div className="text-xs text-cyan-100/70">Foto profilo e copertina vengono salvate sul tuo account e mostrate agli altri contatti.</div>
            <div><div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Scegli un avatar</div><div className="grid grid-cols-6 gap-2">{['🌊','🦊','🐺','🦁','🐉','🦅','🤖','👩‍🚀','🧑‍🚀','🧙','🦋','🐬'].map(icon => <button key={icon} type="button" onClick={() => { setMyAppearance(v => ({ ...v, avatar_kind: 'preset', avatar_preset: icon })); setAvatarFile(null); }} aria-pressed={myAppearance.avatar_kind === 'preset' && myAppearance.avatar_preset === icon} className={'grid aspect-square place-items-center rounded-xl border text-3xl ' + (myAppearance.avatar_kind === 'preset' && myAppearance.avatar_preset === icon ? 'border-cyan-300 bg-cyan-300/20' : 'border-white/15 bg-white/5')}>{icon}</button>)}</div></div>

            {avatarFile && <p className="text-xs text-cyan-100">Foto selezionata: {avatarFile.name}</p>}
            <div><div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Colore del tuo raggio</div><div className="grid grid-cols-4 gap-2">{[{id:'red',label:'Rosso',color:'#ef4444'},{id:'blue',label:'Blu',color:'#3b82f6'},{id:'green',label:'Verde',color:'#22c55e'},{id:'yellow',label:'Giallo',color:'#facc15'}].map(item => <button key={item.id} type="button" onClick={() => setMyAppearance(v => ({ ...v, beam_color: item.id }))} className={'rounded-xl border px-2 py-2 text-xs font-bold ' + (myAppearance.beam_color === item.id ? 'border-white bg-white/15' : 'border-white/15 bg-white/5')}><span className="mx-auto mb-1 block h-4 w-4 rounded-full" style={{background:item.color,boxShadow:'0 0 12px '+item.color}} />{item.label}</button>)}</div></div>
            <button type="button" disabled={appearanceBusy} onClick={saveSignalsAppearance} className="w-full rounded-xl bg-cyan-300 px-4 py-3 font-black text-[#052638] disabled:opacity-50">{appearanceBusy ? 'Salvataggio…' : 'Salva il mio aspetto'}</button>
          </div>
          </div>
        </section>
      </div>}
      {incomingCall && <div className="fixed inset-0 z-[130] grid place-items-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-incoming-call-title">
        <section className="w-full max-w-sm rounded-3xl border border-teal-200 bg-white p-6 text-center shadow-2xl">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-teal-50 text-4xl">{incomingCall.kind === 'video' ? '🎥' : '📞'}</div>
          <h2 id="signals-incoming-call-title" className="mt-4 text-xl font-black text-[#073b4c]">Chiamata in arrivo</h2>
          <p className="mt-1 text-sm text-slate-600">{incomingCall.callerName} · {incomingCall.kind === 'video' ? 'Videochiamata' : 'Chiamata audio'}</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button type="button" onClick={rejectIncomingCall} className="rounded-xl bg-red-600 px-4 py-3 font-bold text-white">Rifiuta</button>
            <button type="button" onClick={acceptIncomingCall} className="rounded-xl bg-emerald-600 px-4 py-3 font-bold text-white">Rispondi</button>
          </div>
        </section>
      </div>}
      {groupMeetingOpen && activeConversation?.conversation_type === 'group' && <SignalsGroupMeeting conversationId={activeConversation.id} title={activeConversation.group_name || 'Meeting SpaceSignals'} onClose={() => setGroupMeetingOpen(false)} />}
      {callInfo && <div className="fixed inset-0 z-[125] flex flex-col items-center justify-center bg-[#041d28] p-3 text-white" role="dialog" aria-modal="true" aria-label={callInfo.kind === 'video' ? 'Videochiamata SpaceSignals' : 'Chiamata audio SpaceSignals'}>
        <div className="mb-3 text-center">
          <div className="text-sm font-bold">{profiles.find(profile => profile.id === callInfo.peerId)?.display_name || 'Contatto RiverSpend'}</div>
          <div className="mt-1 text-xs text-teal-200">{callStatus === 'outgoing' ? 'Chiamata in uscita…' : callStatus === 'connecting' ? 'Collegamento…' : callStatus === 'connected' ? 'Connesso' : callStatus === 'reconnecting' ? 'Riconnessione…' : callStatus === 'failed' ? 'Connessione non riuscita' : 'Chiamata in corso'}</div>
        </div>
        {callInfo.kind === 'video' ? <div className="relative flex max-h-[72dvh] w-full max-w-3xl items-center justify-center overflow-hidden rounded-2xl bg-black">
          <video ref={remoteVideoRef} autoPlay playsInline className="max-h-[72dvh] w-full object-contain" />
          <video ref={localVideoRef} autoPlay muted playsInline className="absolute bottom-3 right-3 max-h-36 w-28 rounded-xl border border-white/50 bg-slate-900 object-cover shadow-xl" />
        </div> : <div className="grid h-48 w-48 place-items-center rounded-full bg-teal-900 text-7xl">🌊<audio ref={remoteAudioRef} autoPlay /> </div>}
        {callError && <p role="alert" className="mt-3 max-w-lg rounded-xl bg-red-950 px-3 py-2 text-center text-xs text-red-100">{callError}</p>}
        <div className="mt-6 flex items-center justify-center gap-3">
          <button type="button" onClick={toggleCallMicrophone} className="rounded-full bg-slate-700 px-4 py-3 text-sm font-bold">{micMuted ? '🎙️ Attiva microfono' : '🔇 Silenzia'}</button>
          {callInfo.kind === 'video' && <button type="button" onClick={toggleCallCamera} className="rounded-full bg-slate-700 px-4 py-3 text-sm font-bold">{cameraOff ? '📷 Attiva video' : '🚫 Spegni video'}</button>}
          <button type="button" onClick={() => stopActiveCall(true)} className="rounded-full bg-red-600 px-5 py-3 text-sm font-black">☎ Termina</button>
        </div>
      </div>}
      {viewStatus && <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" onClick={() => setViewStatus(null)}>
        <div className="relative flex max-h-[90dvh] w-full max-w-md flex-col items-center justify-center overflow-hidden rounded-2xl bg-slate-900 text-white" onClick={e => e.stopPropagation()}>
          <button type="button" onClick={() => setViewStatus(null)} className="absolute right-3 top-3 z-10 rounded-full bg-black/50 px-3 py-1 text-xl">×</button>
          <div className="absolute left-3 right-12 top-3 h-1 overflow-hidden rounded bg-white/30"><div className="h-full w-full bg-white" /></div>
          {viewStatus.media_type === 'image' && viewStatus.mediaUrl && <img src={viewStatus.mediaUrl} alt="Stato" className="max-h-[75dvh] w-full object-contain" />}
          {viewStatus.media_type === 'video' && viewStatus.mediaUrl && <video src={viewStatus.mediaUrl} controls autoPlay playsInline className="max-h-[75dvh] w-full" />}
          {viewStatus.caption && <p className="w-full p-4 text-center text-base">{viewStatus.caption}</p>}
          <p className="pb-3 text-xs text-white/60">{new Date(viewStatus.created_at).toLocaleString('it-IT')}</p>
        </div>
      </div>}
      {user && assistantOpen && signalsUnlocked && <div className="fixed bottom-24 left-3 right-3 z-40 flex justify-end pointer-events-none"><div className="pointer-events-auto">{assistantOpen && signalsUnlocked && <section className="flex max-h-[70dvh] w-[min(92vw,360px)] flex-col overflow-hidden rounded-2xl border border-amber-300/70 bg-white shadow-2xl">
          <header className="flex items-center justify-between gap-2 bg-[#073b4c] px-3 py-3 text-white"><div><strong className="text-sm">Nova · RiverSSAI</strong><div className="text-[10px] text-teal-100">Assistente leggero integrato in Signals</div></div><button type="button" onClick={() => setAssistantOpen(false)} aria-label="Chiudi assistente" className="text-2xl">×</button></header>
          <div className="min-h-24 flex-1 space-y-2 overflow-y-auto bg-[#f4fafa] p-3">
            {!assistantMessages.length && <p className="rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-600">Ciao! Sono Nova · RiverSSAI. Posso aiutarti a scrivere, tradurre o riassumere testi e a orientarti in Signals. Non posso amministrare RiverSpend né accedere alle tue chat private.</p>}
            {assistantMessages.map((message, index) => <div key={index} className={'max-w-[92%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-xs leading-relaxed ' + (message.role === 'user' ? 'ml-auto bg-[#087e8b] text-white' : 'bg-white text-slate-700 shadow-sm')}>{message.content}</div>)}
            {assistantBusy && <div className="text-xs text-slate-500">Nova sta preparando la risposta…</div>}
            {assistantError && <div role="alert" className="rounded-lg bg-red-50 p-2 text-xs text-red-800">{assistantError}</div>}
          </div>
          <form onSubmit={sendAssistantMessage} className="flex gap-2 border-t border-slate-200 p-2">
            <input value={assistantDraft} onChange={e => setAssistantDraft(e.target.value)} maxLength={1600} placeholder="Scrivi a Nova · RiverSSAI…" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600" />
            <button type="submit" disabled={assistantBusy || !assistantDraft.trim()} className="rounded-xl bg-[#087e8b] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Invia</button>
          </form>
          <div className="flex items-center justify-between px-3 pb-2 text-[10px] text-slate-500"><span>Versione Base · risposte AI reali se il provider è configurato</span><Link href="/river-ai" className="font-semibold text-teal-800 underline">RiverSSAI 10.0</Link></div>
        </section>}</div></div>}
      {user && riverAiPanelOpen && <div className="fixed inset-0 z-[140] grid place-items-center bg-slate-950/75 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-riverai-title">
        <section className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-cyan-200/60 bg-white text-slate-900 shadow-2xl">
          <header className="flex items-center justify-between gap-3 bg-[#073b4c] px-4 py-3 text-white">
            <div><h2 id="signals-riverai-title" className="font-black">✦ RiverAI · SpaceSignals</h2><p className="text-[11px] text-cyan-100">Suggerimenti controllati da te</p></div>
            <button type="button" onClick={() => setRiverAiPanelOpen(false)} aria-label="Chiudi RiverAI" className="text-2xl">×</button>
          </header>
          <div className="space-y-4 overflow-y-auto p-4">
            <p className="rounded-xl border border-cyan-100 bg-cyan-50 p-3 text-xs leading-relaxed text-slate-700">RiverAI può imparare quali funzioni RiverSpend usi e suggerirti scorciatoie più pertinenti. Non legge messaggi privati, contenuti delle chiamate, allegati o conversazioni ENIGMA. La personalizzazione è disattivata finché non la attivi.</p>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
              <div><div className="text-sm font-bold">Personalizzazione RiverAI</div><div className="text-xs text-slate-500">{riverAiEnabled ? 'Attiva · segnali di utilizzo consentiti' : 'Disattivata · nessun segnale registrato'}</div></div>
              <button type="button" disabled={riverAiPreferencesLoading || riverAiPreferencesSaving} onClick={() => saveRiverAiSignalsPreferences({ enabled: !riverAiEnabled })} className={'rounded-full px-4 py-2 text-xs font-extrabold disabled:opacity-40 ' + (riverAiEnabled ? 'bg-emerald-600 text-white' : 'bg-[#087e8b] text-white')}>{riverAiPreferencesSaving ? 'Salvo…' : riverAiEnabled ? 'Disattiva' : 'Attiva'}</button>
            </div>
            <div><label htmlFor="signals-riverai-mode" className="block text-xs font-bold text-slate-700">Come vuoi ricevere i suggerimenti?</label>
              <select id="signals-riverai-mode" value={riverAiMode} disabled={!riverAiEnabled || riverAiPreferencesSaving} onChange={(event) => saveRiverAiSignalsPreferences({ diversityMode: event.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm disabled:opacity-50">
                <option value="balanced">Equilibrati · interessi e novità</option><option value="explore">Esplora · funzioni nuove</option><option value="focused">Mirati · funzioni già usate</option>
              </select>
            </div>
            <div><div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Le funzioni da scoprire</div>
              <div className="space-y-2">{riverAiFeatureRecommendations.slice(0, 6).map((feature) => feature.href
                ? <Link key={feature.id} href={feature.href} onClick={() => { void trackRiverAiSignalsFeature(feature.id); setRiverAiPanelOpen(false); }} className="block rounded-xl border border-slate-200 p-3 hover:border-cyan-500 hover:bg-cyan-50"><div className="text-sm font-bold">{feature.label}</div><div className="mt-1 text-xs text-slate-500">{feature.description}</div></Link>
                : <button key={feature.id} type="button" onClick={() => openRiverAiFeature(feature.id)} className="block w-full rounded-xl border border-slate-200 p-3 text-left hover:border-cyan-500 hover:bg-cyan-50"><div className="text-sm font-bold">{feature.label}</div><div className="mt-1 text-xs text-slate-500">{feature.description}</div></button>)}</div>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">Puoi spegnere RiverAI in qualsiasi momento. La scelta vale per i servizi RiverSpend collegati; le chat private restano fuori dalla profilazione.</p>
          </div>
        </section>
      </div>}
      {groupManageOpen && signalsUnlocked && activeConversation?.conversation_type === 'group' && <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/70 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-group-manage-title">
        <section className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-teal-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-[#073b4c] px-4 py-3 text-white"><h2 id="signals-group-manage-title" className="font-bold">Gestisci {activeConversation.group_name || 'gruppo'}</h2><button type="button" onClick={() => setGroupManageOpen(false)} aria-label="Chiudi" className="text-2xl">×</button></header>
          <div className="overflow-y-auto p-4 space-y-3">
            <div className="text-xs font-semibold text-teal-800">Membri attivi: {groupManageMembers.length}</div>
            {groupManageBusy && <div className="text-sm text-slate-500">Aggiornamento…</div>}
            <input value={groupRosterSearch} onChange={e => setGroupRosterSearch(e.target.value)} placeholder="Filtra membri del gruppo…" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200">
              {groupManageMembers.filter(m => (m.display_name || '').toLowerCase().includes(groupRosterSearch.toLowerCase())).map(m => {
                const currentRole = groupManageMembers.find(x => x.user_id === user?.id)?.member_role;
                const canRemove = (currentRole === 'owner' || currentRole === 'admin') && m.member_role !== 'owner' && m.user_id !== user?.id && (currentRole === 'owner' || m.member_role === 'member');
                return <div key={m.user_id} className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2 last:border-0">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.display_name}{m.user_id === user?.id ? ' (tu)' : ''}</span><span className="text-xs text-slate-500">{m.member_role}</span>
                  {currentRole === 'owner' && m.member_role !== 'owner' && <select disabled={groupManageBusy} value={m.member_role} onChange={e => setGroupMemberRole(m,e.target.value)} className="rounded-lg border px-2 py-1 text-xs"><option value="member">Membro</option><option value="admin">Admin</option></select>}
                  {canRemove && <button type="button" disabled={groupManageBusy} onClick={() => removeGroupMember(m)} className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-700 disabled:opacity-40">Rimuovi</button>}
                </div>;
              })}
              {!groupManageMembers.length && !groupManageBusy && <div className="p-3 text-xs text-slate-500">Nessun membro disponibile.</div>}
            </div>
            {(groupManageMembers.find(m => m.user_id === user?.id)?.member_role === 'owner' || groupManageMembers.find(m => m.user_id === user?.id)?.member_role === 'admin') && <section className="space-y-2 border-t border-slate-100 pt-3">
              <h3 className="text-sm font-bold text-slate-800">Aggiungi membri</h3>
              <input value={groupMemberSearch} onChange={e => setGroupMemberSearch(e.target.value)} placeholder="Cerca persone da aggiungere…" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              <div className="text-xs text-teal-800">Selezionati: {groupSelectedIds.length}</div>
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200">
                {groupSearchResults.map(p => <label key={p.id} className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-0"><input type="checkbox" checked={groupSelectedIds.includes(p.id)} onChange={e => setGroupSelectedIds(ids => e.target.checked ? [...new Set([...ids,p.id])] : ids.filter(id => id!==p.id))} /><span className="truncate">{p.display_name || 'Membro RiverSpend'}</span></label>)}
                {!groupSearchBusy && !groupSearchResults.length && <div className="p-3 text-xs text-slate-500">Nessuna persona trovata.</div>}
              </div>
              <button type="button" disabled={groupManageBusy || !groupSelectedIds.length} onClick={addGroupMembers} className="w-full rounded-xl bg-teal-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">Aggiungi selezionati</button>
            </section>}
            {groupManageMembers.find(m => m.user_id === user?.id)?.member_role !== 'owner' && <button type="button" disabled={groupManageBusy} onClick={leaveGroup} className="w-full rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-40">Esci dal gruppo</button>}
            {groupManageMembers.find(m => m.user_id === user?.id)?.member_role === 'owner' && <p className="text-xs text-slate-500">Il proprietario deve trasferire la proprietà prima di poter uscire.</p>}
          </div>
          <footer className="flex justify-end border-t border-slate-100 p-3"><button type="button" onClick={() => setGroupManageOpen(false)} className="rounded-xl border px-3 py-2 text-sm">Chiudi</button></footer>
        </section>
      </div>}
      {groupDialogOpen && signalsUnlocked && <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/70 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-group-title">
        <section className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-teal-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-[#073b4c] px-4 py-3 text-white"><h2 id="signals-group-title" className="font-bold">Crea gruppo RiverSpace</h2><button type="button" onClick={() => setGroupDialogOpen(false)} aria-label="Chiudi" className="text-2xl">×</button></header>
          <div className="space-y-3 overflow-y-auto p-4">{groupInitialMessage && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"><strong>Pacchetto RAC pronto</strong><p className="mt-1 whitespace-pre-wrap break-words">{groupInitialMessage}</p><button type="button" onClick={() => setGroupInitialMessage('')} className="mt-2 underline">Rimuovi messaggi RAC</button></div>}
            <input value={groupNameDraft} onChange={e => setGroupNameDraft(e.target.value)} maxLength={80} placeholder="Nome gruppo (max 80 caratteri)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <input value={groupMemberSearch} onChange={e => setGroupMemberSearch(e.target.value)} placeholder="Cerca membri per nome…" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <div className="text-xs font-semibold text-teal-800">Selezionati: {groupSelectedIds.length} · totale gruppo: {groupSelectedIds.length+1}</div>
            {groupSearchBusy && <div className="text-xs text-slate-500">Ricerca…</div>}
            <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200">
              {groupSearchResults.map(p => <label key={p.id} className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-0">
                <input type="checkbox" checked={groupSelectedIds.includes(p.id)} onChange={e => setGroupSelectedIds(ids => e.target.checked ? [...new Set([...ids,p.id])] : ids.filter(id => id!==p.id))} />
                <span className="truncate">{p.display_name || 'Membro RiverSpend'}</span>
              </label>)}
              {!groupSearchBusy && !groupSearchResults.length && <div className="p-3 text-xs text-slate-500">Nessun membro trovato.</div>}
            </div>
            <p className="text-xs text-slate-500">La ricerca mostra fino a 100 risultati per volta. Puoi cambiare ricerca e mantenere le selezioni; il provisioning non impone un limite numerico artificiale ai membri.</p>
          </div>
          <footer className="flex justify-end gap-2 border-t border-slate-100 p-3"><button type="button" onClick={() => setGroupDialogOpen(false)} className="rounded-xl border px-3 py-2 text-sm">Annulla</button><button type="button" disabled={busy || !groupNameDraft.trim() || !groupSelectedIds.length} onClick={createSignalsGroup} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{busy ? 'Creazione…' : groupInitialMessage.trim() ? 'Crea gruppo e invia RAC' : 'Crea gruppo'}</button></footer>
        </section>
      </div>}
      {!SIGNALS_TEMPORARY_FREE_ACCESS && upgradeOpen && user && <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-upgrade-title">
        <section className="w-full max-w-md rounded-3xl border border-amber-300 bg-white p-6 shadow-2xl">
          <div className="text-4xl">🌊</div>
          <h2 id="signals-upgrade-title" className="mt-2 text-2xl font-black text-[#073b4c]">Scegli il tuo piano RiverSignals</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">Quattro livelli pensati per esigenze diverse. I nuovi abbonamenti sono in preparazione: prezzi, rinnovi e attivazione saranno disponibili solo dopo il collegamento del sistema di pagamento e dei relativi permessi.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {[{id:'bronze',name:'Bronzo',sub:'Essential',color:'#9b592f',features:'Chat e personalizzazione essenziale'},{id:'silver',name:'Argento',sub:'Advanced',color:'#aebbc7',features:'Temi, sfondi e più strumenti'},{id:'gold',name:'Oro',sub:'Expert',color:'#c99a32',features:'Broadcast e funzioni professionali'},{id:'diamond',name:'Diamond',sub:'Max',color:'#77d8ee',features:'Tutte le funzioni e vantaggi esclusivi'}].map(plan => <button key={plan.id} type="button" onClick={() => setSelectedSignalsPlan(plan.id)} aria-pressed={selectedSignalsPlan===plan.id} className={'rounded-2xl border p-3 text-left '+(selectedSignalsPlan===plan.id?'border-cyan-600 bg-cyan-50 ring-2 ring-cyan-200':'border-slate-200 bg-white')}><span className="mb-2 grid h-9 w-9 place-items-center rounded-xl text-sm font-black text-white shadow" style={{background:'linear-gradient(145deg,#fff,'+plan.color+',#263746)'}}>{plan.id==='diamond'?'♦':plan.name[0]}</span><span className="block font-black text-slate-900">{plan.name}</span><span className="block text-[11px] font-semibold text-slate-500">{plan.sub}</span><span className="mt-2 block text-[11px] leading-snug text-slate-600">{plan.features}</span><span className="mt-2 inline-block rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">In preparazione</span></button>)}
          </div>
          <div className="mt-3 rounded-xl border border-cyan-100 bg-cyan-50 p-3 text-xs leading-relaxed text-cyan-950">Piano selezionato: <strong>{({bronze:'River Bronze',silver:'River Silver',gold:'River Gold',diamond:'River Diamond'})[selectedSignalsPlan]}</strong>. La selezione non avvia pagamenti né modifica il tuo account.</div>
          <div className="mt-4 rounded-2xl bg-amber-50 p-4">
            <div className="text-sm font-black text-amber-950">Opzione attualmente disponibile</div>
            <div className="text-3xl font-black text-amber-950">2 € <span className="text-sm font-semibold">una volta sola · licenza a vita</span></div>
            <div className="mt-1 text-xs leading-relaxed text-amber-900">Sblocca a vita tutte le funzioni Premium: chat di gruppo e anonime, Morse, ENIGMA, Gift, invio e ricezione denaro tramite provider abilitati, River AI, giochi e nuove funzioni future. Nessun abbonamento e nessun rinnovo.</div>
          </div>
          <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
            <li>✓ Chat di gruppo e chat anonime, con controlli anti-abuso</li>
            <li>✓ Stati, messaggi vocali, documenti, sticker e posizione</li>
            <li>✓ Morse, ENIGMA, strumenti avanzati, AREA51 e River AI</li>
            <li>✓ Gift, giochi e funzioni social Premium</li>
            <li>✓ Invio e ricezione denaro tramite servizi di pagamento autorizzati</li>
          </ul>
          {upgradeMessage && <p role="status" className="mt-3 rounded-xl bg-slate-100 p-3 text-xs text-slate-700">{upgradeMessage}</p>}
          {!paymentsAvailable && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">{paymentMessage || 'Il pagamento non è ancora attivato sul conto RiverSpend.'}</p>}
          <button type="button" disabled={upgradeBusy || entitlementLoading || !paymentsAvailable} onClick={beginLifetimePurchase} className="mt-4 w-full rounded-xl bg-[#073b4c] px-4 py-3 font-black text-white disabled:opacity-50">{upgradeBusy ? 'Apro il pagamento…' : !paymentsAvailable ? 'Pagamento non ancora disponibile' : 'Acquista licenza a vita · 2 € con PayPal'}</button>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-slate-500">Licenza associata al tuo account RiverSpend, non al telefono. L’accesso Premium si attiva solo dopo la conferma del pagamento.</p>
          <button type="button" onClick={() => setUpgradeOpen(false)} className="mt-3 w-full py-2 text-sm font-semibold text-slate-500">Continua con Signals gratis</button>
        </section>
      </div>}
      <footer className="hidden shrink-0 flex-wrap items-center justify-center gap-4 py-2 text-xs text-slate-500 md:flex"><span>SpaceSignals · RiverSpend · Comunicazioni private</span><button type="button" onClick={() => window.dispatchEvent(new Event("riverspend:open-cookie-settings"))} className="underline underline-offset-2">Privacy e cookie</button><Link href="/" className="underline underline-offset-2">Torna al sito RiverSpend</Link></footer>
    </main>
  </>;
}
