// SpaceSignals production entrypoint; keep this route enabled on main.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import SignalsFieldTools from '../components/SignalsFieldTools';
import SignalsArea51 from '../components/SignalsArea51';
import { SymbolMessage, encodeSymbolText, getSymbolAlphabet, isSymbolMessage } from '../components/SignalsAlienAlphabet';
import { TranslatorMessage, encodeTranslatorMessage, isTranslatorMessage, TRANSLATOR_SYSTEMS } from '../components/RiverAlphabetTranslator';
import SignalsGroupMeeting from '../components/SignalsGroupMeeting';
import { ensureEnigmaDevice, encryptEnigmaText, decryptEnigmaText, encryptEnigmaFile, decryptEnigmaFile, isEnigmaCiphertext, isEnigmaConsentActive } from '../lib/signals-enigma';
import { isFreeSignalsMessage } from '../lib/signals-entitlements';
import { RS_LANGUAGES, RS_ACTIVE_LANGUAGES, rsT, rsInitialLanguage, rsSetLanguage } from '../lib/riverspend-i18n';
import { RiverLetterComposer, RiverLetterMessage, isRiverLetterMessage, riverLetterPlainText } from '../components/SignalsRiverLetters';
import RiverSpendStickerPicker, { RiverSpendSticker, RiverSpendEmojiPicker, RiverSpendGift, RiverSpendGiftPicker, RIVERSPEND_GIFTS } from '../components/SignalsRiverSpendStickers';


// Libreria suonerie originali SpaceSignals by RiverSpend: melodie generate
// in codice con WebAudio, nessun file esterno e nessuna copia di altri suoni.
// notes: [frequenza Hz, inizio in secondi, durata in secondi]
const SIGNALS_RINGTONES = [
  { id: 'fiume', icon: '🌊', label: 'Fiume', desc: 'Onde dolci del Fiume', wave: 'sine', notes: [[523.25,0,0.34],[659.25,0.3,0.34],[783.99,0.6,0.4],[659.25,0.95,0.5]] },
  { id: 'orbita', icon: '🛰️', label: 'Orbita', desc: 'Segnale dal satellite', wave: 'triangle', notes: [[440,0,0.3],[660,0.28,0.3],[550,0.56,0.3],[880,0.84,0.55]] },
  { id: 'stella', icon: '⭐', label: 'Stella', desc: 'Brillio luminoso', wave: 'sine', notes: [[783.99,0,0.3],[987.77,0.26,0.3],[1174.66,0.52,0.38],[987.77,0.86,0.55]] },
  { id: 'onda-marina', icon: '🐚', label: 'Onda Marina', desc: 'Risacca lenta sul mare', wave: 'sine', notes: [[392,0,0.55],[493.88,0.45,0.55],[587.33,0.9,0.6],[493.88,1.4,0.7]] },
  { id: 'alba-fiume', icon: '🌅', label: 'Alba sul Fiume', desc: 'Luce che sale piano', wave: 'triangle', notes: [[523.25,0,0.4],[587.33,0.36,0.4],[659.25,0.72,0.4],[783.99,1.08,0.65]] },
  { id: 'notte-stellata', icon: '🌌', label: 'Notte Stellata', desc: 'Carezza della notte', wave: 'sine', notes: [[659.25,0,0.5],[523.25,0.48,0.5],[587.33,0.96,0.5],[783.99,1.44,0.7]] },
  { id: 'razzo', icon: '🚀', label: 'Razzo', desc: 'Decollo verso lo spazio', wave: 'sawtooth', notes: [[329.63,0,0.22],[440,0.2,0.22],[659.25,0.4,0.24],[1046.5,0.62,0.6]] },
  { id: 'campane-porto', icon: '🔔', label: 'Campane del Porto', desc: 'Rintocchi sul porto', wave: 'sine', notes: [[659.25,0,0.7],[523.25,0.55,0.7],[659.25,1.1,0.7],[783.99,1.65,0.85]] },
  { id: 'pioggia-leggera', icon: '🌧️', label: 'Pioggia Leggera', desc: 'Gocce tranquille', wave: 'sine', notes: [[880,0,0.18],[1046.5,0.2,0.18],[880,0.4,0.18],[1174.66,0.6,0.3],[1046.5,0.92,0.4]] },
  { id: 'battito', icon: '💓', label: 'Battito', desc: 'Cuore che chiama', wave: 'sine', notes: [[261.63,0,0.28],[261.63,0.34,0.28],[392,0.78,0.34],[261.63,1.2,0.28],[261.63,1.54,0.45]] },
  { id: 'aurora', icon: '🌈', label: 'Aurora', desc: 'Luci del nord nel cielo', wave: 'triangle', notes: [[587.33,0,0.42],[739.99,0.4,0.42],[880,0.8,0.46],[739.99,1.24,0.6]] },
  { id: 'ceo', icon: '👑', label: 'CEO', desc: 'Squillo del capo RiverSpend', wave: 'triangle', notes: [[523.25,0,0.3],[523.25,0.34,0.3],[783.99,0.68,0.42],[1046.5,1.12,0.7]] }
];
const SIGNALS_VIBRATION_PATTERNS = [
  { id: 'fiume', icon: '🌊', label: 'Fiume', pattern: [450, 180, 450, 180, 700] },
  { id: 'battito', icon: '💓', label: 'Battito', pattern: [180, 120, 180, 500, 180, 120, 180] },
  { id: 'onda', icon: '🐚', label: 'Onda lunga', pattern: [900, 300, 900] },
  { id: 'razzo', icon: '🚀', label: 'Razzo', pattern: [120, 80, 200, 80, 350, 80, 600] },
  { id: 'ceo', icon: '👑', label: 'CEO', pattern: [300, 150, 300, 150, 300, 150, 800] }
];
function signalsRingtoneById(id) {
  return SIGNALS_RINGTONES.find(ringtone => ringtone.id === id) || SIGNALS_RINGTONES[2];
}
function signalsVibrationPattern(id) {
  const found = SIGNALS_VIBRATION_PATTERNS.find(item => item.id === id);
  return found ? found.pattern : SIGNALS_VIBRATION_PATTERNS[0].pattern;
}

const RIVERSPEND_OWNER_USER_ID = 'bf1147b9-41b5-4ba2-ae5a-7cbb0cad4883';
const SIGNALS_GROUP_CATEGORIES = [
  { id: 'scuola', icon: '🎓', label: 'Scuola', hint: 'Classe, compiti, avvisi e riunioni', description: 'Gruppo scuola: avvisi, compiti e organizzazione della classe.' },
  { id: 'sport', icon: '⚽', label: 'Sport', hint: 'Squadra, allenamenti e partite', description: 'Gruppo sport: allenamenti, partite e convocazioni.' },
  { id: 'lavoro', icon: '💼', label: 'Lavoro', hint: 'Team, turni e progetti', description: 'Gruppo lavoro: team, turni, progetti e aggiornamenti.' },
  { id: 'ufficio', icon: '🏢', label: 'Ufficio', hint: 'Colleghi, riunioni e documenti', description: 'Gruppo ufficio: colleghi, riunioni e documenti condivisi.' },
  { id: 'famiglia', icon: '🏠', label: 'Famiglia', hint: 'Casa, foto e organizzazione', description: 'Gruppo famiglia: foto, messaggi e organizzazione.' },
  { id: 'amici', icon: '🌊', label: 'Amici', hint: 'Chat, foto, gift e chiamate', description: 'Gruppo amici SpaceSignals.' },
  { id: 'community', icon: '🤝', label: 'Community', hint: 'Interessi e attività comuni', description: 'Community SpaceSignals: interessi e attività comuni.' },
  { id: 'altro', icon: '👥', label: 'Altro', hint: 'Gruppo personalizzato', description: '' }
];
function signalsGroupCategory(id) {
  return SIGNALS_GROUP_CATEGORIES.find(category => category.id === id) || SIGNALS_GROUP_CATEGORIES[SIGNALS_GROUP_CATEGORIES.length - 1];
}


// Traduttore simultaneo SpaceSignals: lingue ampie, rilevamento automatico,
// voce solo dove il telefono ha una voce per quella lingua (dichiarato in UI).
const SIGNALS_TRANSLATE_LANGS = [
  ['it','🇮🇹 Italiano','it-IT'],['en','🇬🇧 English','en-GB'],['es','🇪🇸 Español','es-ES'],['fr','🇫🇷 Français','fr-FR'],['de','🇩🇪 Deutsch','de-DE'],['pt','🇵🇹 Português','pt-PT'],
  ['ja','🇯🇵 日本語','ja-JP'],['ko','🇰🇷 한국어','ko-KR'],['zh','🇨🇳 中文','zh-CN'],['ar','🇸🇦 العربية','ar-SA'],['hi','🇮🇳 हिन्दी','hi-IN'],['ru','🇷🇺 Русский','ru-RU'],
  ['uk','🇺🇦 Українська','uk-UA'],['pl','🇵🇱 Polski','pl-PL'],['nl','🇳🇱 Nederlands','nl-NL'],['sv','🇸🇪 Svenska','sv-SE'],['da','🇩🇰 Dansk','da-DK'],['no','🇳🇴 Norsk','nb-NO'],
  ['fi','🇫🇮 Suomi','fi-FI'],['cs','🇨🇿 Čeština','cs-CZ'],['sk','🇸🇰 Slovenčina','sk-SK'],['hu','🇭🇺 Magyar','hu-HU'],['ro','🇷🇴 Română','ro-RO'],['bg','🇧🇬 Български','bg-BG'],
  ['el','🇬🇷 Ελληνικά','el-GR'],['tr','🇹🇷 Türkçe','tr-TR'],['he','🇮🇱 עברית','he-IL'],['fa','🇮🇷 فارسی','fa-IR'],['ur','🇵🇰 اردو','ur-PK'],['id','🇮🇩 Bahasa Indonesia','id-ID'],
  ['ms','🇲🇾 Bahasa Melayu','ms-MY'],['vi','🇻🇳 Tiếng Việt','vi-VN'],['th','🇹🇭 ไทย','th-TH'],['tl','🇵🇭 Filipino','fil-PH'],['sw','🇰🇪 Kiswahili','sw-KE'],['ca','🇪🇸 Català','ca-ES'],
  ['hr','🇭🇷 Hrvatski','hr-HR'],['sr','🇷🇸 Srpski','sr-RS'],['sl','🇸🇮 Slovenščina','sl-SI'],['lt','🇱🇹 Lietuvių','lt-LT'],['lv','🇱🇻 Latviešu','lv-LV'],['et','🇪🇪 Eesti','et-EE']
];
function signalsDetectLanguage(text) {
  const value = String(text || '');
  if (/[\u3040-\u30ff]/.test(value)) return 'ja';
  if (/[\uac00-\ud7af]/.test(value)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(value)) return 'zh';
  if (/[\u0600-\u06ff]/.test(value)) return 'ar';
  if (/[\u0900-\u097f]/.test(value)) return 'hi';
  if (/[\u0590-\u05ff]/.test(value)) return 'he';
  if (/[\u0370-\u03ff]/.test(value)) return 'el';
  if (/[\u0e00-\u0e7f]/.test(value)) return 'th';
  if (/[\u0400-\u04ff]/.test(value)) return /[іїєґ]/i.test(value) ? 'uk' : 'ru';
  const lower = ' ' + value.toLowerCase() + ' ';
  const hints = [['it',[' ciao ',' grazie ',' buongiorno ',' come stai ']],['es',[' hola ',' gracias ',' buenos ']],['fr',[' bonjour ',' merci ',' comment ']],['de',[' hallo ',' danke ',' guten ']],['pt',[' olá ',' obrigado ',' bom dia ']],['en',[' hello ',' thank you ',' good morning ']]];
  for (const [code, words] of hints) if (words.some(word => lower.includes(word))) return code;
  return 'auto';
}
function signalsVoiceFor(code) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const locale = (SIGNALS_TRANSLATE_LANGS.find(([c]) => c === code) || [])[2] || code;
  const voices = window.speechSynthesis.getVoices() || [];
  return voices.find(v => v.lang?.toLowerCase() === locale.toLowerCase()) || voices.find(v => v.lang?.toLowerCase().startsWith(code + '-')) || null;
}

// Avatar stabile: componente fuori dal render della pagina, foto con chiave
// sul percorso (mai rimontata a ogni messaggio) e fallback iniziali/preset.
const signalsAvatarUrlCache = new Map();
const SignalsStableAvatar = memo(function SignalsStableAvatar({ appearance, name = '', fallback = '👤', className = 'h-9 w-9 text-lg' }) {
  const [failedPath, setFailedPath] = useState('');
  const photo = appearance?.avatar_kind === 'photo' && appearance?.avatarUrl && failedPath !== appearance.avatar_path;
  const initials = String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return <span className={'grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-cyan-300 bg-teal-100 font-bold text-teal-900 ' + className} title={name || undefined}>
    {photo ? <img key={appearance.avatar_path} src={appearance.avatarUrl} alt={name ? 'Foto profilo di ' + name : 'Foto profilo'} className="block h-full w-full object-cover" onError={() => setFailedPath(appearance.avatar_path)} /> : <span aria-hidden="true">{appearance?.avatar_preset || initials || fallback}</span>}
  </span>;
});

export default function SpaceSignals() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [authPanelOpen, setAuthPanelOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
  const [myAppearance, setMyAppearance] = useState({ avatar_kind: 'preset', avatar_preset: '🌊', avatar_path: null, beam_color: 'cyan' });
  const [avatarFile, setAvatarFile] = useState(null);
  const [appearanceBusy, setAppearanceBusy] = useState(false);
  const [statuses, setStatuses] = useState([]);
  const [viewStatus, setViewStatus] = useState(null);
  const [statusCaption, setStatusCaption] = useState('');
  const [statusFiles, setStatusFiles] = useState([]);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusEditorOpen, setStatusEditorOpen] = useState(false);
  const [statusAudienceMode, setStatusAudienceMode] = useState('everyone');
  const [statusAudienceIds, setStatusAudienceIds] = useState([]);
  const [statusActiveIndex, setStatusActiveIndex] = useState(0);
  const [statusOverlayText, setStatusOverlayText] = useState('');
  const [statusOverlayEmoji, setStatusOverlayEmoji] = useState('');
  const [statusRotation, setStatusRotation] = useState(0);
  const [statusCropMode, setStatusCropMode] = useState('original');
  const [statusDrawStrokes, setStatusDrawStrokes] = useState([]);
  const [statusDrawActive, setStatusDrawActive] = useState(false);
  const [statusDrawColor, setStatusDrawColor] = useState('#ffdf45');
  const [conversations, setConversations] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [unreadBadgeCount, setUnreadBadgeCount] = useState(0);
  const [notificationPermission, setNotificationPermission] = useState('default');
  const [pushSubscriptionReady, setPushSubscriptionReady] = useState(false);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [myDisplayName, setMyDisplayName] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [nameBusy, setNameBusy] = useState(false);
  const [revealedMediaIds, setRevealedMediaIds] = useState([]);
  const [storageInfo, setStorageInfo] = useState('');
  const [deviceTestInfo, setDeviceTestInfo] = useState('');
  const [signalsPrefs, setSignalsPrefs] = useState({ vibration: true, sound: true, chatTheme: 'fiume-chiaro', textSize: 'normale', autoMedia: true, toneMessages: 'fiume', toneGroups: 'orbita', toneCalls: 'stella', toneVideoCalls: 'aurora', ringVolume: 80, vibrationPattern: 'fiume', downloadPhotos: true, downloadVideos: false, highContrast: false, largeText: false, reduceMotion: false, language: 'it', favorites: [], archived: [], muted: [], blocked: [], events: [] });
  const [rsLanguage, setRsLanguage] = useState('it');
  const t = (key) => rsT(rsLanguage, key);
  useEffect(() => { const initial = rsInitialLanguage(); setRsLanguage(initial); const sync = (e) => setRsLanguage(e.detail?.language || rsInitialLanguage()); window.addEventListener('riverspend:language-change', sync); return () => window.removeEventListener('riverspend:language-change', sync); }, []);
  const [eventTitle, setEventTitle] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [eventDate, setEventDate] = useState('');
  const [incomingToast, setIncomingToast] = useState('');
  const [messages, setMessages] = useState([]);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const loadingOlderMessagesRef = useRef(false);
  const scrollRestoreRef = useRef(null);
  const [beamSignal, setBeamSignal] = useState(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const typingChannelRef = useRef(null);
  const typingTimerRef = useRef(null);
  const typingSendTimerRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const [active, setActive] = useState('');
  const [draft, setDraft] = useState('');
  const [translateOpen, setTranslateOpen] = useState(false);
  const [accountBannerHidden, setAccountBannerHidden] = useState(false);
  const [chatTargetLang, setChatTargetLang] = useState('ja');
  const [translateMode, setTranslateMode] = useState('both');
  const [draftTranslation, setDraftTranslation] = useState('');
  const [translateBusy, setTranslateBusy] = useState(false);
  const [messageTranslations, setMessageTranslations] = useState({});
  const [dictating, setDictating] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [letterOpen, setLetterOpen] = useState(false);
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
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [groupMemberSearch, setGroupMemberSearch] = useState('');
  const [groupSearchResults, setGroupSearchResults] = useState([]);
  const [groupSelectedIds, setGroupSelectedIds] = useState([]);
  const [groupSearchBusy, setGroupSearchBusy] = useState(false);
  const [groupManageOpen, setGroupManageOpen] = useState(false);
  const [groupManageMembers, setGroupManageMembers] = useState([]);
  const [groupManageBusy, setGroupManageBusy] = useState(false);
  const [groupRosterSearch, setGroupRosterSearch] = useState('');
  const [groupCategory, setGroupCategory] = useState('scuola');
  const [groupDescription, setGroupDescription] = useState(SIGNALS_GROUP_CATEGORIES[0].description);
  const [groupInviteLink, setGroupInviteLink] = useState('');
  const [groupInviteQr, setGroupInviteQr] = useState('');
  const [groupInviteBusy, setGroupInviteBusy] = useState(false);
  const [groupInviteStatus, setGroupInviteStatus] = useState('');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantDraft, setAssistantDraft] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantError, setAssistantError] = useState('');
  const [fieldToolsOpen, setFieldToolsOpen] = useState(false);
  const [fieldToolsTab, setFieldToolsTab] = useState('nato');
  const [area51Open, setArea51Open] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState(null);
  const [enigmaConsents, setEnigmaConsents] = useState([]);
  const [enigmaBusy, setEnigmaBusy] = useState(false);
  const [lifetimeUnlocked, setLifetimeUnlocked] = useState(true);
  const [entitlementReady, setEntitlementReady] = useState(false);
  const [entitlementLoading, setEntitlementLoading] = useState(false);
  const [paymentsAvailable, setPaymentsAvailable] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeBusy, setUpgradeBusy] = useState(false);
  const [upgradeMessage, setUpgradeMessage] = useState('');
  // Chiusura menu/pannelli: tocco fuori, Esc e tasto indietro del telefono.
  const overlayHistoryRef = useRef(false);
  const overlayManualCloseRef = useRef(false);
  const anySignalsMenuOpen = moreMenuOpen || signalsMenuOpen || attachMenuOpen || emojiOpen || stickerOpen || giftOpen || letterOpen;
  const anySignalsPanelOpen = settingsOpen || avatarDialogOpen || groupDialogOpen || groupManageOpen || assistantOpen || area51Open || fieldToolsOpen || upgradeOpen;
  function closeSignalsMenus() {
    overlayManualCloseRef.current = true;
    setMoreMenuOpen(false); setSignalsMenuOpen(false); setAttachMenuOpen(false);
    setEmojiOpen(false); setStickerOpen(false); setGiftOpen(false); setLetterOpen(false);
  }
  function closeSignalsPanels() {
    overlayManualCloseRef.current = true;
    setSettingsOpen(false); setAvatarDialogOpen(false); setGroupDialogOpen(false);
    setGroupManageOpen(false); setAssistantOpen(false); setArea51Open(false);
    setFieldToolsOpen(false); setUpgradeOpen(false);
  }
  useEffect(() => {
    if (!anySignalsMenuOpen) return undefined;
    const onPointerDown = (event) => {
      if (!event.target?.closest?.('[data-signals-menu-root]')) closeSignalsMenus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [anySignalsMenuOpen]);
  useEffect(() => {
    if (!anySignalsMenuOpen && !anySignalsPanelOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (anySignalsMenuOpen) closeSignalsMenus(); else closeSignalsPanels();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [anySignalsMenuOpen, anySignalsPanelOpen]);
  useEffect(() => {
    const anyOpen = anySignalsMenuOpen || anySignalsPanelOpen;
    if (anyOpen && !overlayHistoryRef.current) {
      window.history.pushState({ signalsOverlay: true }, '');
      overlayHistoryRef.current = true;
    } else if (!anyOpen && overlayHistoryRef.current && overlayManualCloseRef.current) {
      overlayManualCloseRef.current = false;
      overlayHistoryRef.current = false;
      if (window.history.state?.signalsOverlay) window.history.back();
    }
  }, [anySignalsMenuOpen, anySignalsPanelOpen]);
  useEffect(() => {
    const onPopState = () => {
      if (!overlayHistoryRef.current) return;
      overlayHistoryRef.current = false;
      overlayManualCloseRef.current = false;
      setMoreMenuOpen(false); setSignalsMenuOpen(false); setAttachMenuOpen(false);
      setEmojiOpen(false); setStickerOpen(false); setGiftOpen(false);
      setSettingsOpen(false); setAvatarDialogOpen(false); setGroupDialogOpen(false);
      setGroupManageOpen(false); setAssistantOpen(false); setArea51Open(false);
      setFieldToolsOpen(false); setUpgradeOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const upgradeReturnHandledRef = useRef('');
  const recorderRef = useRef(null);
  const messagesEndRef = useRef(null);
  const draftTextareaRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const shouldStickToBottomRef = useRef(true);
  const appShellRef = useRef(null);
  useEffect(() => {
    const shell = appShellRef.current;
    if (!shell || typeof window === 'undefined') return;
    const keepAppAtVisibleTop = () => {
      // Android Chrome may pan the layout viewport upward when the keyboard opens.
      // Reset that page pan so the contact header and Signals Beam remain visible.
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
      const viewport = window.visualViewport;
      const height = viewport?.height || window.innerHeight;
      const offsetTop = viewport?.offsetTop || 0;
      shell.style.position = 'fixed';
      const nextHeight = `${Math.round(height)}px`;
      if (shell.style.height !== nextHeight) shell.style.height = nextHeight;
      const nextTop = `${Math.round(offsetTop)}px`;
      if (shell.style.top !== nextTop) shell.style.top = nextTop;
      shell.style.left = '0';
      shell.style.right = '0';
    };
    const onFieldFocus = () => {
      requestAnimationFrame(keepAppAtVisibleTop);
      setTimeout(keepAppAtVisibleTop, 80);
      setTimeout(keepAppAtVisibleTop, 220);
    };
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    keepAppAtVisibleTop();
    window.addEventListener('resize', keepAppAtVisibleTop);
    window.visualViewport?.addEventListener('resize', keepAppAtVisibleTop);
    shell.addEventListener('focusin', onFieldFocus);
    return () => {
      window.removeEventListener('resize', keepAppAtVisibleTop);
      window.visualViewport?.removeEventListener('resize', keepAppAtVisibleTop);
      shell.removeEventListener('focusin', onFieldFocus);
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, []);

  const mediaUrlsRef = useRef({});
  const realtimeReloadTimerRef = useRef(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callInfo, setCallInfo] = useState(null);
  const [callStatus, setCallStatus] = useState('');
  const [callError, setCallError] = useState('');
  const [ringAudioBlocked, setRingAudioBlocked] = useState(false);
  const [groupMeetingOpen, setGroupMeetingOpen] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [callCompact, setCallCompact] = useState(false);
  const callRef = useRef(null);
  const incomingCallRef = useRef(null);
  const callTimeoutRef = useRef(null);
  const incomingTimeoutRef = useRef(null);
  const processedCallSignalIdsRef = useRef(new Set());
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const ringAudioRef = useRef({ context: null, master: null, timer: null, mode: '' });

  const activeConversation = conversations.find(c => c.id === active);
  const otherId = activeConversation && activeConversation.conversation_type !== 'group'
    ? (activeConversation.participant_one === user?.id ? activeConversation.participant_two : activeConversation.participant_one)
    : '';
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
    const unlock = () => { unlockSignalsAudio(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); stopCallRingtone(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof Notification !== 'undefined') setNotificationPermission(Notification.permission);
    try {
      const saved = JSON.parse(window.localStorage.getItem('spacesignals-settings-v1') || '{}');
      setSignalsPrefs(current => ({ ...current, ...saved }));
    } catch {}
  }, []);

  function updateSignalsPref(key, value) {
    setSignalsPrefs(current => {
      const next = { ...current, [key]: value };
      try { window.localStorage.setItem('spacesignals-settings-v1', JSON.stringify(next)); } catch {}
      return next;
    });
  }

  const cleanName = (value) => String(value || '').trim();
  const isVerifiedOwner = Boolean(user?.email && user.id === RIVERSPEND_OWNER_USER_ID);
  const myProfileName = isVerifiedOwner ? 'Maurizio Lella' : cleanName(myDisplayName) || cleanName(user?.user_metadata?.full_name) || cleanName(user?.user_metadata?.display_name);
  const profileHandle = (myProfileName || (user?.email ? user.email.split('@')[0] : 'ospite-riverspend')).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const profileLink = typeof window !== 'undefined' ? window.location.origin + '/riverspace-signals?contatto=' + encodeURIComponent(profileHandle) : 'https://signals.riverspend.com/riverspace-signals?contatto=' + encodeURIComponent(profileHandle);
  async function shareText(title, text, url) {
    try {
      if (navigator.share) { await navigator.share({ title, text, url }); return; }
      await navigator.clipboard.writeText(url || text);
      setNotice('Link copiato: incollalo dove vuoi per invitare o farti aggiungere.');
    } catch { setNotice('Condivisione non riuscita su questo telefono: copia il link mostrato nelle impostazioni.'); }
  }
  function togglePrefList(key, value) {
    const list = Array.isArray(signalsPrefs[key]) ? signalsPrefs[key] : [];
    updateSignalsPref(key, list.includes(value) ? list.filter(item => item !== value) : [...list, value]);
  }
  async function sendEmailLogin(event) {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (!address) return;
    setAuthBusy(true); setError('');
    const { error: loginError } = await supabase.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + '/riverspace-signals?auth_return=1' }
    });
    setAuthBusy(false);
    if (loginError) { setError(loginError.code === 'email_provider_disabled' ? 'Il codice via email è disattivato su Supabase: entra con email e password qui sopra.' : 'Accesso email non riuscito: controlla che sia l’email già registrata.'); return; }
    setOtpSent(true);
    setNotice('Ti abbiamo inviato un codice/link via email. Aprilo o inserisci il codice qui: nessun nuovo account verrà creato.');
  }
  async function signInWithEmailPassword(event) {
    event.preventDefault();
    setAuthBusy(true); setError('');
    const { data, error: passwordError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: emailPassword });
    setAuthBusy(false); setEmailPassword('');
    if (passwordError) { setError('Email o password non riconosciute per questo account già registrato.'); return; }
    if (data?.user) { setUser(data.user); setAuthPanelOpen(false); setOtpSent(false); setNotice('Accesso completato. Ora SpaceSignals usa il tuo account vero.'); }
  }
  async function verifyEmailCode(event) {
    event.preventDefault();
    setAuthBusy(true); setError('');
    const { data, error: verifyError } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: emailOtp.trim(), type: 'email' });
    setAuthBusy(false);
    if (verifyError) { setError('Codice non valido o scaduto: richiedine uno nuovo.'); return; }
    if (data?.user) { setUser(data.user); setAuthPanelOpen(false); setOtpSent(false); setEmailOtp(''); setNotice('Accesso email completato. Ora SpaceSignals usa il tuo account vero.'); }
  }
  function exportActiveChat() {
    if (!activeConversation) { setNotice('Apri prima una conversazione, poi esporta la tua copia personale.'); return; }
    const lines = messages.map(m => '[' + new Date(m.created_at).toLocaleString('it-IT') + '] ' + (m.sender_id === user.id ? 'Tu' : 'Contatto') + ': ' + (m.message_type === 'gift' ? '[Regalo SpaceSignals by RiverSpend]' : (m.displayBody || m.body || ('[' + (m.message_type || 'allegato') + ']'))));
    const blob = new Blob(['SpaceSignals · esportazione personale\n' + lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = 'spacesignals-chat.txt'; a.click(); URL.revokeObjectURL(url);
    setNotice('Copia personale della chat scaricata su questo telefono.');
  }
  function addLocalEvent() {
    if (!eventTitle.trim() || !eventDate) { setNotice('Scrivi titolo e data dell’evento.'); return; }
    const events = Array.isArray(signalsPrefs.events) ? signalsPrefs.events : [];
    updateSignalsPref('events', [...events, { id: Date.now(), title: eventTitle.trim(), date: eventDate }].sort((a,b) => a.date.localeCompare(b.date)));
    setEventTitle(''); setEventDate(''); setNotice('Evento salvato su questo telefono.');
  }
  function playSignalsSound(tone) {
    try {
      const prefs = readSignalsPrefs();
      const ringtone = signalsRingtoneById(tone || prefs.toneCalls);
      const volume = Math.max(0, Math.min(100, Number(prefs.ringVolume ?? 80))) / 100;
      const context = ensureRingAudioContext();
      if (!context) { setNotice('Questo browser non consente l’anteprima sonora.'); return; }
      const startAt = context.currentTime + 0.03;
      const play = () => ringtone.notes.forEach(([frequency, offset, duration]) => {
        [['sine', frequency, 1], [ringtone.wave, frequency * 2, 0.32]].forEach(([type, freq, layer]) => {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          const start = startAt + offset;
          oscillator.type = type;
          oscillator.frequency.setValueAtTime(freq, start);
          oscillator.frequency.exponentialRampToValueAtTime(freq * 1.02, start + duration * 0.7);
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.2 * volume * layer), start + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
          oscillator.connect(gain); gain.connect(ringAudioRef.current.master || context.destination);
          oscillator.start(start); oscillator.stop(start + duration + 0.05);
        });
      });
      if (context.state === 'suspended') context.resume().then(play).catch(() => setNotice('Tocca di nuovo per ascoltare la suoneria.'));
      else play();
    } catch { setNotice('Anteprima sonora non riuscita su questo browser.'); }
  }


  // Squillo originale SpaceSignals by RiverSpend: onde del Fiume generate in
  // codice con WebAudio, nessun file esterno e nessuna copia di altri suoni.
  function readSignalsPrefs() {
    try { return { sound: true, vibration: true, toneCalls: 'stella', toneVideoCalls: 'aurora', toneMessages: 'fiume', ringVolume: 80, vibrationPattern: 'fiume', ...JSON.parse(window.localStorage.getItem('spacesignals-settings-v1') || '{}') }; }
    catch { return { sound: true, vibration: true, toneCalls: 'stella', toneVideoCalls: 'aurora', toneMessages: 'fiume', ringVolume: 80, vibrationPattern: 'fiume' }; }
  }
  function ensureRingAudioContext() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    const ring = ringAudioRef.current;
    if (!ring.context || ring.context.state === 'closed') {
      ring.context = new AudioContext();
      ring.master = ring.context.createGain();
      ring.master.gain.value = 0.9;
      ring.master.connect(ring.context.destination);
    }
    return ring.context;
  }
  async function unlockSignalsAudio() {
    try {
      const context = ensureRingAudioContext();
      if (!context) return false;
      if (context.state === 'suspended') await context.resume();
      const unlocked = context.state === 'running';
      if (unlocked) setRingAudioBlocked(false);
      return unlocked;
    } catch { return false; }
  }
  function playRingCycle(mode, kind = 'audio') {
    const prefs = readSignalsPrefs();
    const ring = ringAudioRef.current;
    if (mode === 'incoming' && prefs.vibration !== false && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(signalsVibrationPattern(prefs.vibrationPattern)); } catch {}
    }
    if (prefs.sound === false) return;
    const context = ensureRingAudioContext();
    if (!context || context.state !== 'running') { setRingAudioBlocked(true); return; }
    setRingAudioBlocked(false);
    const ringtone = signalsRingtoneById(kind === 'video' ? prefs.toneVideoCalls : prefs.toneCalls);
    const userVolume = Math.max(0, Math.min(100, Number(prefs.ringVolume ?? 80))) / 100;
    const notes = mode === 'incoming' ? ringtone.notes : ringtone.notes.slice(0, 2).map(([frequency, offset, duration]) => [frequency, offset * 1.35, duration]);
    const volume = (mode === 'incoming' ? 0.24 : 0.08) * userVolume;
    notes.forEach(([frequency, offset, duration]) => {
      const start = context.currentTime + 0.02 + offset;
      // Due oscillatori leggermente detunati: effetto onda/acqua originale.
      [['sine', frequency, 1], [ringtone.wave, frequency * 2, 0.35]].forEach(([type, freq, layer]) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(freq, start);
        oscillator.frequency.exponentialRampToValueAtTime(freq * 1.03, start + duration * 0.65);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * layer), start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscillator.connect(gain); gain.connect(ring.master);
        oscillator.start(start); oscillator.stop(start + duration + 0.05);
      });
    });
  }
  function startCallRingtone(mode, kind = 'audio') {
    stopCallRingtone(false);
    const ring = ringAudioRef.current;
    ring.mode = mode;
    ring.kind = kind;
    // Lo squillo in arrivo deve partire anche senza tocco recente: se il
    // browser blocca l'audio, vibrazione e schermata restano e mostriamo
    // il pulsante per attivare il suono con un tocco.
    const context = ensureRingAudioContext();
    if (context && context.state === 'running') playRingCycle(mode, kind);
    else {
      // Vibrazione subito, suono appena il browser sblocca l'audio.
      if (mode === 'incoming') playRingCycle(mode, kind);
      unlockSignalsAudio().then(ok => { if (ok && ringAudioRef.current.mode === mode) playRingCycle(mode, kind); });
    }
    ring.timer = window.setInterval(() => {
      if (ringAudioRef.current.mode === mode) playRingCycle(mode, kind);
    }, mode === 'incoming' ? 2600 : 3400);
  }
  function stopCallRingtone(clearBlocked = true) {
    const ring = ringAudioRef.current;
    if (ring.timer) window.clearInterval(ring.timer);
    ring.timer = null;
    ring.mode = '';
    ring.kind = '';
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') { try { navigator.vibrate(0); } catch {} }
    if (clearBlocked) setRingAudioBlocked(false);
  }

  function testSignalsVibration() {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.vibrate([180, 90, 180])) {
      setNotice('Prova vibrazione inviata a questo telefono.');
    } else setNotice('La vibrazione dal browser non è disponibile su questo telefono: controlla anche la vibrazione nelle impostazioni del dispositivo.');
  }

  async function testCallDevices(kind) {
    if (!navigator.mediaDevices?.getUserMedia) { setDeviceTestInfo('Questo browser non consente la prova di microfono e fotocamera. Apri SpaceSignals tramite HTTPS.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(kind === 'video' ? { audio: true, video: { facingMode: 'user' } } : { audio: true });
      const tracks = stream.getTracks().map(track => track.kind === 'audio' ? 'microfono' : 'fotocamera').join(' e ');
      stream.getTracks().forEach(track => track.stop());
      setDeviceTestInfo('Prova riuscita: ' + tracks + ' accessibili su questo telefono.');
    } catch {
      setDeviceTestInfo('Permesso non concesso. Tocca il lucchetto o le impostazioni del sito nel browser e consenti microfono' + (kind === 'video' ? ' e fotocamera' : '') + ', poi riprova.');
    }
  }

  async function refreshStorageInfo() {
    try {
      if (!navigator.storage?.estimate) { setStorageInfo('Questo browser non mostra lo spazio usato da SpaceSignals.'); return; }
      const estimate = await navigator.storage.estimate();
      const used = ((estimate.usage || 0) / 1048576).toFixed(1).replace('.', ',');
      const quota = estimate.quota ? ' su circa ' + Math.round(estimate.quota / 1048576) + ' MB disponibili per il sito' : '';
      setStorageInfo('SpaceSignals usa circa ' + used + ' MB su questo telefono' + quota + '.');
    } catch { setStorageInfo('Spazio usato non leggibile su questo browser.'); }
  }

  async function clearSignalsCache() {
    if (!window.confirm('Svuotare la cache di SpaceSignals su questo telefono? Messaggi e account non vengono cancellati; la pagina potrebbe ricaricarsi più lentamente la prima volta.')) return;
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(key => caches.delete(key)));
      }
      Object.values(mediaUrlsRef.current).forEach(url => { if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url); });
      mediaUrlsRef.current = {}; setMediaUrls({}); setRevealedMediaIds([]);
      setStorageInfo('Cache svuotata su questo telefono. Messaggi e account sono rimasti intatti.');
      refreshStorageInfo();
    } catch { setStorageInfo('Cache non svuotata: il browser ha rifiutato l’operazione.'); }
  }

  async function signOutSignals() {
    const guest = !user?.email || user?.is_anonymous;
    const warning = guest
      ? 'Stai usando un account ospite: uscendo potresti non riuscire più a rientrare nelle chat di questo account ospite. Vuoi uscire davvero?'
      : 'Vuoi uscire da SpaceSignals su questo telefono? Potrai rientrare con il tuo account email.';
    if (!window.confirm(warning)) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) { setNotice('Uscita non riuscita: ' + signOutError.message); return; }
    setSettingsOpen(false);
    setNotice('Sei uscito da SpaceSignals su questo telefono.');
  }

  function decodeVapidPublicKey(value) {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }

  function sameVapidApplicationKey(subscription, publicKey) {
    const currentKey = subscription?.options?.applicationServerKey;
    if (!currentKey) return false;
    const currentBytes = new Uint8Array(currentKey);
    const expectedBytes = decodeVapidPublicKey(publicKey);
    return currentBytes.length === expectedBytes.length &&
      currentBytes.every((value, index) => value === expectedBytes[index]);
  }

  async function ensureSignalsPushSubscription(registration, publicKey, token) {
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && !sameVapidApplicationKey(subscription, publicKey)) {
      const oldEndpoint = subscription.endpoint;
      await subscription.unsubscribe();
      await fetch('/api/signals/push/subscribe', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ endpoint: oldEndpoint })
      }).catch(() => null);
      subscription = null;
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidPublicKey(publicKey)
      });
    }
    const saveResponse = await fetch('/api/signals/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ subscription: subscription.toJSON() })
    });
    const saveResult = await saveResponse.json().catch(() => ({}));
    if (!saveResponse.ok) throw new Error(saveResult.error || 'Registrazione push non riuscita.');
    return subscription;
  }

  async function enableSignalsNotifications() {
    if (notificationBusy) return;
    if (typeof Notification === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setNotice('Questo browser non supporta le notifiche di SpaceSignals. Prova ad aprire signals.riverspend.com con Chrome aggiornato o installa l’app dalla sua icona.');
      return;
    }
    setNotificationBusy(true);
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission !== 'granted') {
        setNotice('Notifiche bloccate per SpaceSignals. Per sbloccarle: tocca il lucchetto o i tre puntini del browser, apri Impostazioni sito, scegli Notifiche e poi Consenti. Torna qui e tocca di nuovo Attiva avvisi.');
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
      const subscription = await ensureSignalsPushSubscription(registration, keyResult.publicKey, token);
      setPushSubscriptionReady(true);
      setNotice('Notifiche attivate su questo telefono. Ti abbiamo mandato una notifica di prova.');
      await registration.showNotification('SpaceSignals', {
        body: 'Prova riuscita: questo telefono è pronto a ricevere messaggi e chiamate SpaceSignals.',
        icon: '/icons/space-signals-official.svg?v=20261217',
        badge: '/icons/space-signals-official.svg?v=20261217',
        tag: 'signals-notifications-enabled'
      });
    } catch (error) {
      setPushSubscriptionReady(false);
      setNotice(error?.message || 'Non è stato possibile attivare le notifiche su questo telefono. Riprova tra poco.');
    } finally {
      setNotificationBusy(false);
      if (typeof Notification !== 'undefined') setNotificationPermission(Notification.permission);
    }
  }

  const notificationActionLabel = notificationBusy
    ? 'Attivazione in corso…'
    : notificationPermission === 'denied'
      ? 'Notifiche bloccate'
      : pushSubscriptionReady
        ? t('alertsOn')
        : notificationPermission === 'granted'
          ? 'Completa gli avvisi'
          : t('enableAlerts');
  const notificationStatusLabel = notificationPermission === 'denied'
    ? 'Bloccate dal browser: tocca per la guida allo sblocco'
    : pushSubscriptionReady
      ? 'Attive su questo telefono per l’account attivo'
      : notificationPermission === 'granted'
        ? 'Permesso dato, collegamento da completare su questo telefono'
        : 'Da attivare su questo telefono';
  const activeAccountLabel = myProfileName || 'Imposta il tuo nome in Impostazioni';
  function openNotificationsFromMenu() {
    setMoreMenuOpen(false); setSignalsMenuOpen(false);
    enableSignalsNotifications();
  }
  async function saveMyDisplayName() {
    const name = nameDraft.trim().replace(/\s+/g, ' ');
    if (!user || name.length < 2) { setNotice('Scrivi il tuo nome, per esempio Maurizio Lella.'); return; }
    setNameBusy(true);
    const { error: profileError } = await supabase.from('profiles').upsert({ id: user.id, display_name: name }, { onConflict: 'id' });
    if (profileError) { setNameBusy(false); setError('Nome non salvato: ' + profileError.message); return; }
    await supabase.auth.updateUser({ data: { display_name: name, full_name: name } }).catch(() => {});
    setMyDisplayName(name); setNameDraft(name); setNameBusy(false);
    setNotice('Nome profilo salvato: ora gli altri ti vedono come ' + name + '.');
    loadPeople(user.id).catch(() => {});
  }
  function openSignalsSettings() {
    setMoreMenuOpen(false); setSignalsMenuOpen(false); setSettingsOpen(true);
    refreshStorageInfo();
    if (typeof Notification !== 'undefined') setNotificationPermission(Notification.permission);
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
        await ensureSignalsPushSubscription(registration, keyResult.publicKey, token);
        if (alive) setPushSubscriptionReady(true);
      } catch (error) {
        if (alive) setPushSubscriptionReady(false);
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
      const response = await fetch('/api/signals/push/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ kind, id })
      });
      const result = await response.json().catch(() => ({}));
      // Push is best-effort: a failed or undelivered notification must never
      // surface as an error in chat; the sent message stays a success.
      if (!response.ok) {
        console.warn('Signals push dispatch unavailable:', result.error || response.status);
      } else if (Number(result.sent || 0) === 0) {
        console.warn('Signals push dispatch: no notification delivered for', kind);
      }
    } catch (error) {
      console.warn('Signals push dispatch unavailable:', error?.message || error);
    }
  }

  function openLifetimeUpgrade(feature) {
    setUpgradeMessage(feature
      ? feature + ' è una funzione Signals Premium. Con 2 € una sola volta sblocchi tutto per sempre.'
      : 'Sblocca per sempre tutte le funzioni avanzate di SpaceSignals con un unico pagamento di 2 €.');
    setUpgradeOpen(true);
  }

  function requireLifetimeUnlock(_feature) {
    return true;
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
    stopCallRingtone();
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

  async function sendCallSignal(call, eventType, payload) {
    if (!call?.conversationId || !call?.peerId || !call?.callId) throw new Error('Sessione chiamata non valida.');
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
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const token = sessionData?.session?.access_token;
      if (!token) {
        console.warn('Signals TURN credentials unavailable: no active session; using STUN.');
      } else {
        const response = await fetch('/api/signals/ice', {
          method: 'GET',
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store'
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error('TURN endpoint HTTP ' + response.status + ': ' + (result?.error || 'risposta non valida'));
        }
        if (!Array.isArray(result.iceServers) || !result.iceServers.length) {
          throw new Error('TURN endpoint: elenco ICE assente o non valido.');
        }
        iceServers = result.iceServers;
        if (result.turnAvailable !== true) {
          console.warn('Signals TURN non disponibile: la chiamata userà solo STUN.');
        } else {
          console.info('Signals TURN disponibile: server relay ricevuti.');
        }
      }
    } catch (turnError) {
      console.warn('Signals TURN credentials unavailable; using STUN:', turnError?.message || turnError);
    }
    const pc = new RTCPeerConnection({ iceServers });
    call.pc = pc;
    call.localStream.getTracks().forEach(track => {
      const sender = pc.addTrack(track, call.localStream);
      if (track.kind === 'video') {
        try { track.contentHint = 'motion'; } catch {}
        // Linea lenta: tetto bitrate/framerate, WebRTC adatta sotto il tetto.
        try {
          const params = sender.getParameters();
          params.encodings = [{ ...(params.encodings?.[0] || {}), maxBitrate: 600000, maxFramerate: 24 }];
          params.degradationPreference = 'maintain-framerate';
          sender.setParameters(params).catch(() => {});
        } catch {}
      }
    });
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
        stopCallRingtone();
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
    unlockSignalsAudio();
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
        video: kind === 'video' ? { facingMode: 'user', width: { ideal: 640, max: 854 }, height: { ideal: 360, max: 480 }, frameRate: { ideal: 24, max: 30 } } : false
      });
      if (callRef.current !== call) { call.localStream.getTracks().forEach(track => track.stop()); return; }
      setLocalStream(call.localStream);
      await createCallPeerConnection(call);
      await sendCallSignal(call, 'invite', { kind });
      startCallRingtone('outgoing', kind);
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
    stopCallRingtone();
    unlockSignalsAudio();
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
        video: call.kind === 'video' ? { facingMode: 'user', width: { ideal: 640, max: 854 }, height: { ideal: 360, max: 480 }, frameRate: { ideal: 24, max: 30 } } : false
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
    stopCallRingtone();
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
        startCallRingtone('incoming', kind);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          navigator.serviceWorker?.ready.then(registration => registration.showNotification(
            incoming.kind === 'video' ? 'Videochiamata SpaceSignals' : 'Chiamata SpaceSignals',
            {
              body: incoming.callerName + ' ti sta chiamando',
              icon: '/icons/space-signals-official.svg?v=20261217',
              badge: '/icons/space-signals-official.svg?v=20261217',
              tag: 'signals-call-' + incoming.callId,
              renotify: true,
              requireInteraction: true,
              vibrate: signalsVibrationPattern(readSignalsPrefs().vibrationPattern),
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
        stopCallRingtone();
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
        const { error: deleteError } = await supabase.from('rs_chat_call_signals').delete().eq('id', signal.id);
        if (deleteError) console.warn('Signals call signal cleanup:', deleteError.message);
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
    // Opportunistically prune expired envelopes belonging to this account.
    supabase.from('rs_chat_call_signals').delete()
      .or('sender_id.eq.' + user.id + ',recipient_id.eq.' + user.id)
      .lt('expires_at', new Date().toISOString())
      .then(({ error: pruneError }) => { if (pruneError) console.warn('Signals expired call cleanup:', pruneError.message); });
    const channel = supabase.channel('signals-call-signals-' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rs_chat_call_signals', filter: 'recipient_id=eq.' + user.id }, payload => {
        processCallSignal(payload.new).catch(e => setCallError(e?.message || 'Errore segnalazione chiamata.'));
      }).subscribe(status => {
        if (status !== 'SUBSCRIBED') return;
        // Rehydrate short-lived signaling events after a temporary offline period.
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
  }, [user]);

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
    const { data, error: e } = await supabase.from('rs_chat_statuses')
      .select('id,user_id,caption,media_path,media_type,created_at,expires_at,audience_mode,audience_user_ids')
      .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false });
    if (e) throw e;
    const rows = data || [];
    const media = await Promise.all(rows.map(async row => {
      if (!row.media_path) return { ...row, mediaUrl: '' };
      const { data: signed } = await supabase.storage.from('signals-status-media').createSignedUrl(row.media_path, 3600);
      return { ...row, mediaUrl: signed?.signedUrl || '' };
    }));
    setStatuses(media);
  }, []);

  async function prepareStatusImage(file) {
    if (!file.type.startsWith('image/') || (!statusOverlayText.trim() && !statusOverlayEmoji && !statusDrawStrokes.length && statusRotation===0 && statusCropMode==='original')) return file;
    if (typeof createImageBitmap !== 'function') return file;
    const bitmap = await createImageBitmap(file);
    let sx=0, sy=0, sw=bitmap.width, sh=bitmap.height;
    const targetRatio = statusCropMode==='square' ? 1 : statusCropMode==='portrait' ? 9/16 : bitmap.width/bitmap.height;
    if (sw/sh > targetRatio) { const nw=sh*targetRatio; sx=(sw-nw)/2; sw=nw; }
    else { const nh=sw/targetRatio; sy=(sh-nh)/2; sh=nh; }
    const rotated = statusRotation % 180 !== 0;
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(rotated?sh:sw); canvas.height=Math.round(rotated?sw:sh);
    const ctx=canvas.getContext('2d');
    ctx.translate(canvas.width/2,canvas.height/2); ctx.rotate(statusRotation*Math.PI/180);
    ctx.drawImage(bitmap,sx,sy,sw,sh,-sw/2,-sh/2,sw,sh); bitmap.close?.();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.lineCap='round'; ctx.lineJoin='round';
    statusDrawStrokes.forEach(stroke=>{
      if(!stroke.points?.length)return;
      ctx.strokeStyle=stroke.color||'#ffdf45'; ctx.lineWidth=Math.max(3,canvas.width*0.008);
      ctx.beginPath(); stroke.points.forEach((point,index)=>{const x=point.x*canvas.width,y=point.y*canvas.height;if(index===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();
    });
    if(statusOverlayText.trim()||statusOverlayEmoji){
      const label=[statusOverlayEmoji,statusOverlayText.trim()].filter(Boolean).join(' ');
      const fontSize=Math.max(24,Math.round(canvas.width*0.07));
      ctx.font='bold '+fontSize+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      const maxWidth=canvas.width*0.88;let shown=label;
      while(ctx.measureText(shown).width>maxWidth&&shown.length>4)shown=shown.slice(0,-2)+'…';
      const x=canvas.width/2,y=canvas.height/2;
      ctx.lineWidth=Math.max(4,fontSize*0.16);ctx.strokeStyle='rgba(0,0,0,.8)';ctx.strokeText(shown,x,y,maxWidth);
      ctx.fillStyle='#fff';ctx.fillText(shown,x,y,maxWidth);
    }
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,file.type==='image/png'?'image/png':'image/jpeg',0.92));
    if(!blob)throw new Error('Non è stato possibile elaborare la foto.');
    const extension=file.type==='image/png'?'png':'jpg';
    return new File([blob],file.name.replace(/\.[^.]+$/,'')+'-edited.'+extension,{type:blob.type,lastModified:Date.now()});
  }

  async function publishStatus() {
    if (!user || (!statusCaption.trim() && !statusFiles.length) || statusBusy) return;
    setStatusBusy(true); setError('');
    const uploadedPaths = [];
    try {
      const rows = [];
      for (let index = 0; index < statusFiles.length; index += 1) {
        const originalFile = statusFiles[index];
        if (!originalFile.type.startsWith('image/') && !originalFile.type.startsWith('video/')) throw new Error('Formato non supportato: ' + originalFile.name);
        const file = await prepareStatusImage(originalFile);
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-90);
        const path = user.id + '/' + Date.now() + '-' + index + '-' + safeName;
        const { error: uploadError } = await supabase.storage.from('signals-status-media').upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) throw new Error('Caricamento di ' + file.name + ' non riuscito: ' + uploadError.message);
        uploadedPaths.push(path);
        rows.push({ user_id: user.id, caption: [statusCaption.trim(), statusOverlayText.trim(), statusOverlayEmoji].filter(Boolean).join(' '), media_path: path, media_type: file.type.startsWith('video/') ? 'video' : 'image', audience_mode: statusAudienceMode, audience_user_ids: statusAudienceIds });
      }
      if (!rows.length) rows.push({ user_id: user.id, caption: [statusCaption.trim(), statusOverlayText.trim(), statusOverlayEmoji].filter(Boolean).join(' '), media_path: null, media_type: 'text', audience_mode: statusAudienceMode, audience_user_ids: statusAudienceIds });
      const { error: insertError } = await supabase.from('rs_chat_statuses').insert(rows);
      if (insertError) throw new Error('Pubblicazione degli stati non riuscita: ' + insertError.message);
      setStatusCaption(''); setStatusFiles([]); setStatusEditorOpen(false); setStatusAudienceIds([]); setStatusOverlayText(''); setStatusOverlayEmoji(''); setStatusRotation(0); setStatusCropMode('original'); setStatusDrawStrokes([]); setStatusDrawActive(false);
      await loadStatuses();
    } catch (statusError) {
      if (uploadedPaths.length) await supabase.storage.from('signals-status-media').remove(uploadedPaths);
      setError(statusError?.message || 'Pubblicazione degli stati non riuscita.');
    } finally { setStatusBusy(false); }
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
    const { data: scrollProfiles } = await supabase.from('rs_scrollchat_profiles').select('user_id,handle,display_name').in('user_id', ids);
    const scrollByUser = Object.fromEntries((scrollProfiles || []).map(item => [item.user_id, item]));
    const { data: ownProfile } = await supabase.from('profiles').select('id,display_name').eq('id', uid).maybeSingle();
    const ownName = String(ownProfile?.display_name || '').trim() || String(scrollByUser[uid]?.display_name || '').trim() || String(scrollByUser[uid]?.handle || '').trim();
    const resolvedOwnName = uid === RIVERSPEND_OWNER_USER_ID ? 'Maurizio Lella' : ownName;
    if (resolvedOwnName) { setMyDisplayName(resolvedOwnName); setNameDraft(resolvedOwnName); }
    const { data: appearanceRows, error: appearanceError } = await supabase.from('rs_signals_profile_appearance').select('user_id,avatar_kind,avatar_preset,avatar_path,beam_color').in('user_id', ids);
    if (appearanceError) throw appearanceError;
    const appearances = await Promise.all((appearanceRows || []).map(async item => {
      let avatarUrl = '';
      if (item.avatar_kind === 'photo' && item.avatar_path) {
        const cached = signalsAvatarUrlCache.get(item.avatar_path);
        if (cached && cached.expiresAt > Date.now()) avatarUrl = cached.url;
        else {
          const { data: signed } = await supabase.storage.from('signals-avatars').createSignedUrl(item.avatar_path, 3600);
          avatarUrl = signed?.signedUrl || '';
          if (avatarUrl) signalsAvatarUrlCache.set(item.avatar_path, { url: avatarUrl, expiresAt: Date.now() + 50 * 60 * 1000 });
        }
      }
      return [item.user_id, { ...item, avatarUrl }];
    }));
    const byUser = Object.fromEntries(appearances);
    setProfiles(rows.map(row => ({ ...row, display_name: String(row.display_name || '').trim() || String(scrollByUser[row.id]?.display_name || '').trim() || String(scrollByUser[row.id]?.handle || '').trim(), appearance: byUser[row.id] || null })).filter(row => row.display_name));
    const nextAppearance = byUser[uid] || { avatar_kind: 'preset', avatar_preset: '🌊', avatar_path: null, beam_color: 'cyan' };
    setMyAppearance(prev => JSON.stringify(prev) === JSON.stringify(nextAppearance) ? prev : nextAppearance);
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
        .select('id,participant_one,participant_two,conversation_type,group_name,group_category,group_description,created_at,last_message_at')
        .in('id', batch)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (e) throw e;
      rows.push(...(data || []));
    }
    const withMessages = new Set();
    for (let i = 0; i < ids.length; i += 500) {
      const { data: messageRows } = await supabase.from('rs_chat_messages').select('conversation_id').in('conversation_id', ids.slice(i, i + 500)).limit(1000);
      (messageRows || []).forEach(row => withMessages.add(row.conversation_id));
    }
    rows.forEach(row => { row.has_messages = withMessages.has(row.id); });
    rows.sort((a, b) => {
      const messageTime = row => row.last_message_at ? Date.parse(row.last_message_at) : -1;
      const byMessage = messageTime(b) - messageTime(a);
      return byMessage || Date.parse(b.created_at) - Date.parse(a.created_at);
    });
    setConversations(rows);
  }, []);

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
    const { data, error: e } = await supabase.from('rs_chat_messages')
      .select('id,conversation_id').neq('sender_id', uid).is('read_at', null);
    if (e) { console.warn('Unread count refresh:', e.message); return; }
    const groupIds = new Set(conversations.filter(c => c.conversation_type === 'group').map(c => c.id));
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
  }, [conversations]);

  const loadMessages = useCallback(async (conversationId, options = {}) => {
    if (!conversationId) { setMessages([]); setHasOlderMessages(false); return; }
    const before = options.before || null;
    let query = supabase.from('rs_chat_messages')
      .select('id,conversation_id,sender_id,body,created_at,read_at,message_type,attachment_path,attachment_name,attachment_mime,attachment_size,metadata')
      .eq('conversation_id', conversationId);
    if (before) query = query.lt('created_at', before);
    const { data, error: e } = await query.order('created_at', { ascending: false }).limit(100);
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
    if (before && (!data || data.length === 0)) { setHasOlderMessages(false); return; }
    const media = {};
    const decoded = await Promise.all((data || []).map(async message => {
      const row = { ...message, displayBody: message.body };
      if (isEnigmaCiphertext(message.body)) {
        if (conversations.find(c => c.id === conversationId)?.conversation_type === 'group') {
          row.displayBody = '🔒 Messaggio cifrato di gruppo non supportato da questa versione: contenuto non decifrato.';
        } else {
          try {
            const peerId = message.sender_id === user?.id ? otherId : message.sender_id;
            const peerDeviceId = message.sender_id === user?.id ? message.metadata?.enigma_recipient_device_id : message.metadata?.enigma_sender_device_id;
            row.displayBody = await decryptEnigmaText(supabase, user.id, conversationId, peerId, peerDeviceId, message.body);
          } catch { row.displayBody = '🔒 Messaggio ENIGMA: impossibile decifrare su questo dispositivo.'; }
        }
      }
      if (message.attachment_path && mediaUrlsRef.current[message.id]) {
        media[message.id] = mediaUrlsRef.current[message.id];
      } else if (message.attachment_path) {
        const { data: signed, error: signedError } = await supabase.storage.from('signals-private-media').createSignedUrl(message.attachment_path, 3600);
        if (!signedError && signed?.signedUrl) {
          if (message.metadata?.enigma && message.metadata?.enigma_file && conversations.find(c => c.id === conversationId)?.conversation_type !== 'group') {
            try {
              const response = await fetch(signed.signedUrl);
              if (!response.ok) throw new Error('Download cifrato non riuscito');
              const encryptedBlob = await response.blob();
              const peerId = message.sender_id === user?.id ? otherId : message.sender_id;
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
    if (!before) {
      const nextMediaValues = Object.values(media);
      Object.values(mediaUrlsRef.current).forEach(url => {
        if (typeof url === 'string' && url.startsWith('blob:') && !nextMediaValues.includes(url)) URL.revokeObjectURL(url);
      });
    }
    mediaUrlsRef.current = { ...mediaUrlsRef.current, ...media };
    const chronological = decoded.reverse();
    if (before) {
      setMessages(current => {
        const existing = new Set(current.map(item => item.id));
        return [...chronological.filter(item => !existing.has(item.id)), ...current];
      });
      setMediaUrls(current => ({ ...current, ...media }));
      if ((data || []).length < 100) setHasOlderMessages(false);
    } else if (options.preserveExisting) {
      setMessages(current => {
        const merged = new Map(current.map(item => [item.id, item]));
        let changed = false;
        chronological.forEach(item => {
          const prev = merged.get(item.id);
          if (!prev || prev.displayBody !== item.displayBody || prev.read_at !== item.read_at) { merged.set(item.id, item); changed = true; }
        });
        if (!changed && merged.size === current.length) return current;
        return [...merged.values()].sort((left, right) => new Date(left.created_at).getTime() - new Date(right.created_at).getTime());
      });
      setMediaUrls(current => ({ ...current, ...media }));
      // A realtime refresh must not reset whether older history is available.
    } else {
      setMessages(chronological);
      setMediaUrls(media);
      setHasOlderMessages((data || []).length === 100);
    }
  }, [user, otherId, refreshUnreadCounts]);

  const loadOlderMessages = useCallback(async () => {
    if (!active || loadingOlderMessagesRef.current || !hasOlderMessages || !messages.length) return;
    const container = messagesContainerRef.current;
    if (!container) return;
    loadingOlderMessagesRef.current = true;
    setLoadingOlderMessages(true);
    scrollRestoreRef.current = { height: container.scrollHeight, top: container.scrollTop };
    const oldest = messages[0]?.created_at;
    try {
      await loadMessages(active, { before: oldest });
    } catch (e) {
      setError(e.message || 'Impossibile caricare i messaggi precedenti.');
    } finally {
      loadingOlderMessagesRef.current = false;
      setLoadingOlderMessages(false);
    }
  }, [active, hasOlderMessages, messages, loadMessages]);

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
      setInstallMessage('L’installazione diretta non è disponibile in questo browser o dispositivo. Puoi comunque usare Signals qui; su un browser compatibile apparirà automaticamente il pulsante di installazione.');
      return;
    }
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallMessage(choice?.outcome === 'accepted' ? 'Installazione avviata.' : 'Installazione non completata. Puoi riprovare.');
    setInstallPrompt(null);
    if (choice?.outcome === 'accepted') setInstallPanelOpen(false);
  }

  async function shareSignalsApp() {
    const url = typeof window !== 'undefined' ? window.location.origin + '/riverspace-signals' : '';
    const shareData = { title: 'SpaceSignals by RiverSpend', text: 'Scarica e usa SpaceSignals: chat e comunicazioni RiverSpend.', url };
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share(shareData);
        setNotice('Condivisione SpaceSignals completata.');
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setNotice('Link SpaceSignals copiato. Ora puoi inviarlo ai tuoi contatti.');
      } else {
        setNotice('Per condividere SpaceSignals, copia questo indirizzo: ' + url);
      }
    } catch (error) {
      if (error?.name !== 'AbortError') setNotice('Condivisione non riuscita. Puoi copiare il link: ' + url);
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
    let authEventReceived = false;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      // Supabase emits INITIAL_SESSION with a null session before the
      // anonymous sign-in attempt completes. Do not let that initial event
      // suppress signInAnonymously() below.
      if (event === 'INITIAL_SESSION' && !session?.user) { setUser(null); setAuthReady(true); return; }
      authEventReceived = true;
      setUser(session?.user || null);
      setAuthReady(true);
    });
    (async () => {
      try {
        const { data: current, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!alive || authEventReceived) return;
        if (current?.session?.user) {
          setUser(current.session.user);
          setAuthReady(true);
          return;
        }
        // Accesso di collaudo senza email, password o OTP.
        // Supabase crea una sessione anonima persistente sul dispositivo;
        // i dati e le conversazioni esistenti non vengono cancellati.
        const { data: guest, error: guestError } = await supabase.auth.signInAnonymously();
        if (guestError) throw guestError;
        if (!alive) return;
        setUser(guest?.user || guest?.session?.user || null);
        setAuthReady(true);
      } catch (guestError) {
        if (!alive || authEventReceived) return;
        setError('Accesso non disponibile in questo momento. Riprova tra poco.');
        setAuthReady(true);
      }
    })();
    return () => { alive = false; listener?.subscription?.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!user) {
      stopActiveCall(false);
      incomingCallRef.current = null;
      if (incomingTimeoutRef.current) clearTimeout(incomingTimeoutRef.current);
      incomingTimeoutRef.current = null;
      setIncomingCall(null);
      setProfiles([]); setConversations([]); setMessages([]); setActive('');
      setDeviceInfo(null); setUnreadCounts({}); setStatuses([]);
      setLifetimeUnlocked(true); setEntitlementReady(false); setEntitlementLoading(false);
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
        const response = await fetch('/api/signals/access', {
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
    if (!user || !lifetimeUnlocked) {
      setDeviceInfo(null);
      setStatuses([]);
      return;
    }
    let alive = true;
    ensureEnigmaDevice(supabase, user.id)
      .then(device => { if (alive) setDeviceInfo(device); })
      .catch(e => { if (alive) { setDeviceInfo(null); console.warn('ENIGMA non disponibile su questo database; chat e chiamate restano utilizzabili:', e?.message || e); } });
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
    if (!active) { setMessages([]); setEnigmaConsents([]); return; }
    supabase.from('rs_chat_enigma_consents').select('conversation_id,user_id,accepted_at,revoked_at').eq('conversation_id', active)
      .then(({ data, error: consentError }) => { if (consentError) setError(consentError.message); else setEnigmaConsents(data || []); });
    const typingChannel = supabase.channel('signals-typing-' + active, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (!payload || payload.userId === user?.id) return;
        setPeerTyping(Boolean(payload.typing));
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        if (payload.typing) typingTimerRef.current = setTimeout(() => setPeerTyping(false), 2200);
      })
      .subscribe();
    typingChannelRef.current = typingChannel;
    const consentChannel = supabase.channel('signals-enigma-consent-' + active)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_chat_enigma_consents', filter: 'conversation_id=eq.' + active }, () => {
        supabase.from('rs_chat_enigma_consents').select('conversation_id,user_id,accepted_at,revoked_at').eq('conversation_id', active)
          .then(({ data, error: consentError }) => { if (consentError) setError(consentError.message); else setEnigmaConsents(data || []); });
      }).subscribe();
    shouldStickToBottomRef.current = true;
    scrollRestoreRef.current = null;
    loadMessages(active).catch(e => setError(e.message || 'Non riesco a caricare i messaggi.'));
    const channel = supabase.channel('signals-messages-' + active)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_chat_messages', filter: 'conversation_id=eq.' + active }, payload => {
        if (payload.eventType === 'INSERT' && payload.new?.id) setBeamSignal({ id: payload.new.id, senderId: payload.new.sender_id });
        if (payload.eventType === 'DELETE' && payload.old?.id) {
          setMessages(current => current.filter(message => message.id !== payload.old.id));
          return;
        }
        if (payload.eventType === 'UPDATE') {
          // Apply a read receipt only when its value actually changed.
          // Returning the existing array prevents needless chat-wide rerenders
          // when Realtime repeats an UPDATE for an already-read message.
          const nextReadAt = payload.new?.read_at || null;
          setMessages(current => {
            const index = current.findIndex(message => message.id === payload.new?.id);
            if (index < 0 || (current[index].read_at || null) === nextReadAt) return current;
            const next = current.slice();
            next[index] = { ...current[index], read_at: nextReadAt };
            return next;
          });
          return;
        }
        if (realtimeReloadTimerRef.current) clearTimeout(realtimeReloadTimerRef.current);
        realtimeReloadTimerRef.current = setTimeout(() => {
          loadMessages(active, { preserveExisting: true }).catch(e => setError(e.message));
        }, 600);
      }).subscribe();
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (typingSendTimerRef.current) clearTimeout(typingSendTimerRef.current);
      typingChannelRef.current = null;
      setPeerTyping(false);
      supabase.removeChannel(typingChannel);
      supabase.removeChannel(channel);
      supabase.removeChannel(consentChannel);
    };
  }, [active, loadMessages, user?.id]);

  useEffect(() => {
    const restore = scrollRestoreRef.current;
    const container = messagesContainerRef.current;
    if (restore && container) {
      container.scrollTop = restore.top + (container.scrollHeight - restore.height);
      scrollRestoreRef.current = null;
      return;
    }
    if (!container || !shouldStickToBottomRef.current) return;
    // Follow new messages only while the reader is already at the bottom.
    // Scrolling up to read history must never be interrupted by a refresh.
    const frame = requestAnimationFrame(() => {
      if (shouldStickToBottomRef.current) container.scrollTop = container.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [messages, active]);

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
        // The conversation-scoped channel handles active-chat inserts and edits.
        // Avoid a second concurrent refresh that could overwrite the visible history.
        if (msg.conversation_id === active) return;
        refreshUnreadCounts(user.id);
        setIncomingToast('Nuovo messaggio ricevuto');
        try { const prefs = readSignalsPrefs(); if (prefs.vibration !== false && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate([160, 80, 160]); if (prefs.sound !== false) playSignalsSound(prefs.toneMessages); } catch {}
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          navigator.serviceWorker?.ready.then(registration => registration.showNotification('SpaceSignals', {
            body: 'Hai ricevuto un nuovo messaggio',
            icon: '/icons/space-signals-official.svg?v=20261217',
            badge: '/icons/space-signals-official.svg?v=20261217',
            tag: 'signals-message-' + msg.id,
            data: { url: '/riverspace-signals' }
          })).catch(() => {});
        }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, active, loadMessages, refreshUnreadCounts]);

  useEffect(() => { if (!incomingToast) return; const id = setTimeout(() => setIncomingToast(''), 5000); return () => clearTimeout(id); }, [incomingToast]);


  async function startChat(person) {
    if (!user || !person?.id || person.id === user.id || busy) return;
    setBusy(true); setError(''); setNotice('');
    let conversationId = null;
    try {
      const { data, error: createError } = await supabase.rpc('signals_create_direct', { p_peer_id: person.id });
      if (createError) throw createError;
      conversationId = data;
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
    setGroupMemberSearch(''); setGroupSelectedIds([]); setGroupRosterSearch(''); setGroupInviteLink(''); setGroupInviteQr(''); setGroupInviteStatus('');
    setGroupManageBusy(true); setGroupManageOpen(true); setError('');
    try { await loadGroupMembers(activeConversation.id); }
    catch (e) { setError('Caricamento membri gruppo non riuscito: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function addGroupMembers() {
    if (!active || !groupSelectedIds.length || groupManageBusy) return;
    setGroupManageBusy(true); setError('');
    try {
      const { error: rpcError } = await supabase.rpc('signals_group_add_members', { p_conversation_id: active, p_member_ids: groupSelectedIds });
      if (rpcError) throw rpcError;
      setNotice('Membri aggiunti al gruppo.'); setGroupSelectedIds([]); setGroupMemberSearch('');
      await Promise.all([loadGroupMembers(active),loadConversations(user.id)]);
    } catch (e) { setError('Aggiunta membri non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function removeGroupMember(member) {
    if (!active || !member?.user_id || member.member_role === 'owner' || !window.confirm('Rimuovere ' + member.display_name + ' dal gruppo?')) return;
    setGroupManageBusy(true); setError('');
    try {
      const { error: rpcError } = await supabase.rpc('signals_group_remove_member', { p_conversation_id: active, p_member_id: member.user_id });
      if (rpcError) throw rpcError;
      await Promise.all([loadGroupMembers(active),loadConversations(user.id)]);
      setNotice('Membro rimosso dal gruppo.');
    } catch (e) { setError('Rimozione membro non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function setGroupMemberRole(member, role) {
    if (!active || !member?.user_id || !['admin','member'].includes(role) || !window.confirm('Modificare il ruolo di ' + member.display_name + '?')) return;
    setGroupManageBusy(true); setError('');
    try {
      const { error: rpcError } = await supabase.rpc('signals_group_set_role', { p_conversation_id: active, p_member_id: member.user_id, p_role: role });
      if (rpcError) throw rpcError;
      await loadGroupMembers(active); setNotice('Ruolo aggiornato.');
    } catch (e) { setError('Modifica ruolo non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function leaveGroup() {
    if (!active || !window.confirm('Vuoi uscire da questo gruppo?')) return;
    setGroupManageBusy(true); setError('');
    try {
      const { error: rpcError } = await supabase.rpc('signals_group_leave', { p_conversation_id: active });
      if (rpcError) throw rpcError;
      await loadConversations(user.id); setActive(''); setGroupManageOpen(false); setNotice('Hai lasciato il gruppo.');
    } catch (e) { setError('Uscita dal gruppo non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupManageBusy(false); }
  }

  async function createSignalsGroup() {
    if (!user?.email || user?.is_anonymous) {
      setGroupDialogOpen(false); setAuthPanelOpen(true);
      setNotice('Per creare gruppi serve il tuo account vero RiverSpend: entra con email, poi riprova. Niente nuovi ospiti anonimi nei gruppi.');
      return;
    }
    if (!groupNameDraft.trim() || !groupSelectedIds.length || busy) return;
    setBusy(true); setError('');
    try {
      const { data, error: groupError } = await supabase.rpc('signals_create_group', {
        p_name: groupNameDraft.trim(),
        p_member_ids: groupSelectedIds,
        p_category: groupCategory,
        p_description: groupDescription.trim()
      });
      if (groupError) throw groupError;
      await loadConversations(user.id);
      setActive(data);
      setNotice(signalsGroupCategory(groupCategory).icon + ' Gruppo ' + signalsGroupCategory(groupCategory).label + ' creato con ' + (groupSelectedIds.length + 1) + ' membri veri. Apri Gestisci gruppo per invito link/QR e ruoli admin.');
      setGroupDialogOpen(false); setGroupNameDraft(''); setGroupMemberSearch(''); setGroupSelectedIds([]);
    } catch (e) { setError('Creazione gruppo non riuscita: ' + (e.message || 'errore')); }
    finally { setBusy(false); }
  }

  async function createGroupInvite() {
    if (!active || groupInviteBusy) return;
    setGroupInviteBusy(true); setGroupInviteStatus(''); setError('');
    try {
      const { data: token, error: inviteError } = await supabase.rpc('signals_group_create_invite', {
        p_conversation_id: active,
        p_max_uses: 20,
        p_valid_days: 7
      });
      if (inviteError) throw inviteError;
      const link = window.location.origin + '/riverspace-signals?gruppo=' + encodeURIComponent(token);
      setGroupInviteLink(link);
      setGroupInviteQr('');
      try {
        const qrModule = await import('qrcode-generator');
        const makeQr = qrModule.default || qrModule;
        const qr = makeQr(0, 'M');
        qr.addData(link);
        qr.make();
        const count = qr.getModuleCount();
        const cell = 6;
        const margin = 24;
        const size = count * cell + margin * 2;
        let rects = '';
        for (let row = 0; row < count; row += 1) {
          for (let col = 0; col < count; col += 1) {
            if (qr.isDark(row, col)) rects += '<rect x="' + (margin + col * cell) + '" y="' + (margin + row * cell) + '" width="' + cell + '" height="' + cell + '"/>';
          }
        }
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '"><rect width="100%" height="100%" fill="#fff"/><g fill="#073b4c">' + rects + '</g></svg>';
        setGroupInviteQr('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      } catch {
        setGroupInviteStatus('Link invito pronto. QR locale non generato su questo browser: condividi il link.');
      }
      if (!groupInviteStatus) setGroupInviteStatus('Invito pronto: valido 7 giorni, massimo 20 ingressi, solo account veri. Puoi revocarlo quando vuoi.');
    } catch (e) { setError('Invito gruppo non creato: ' + (e.message || 'errore')); }
    finally { setGroupInviteBusy(false); }
  }

  async function revokeGroupInvites() {
    if (!active || groupInviteBusy || !window.confirm('Revocare tutti gli inviti attivi di questo gruppo? I link e QR già condivisi smetteranno di funzionare.')) return;
    setGroupInviteBusy(true); setError('');
    try {
      const { error: revokeError } = await supabase.rpc('signals_group_revoke_invites', { p_conversation_id: active });
      if (revokeError) throw revokeError;
      setGroupInviteLink(''); setGroupInviteQr('');
      setGroupInviteStatus('Inviti revocati: vecchi link e QR non fanno più entrare nessuno.');
    } catch (e) { setError('Revoca inviti non riuscita: ' + (e.message || 'errore')); }
    finally { setGroupInviteBusy(false); }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('gruppo') || window.sessionStorage.getItem('spacesignals-group-invite') || '';
    if (!token) return;
    window.sessionStorage.setItem('spacesignals-group-invite', token);
    if (!user) return;
    if (!user.email || user.is_anonymous) {
      setAuthPanelOpen(true);
      setNotice('Hai un invito gruppo SpaceSignals: entra con il tuo account vero RiverSpend per unirti. Gli ospiti anonimi non entrano nei gruppi.');
      return;
    }
    const joinKey = 'spacesignals-group-joined-' + token.slice(0, 16);
    if (window.sessionStorage.getItem(joinKey)) return;
    window.sessionStorage.setItem(joinKey, '1');
    (async () => {
      try {
        const { data: conversationId, error: joinError } = await supabase.rpc('signals_group_join_invite', { p_token: token });
        if (joinError) throw joinError;
        window.sessionStorage.removeItem('spacesignals-group-invite');
        params.delete('gruppo');
        window.history.replaceState({}, '', window.location.pathname + (params.toString() ? '?' + params.toString() : ''));
        await loadConversations(user.id);
        setActive(conversationId);
        setNotice('Sei entrato nel gruppo SpaceSignals con il tuo account vero.');
      } catch (e) {
        window.sessionStorage.removeItem(joinKey);
        setError('Invito gruppo non valido, scaduto, revocato o esaurito. Chiedi un nuovo link/QR a un admin.');
      }
    })();
  }, [user, loadConversations]);
  async function enableEnigma() {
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
      const payload = { user_id: user.id, avatar_kind: avatarKind, avatar_preset: myAppearance.avatar_preset || '🌊', avatar_path: avatarKind === 'photo' ? avatarPath : null, beam_color: myAppearance.beam_color || 'cyan', updated_at: new Date().toISOString() };
      const { error: saveError } = await supabase.from('rs_signals_profile_appearance').upsert(payload, { onConflict: 'user_id' });
      if (saveError) throw saveError;
      setAvatarFile(null);
      await loadPeople(user.id);
      setNotice('Aspetto Signals salvato.');
      setAvatarDialogOpen(false);
    } catch (e) { setError('Salvataggio avatar non riuscito: ' + (e?.message || 'errore')); }
    finally { setAppearanceBusy(false); }
  }

  function resizeDraftTextarea() {
    const el = draftTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 144) + 'px';
  }
  useEffect(() => { resizeDraftTextarea(); }, [draft]);

  function handleDraftChange(value) {
    setDraft(value);
    const channel = typingChannelRef.current;
    if (!channel || !user || !active) return;
    if (typingSendTimerRef.current) clearTimeout(typingSendTimerRef.current);
    const now = Date.now();
    if (now - lastTypingSentRef.current > 900) {
      lastTypingSentRef.current = now;
      channel.send({ type: 'broadcast', event: 'typing', payload: { userId: user.id, typing: true } }).catch(() => {});
    }
    typingSendTimerRef.current = setTimeout(() => {
      channel.send({ type: 'broadcast', event: 'typing', payload: { userId: user.id, typing: false } }).catch(() => {});
      lastTypingSentRef.current = 0;
    }, 1700);
  }

  function handleChatMediaSelected(event) {
    const file = event.target.files?.[0] || null;
    // Reset the picker so choosing the same photo/video again still fires change.
    event.target.value = '';
    if (!file) return;
    setAttachment(file);
    setAttachMenuOpen(false);
    const isChatMedia = file.type.startsWith('image/') || file.type.startsWith('video/');
    if (isChatMedia) {
      // WhatsApp-style: selecting a photo/video in the open chat starts sending immediately.
      void sendMessage(null, file);
    }
  }

  async function uploadSignalsLargeFile(file, objectPath, onProgress) {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) throw new Error('Sessione scaduta: rientra in SpaceSignals e riprova.');
    const origin = new URL(supabase.supabaseUrl);
    if (origin.hostname.endsWith('.supabase.co')) origin.hostname = origin.hostname.replace(/\.supabase\.co$/, '.storage.supabase.co');
    const endpoint = origin.origin + '/storage/v1/upload/resumable';
    const headers = { apikey: supabase.supabaseKey, Authorization: 'Bearer ' + token, 'Tus-Resumable': '1.0.0' };
    const fingerprint = 'signals-tus:' + objectPath + ':' + file.size + ':' + file.lastModified;
    const encodeMeta = value => btoa(unescape(encodeURIComponent(String(value))));
    let uploadUrl = window.localStorage.getItem(fingerprint) || '';
    if (uploadUrl && !uploadUrl.startsWith(endpoint)) { window.localStorage.removeItem(fingerprint); uploadUrl = ''; }
    async function createSession() {
      const metadata = ['bucketName ' + encodeMeta('signals-private-media'), 'objectName ' + encodeMeta(objectPath), 'contentType ' + encodeMeta(file.type || 'application/octet-stream'), 'cacheControl ' + encodeMeta('3600')].join(',');
      const created = await fetch(endpoint, { method: 'POST', headers: { ...headers, 'Upload-Length': String(file.size), 'Upload-Metadata': metadata, 'x-upsert': 'false' } });
      if (!created.ok) throw new Error('Avvio caricamento grande non riuscito (' + created.status + '). Il piano gratuito può limitare i file grandi: riprova in Wi-Fi o con un file più piccolo.');
      const location = created.headers.get('Location');
      if (!location) throw new Error('Storage non ha restituito la sessione di caricamento.');
      const url = new URL(location, endpoint).toString();
      window.localStorage.setItem(fingerprint, url);
      return url;
    }
    if (!uploadUrl) uploadUrl = await createSession();
    let retries = 0;
    while (true) {
      const head = await fetch(uploadUrl, { method: 'HEAD', headers });
      if (!head.ok) {
        if ((head.status === 404 || head.status === 410) && retries < 1) { window.localStorage.removeItem(fingerprint); uploadUrl = await createSession(); retries += 1; continue; }
        throw new Error('Ripresa caricamento non riuscita (' + head.status + '). Seleziona di nuovo lo stesso file per riprendere.');
      }
      const offset = Number(head.headers.get('Upload-Offset') || 0);
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > file.size) throw new Error('Sessione di caricamento non valida: seleziona di nuovo il file.');
      onProgress(Math.round((offset / file.size) * 100));
      if (offset >= file.size) break;
      const chunk = file.slice(offset, Math.min(offset + 6 * 1024 * 1024, file.size));
      try {
        await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('PATCH', uploadUrl);
          Object.entries({ ...headers, 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' }).forEach(([k, v]) => xhr.setRequestHeader(k, v));
          xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress(Math.min(99, Math.round(((offset + event.loaded) / file.size) * 100))); };
          xhr.onload = () => xhr.status === 204 ? resolve() : reject(new Error('Blocco file rifiutato (' + xhr.status + ').'));
          xhr.onerror = () => reject(new Error('Connessione interrotta: riseleziona lo stesso file per riprendere da dove eri.'));
          xhr.send(chunk);
        });
        retries = 0;
      } catch (error) {
        retries += 1;
        if (retries > 5) throw error;
        await new Promise(resolve => setTimeout(resolve, Math.min(1000 * (2 ** retries), 15000)));
      }
    }
    window.localStorage.removeItem(fingerprint);
    onProgress(100);
  }

  function translateConsent() {
    try {
      if (window.localStorage.getItem('signals-translate-consent-v1') === 'yes') return true;
      const ok = window.confirm('Traduttore SpaceSignals: solo il testo che scegli tu (questo messaggio o la bozza) viene inviato al traduttore River per tradurlo. Non viene letta tutta la chat. Con ENIGMA la traduzione avviene sul tuo telefono prima della cifratura, o dopo la decifratura quando ricevi. Vuoi continuare?');
      if (ok) window.localStorage.setItem('signals-translate-consent-v1', 'yes');
      return ok;
    } catch { return false; }
  }
  async function translateText(text, target) {
    const payload = JSON.stringify({ text: String(text).slice(0, 2000), source: signalsDetectLanguage(text), target });
    const endpoints = ['/api/translate'];
    // Su signals/scrollchat la chiave Groq puo' mancare: ripiega sul dominio
    // principale RiverSpend, dove il traduttore River e' configurato.
    if (typeof window !== 'undefined' && window.location.hostname !== 'www.riverspend.com') endpoints.push('https://www.riverspend.com/api/translate');
    let lastError = 'Traduzione non riuscita, riprova';
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload });
        const data = await response.json().catch(() => ({}));
        if (response.ok && data.translation) return data.translation;
        if (data.error && !/non configurato/i.test(data.error)) lastError = data.error;
      } catch { /* prova il prossimo endpoint */ }
    }
    throw new Error(lastError);
  }
  function speakTranslated(text, code) {
    const voice = signalsVoiceFor(code);
    if (!voice) { setNotice('Voce non disponibile su questo telefono per questa lingua: puoi leggere la traduzione scritta.'); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice; utterance.lang = voice.lang; utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }
  async function translateMessage(message) {
    const rawText = String(message.displayBody || message.body || '');
    const text = (riverLetterPlainText(rawText) || rawText).trim();
    if (!text || !translateConsent()) return;
    const target = SIGNALS_TRANSLATE_LANGS.some(([c]) => c === rsLanguage) ? rsLanguage : 'it';
    setMessageTranslations(prev => ({ ...prev, [message.id]: { busy: true } }));
    try {
      const translation = await translateText(text, target);
      setMessageTranslations(prev => ({ ...prev, [message.id]: { text: translation, target, source: signalsDetectLanguage(text) } }));
    } catch (e) { setMessageTranslations(prev => ({ ...prev, [message.id]: { error: e.message } })); }
  }
  async function previewDraftTranslation() {
    if (!draft.trim() || !translateConsent()) return;
    setTranslateBusy(true);
    try { setDraftTranslation(await translateText(draft.trim(), chatTargetLang)); }
    catch (e) { setError(e.message); }
    finally { setTranslateBusy(false); }
  }
  function dictateItalian() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { setNotice('Dettatura vocale non supportata da questo browser: scrivi il testo e tocca Traduci anteprima.'); return; }
    const recognition = new Recognition();
    recognition.lang = 'it-IT'; recognition.interimResults = false;
    recognition.onresult = event => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      if (spoken) { setDraft(prev => (prev ? prev + ' ' : '') + spoken); setDraftTranslation(''); }
    };
    recognition.onend = () => setDictating(false);
    recognition.onerror = () => { setDictating(false); setNotice('Dettatura non riuscita: controlla permesso microfono.'); };
    setDictating(true); recognition.start();
  }
  function chooseChatTargetLang(code) {
    setChatTargetLang(code); setDraftTranslation('');
    try { const saved = JSON.parse(window.localStorage.getItem('signals-chat-lang-v1') || '{}'); saved[active] = code; window.localStorage.setItem('signals-chat-lang-v1', JSON.stringify(saved)); } catch {}
  }
  useEffect(() => {
    if (!active) return;
    try { const saved = JSON.parse(window.localStorage.getItem('signals-chat-lang-v1') || '{}'); if (saved[active]) setChatTargetLang(saved[active]); } catch {}
    setDraftTranslation('');
  }, [active]);

  async function sendMessage(e, selectedFile = null) {
    e?.preventDefault();
    const body = draft.trim(), file = selectedFile || attachment, conversationId = active, conversation = activeConversation;
    if ((!body && !file) || !conversationId || !user || busy) return;
    const messageType = !file ? 'text' : file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'audio' : 'file';
    if (file && messageType === 'image' && file.size > 10 * 1024 * 1024) { setError('Foto troppo grande: limite Signals 10 MB per immagine.'); return; }
    if (file && file.size > 2 * 1024 * 1024 * 1024) { setError('File troppo grande: limite SpaceSignals 2 GB per video e file in chat privata.'); return; }
    if (file && enigmaActive && file.size > 50 * 1024 * 1024) { setError('Con ENIGMA attivo il limite resta 50 MB per proteggere la cifratura sul telefono. Per file grandi disattiva ENIGMA.'); return; }
    if (file && !['image','video'].includes(messageType) && !lifetimeUnlocked) { setError('Nel piano gratuito sono consentite solo foto e video.'); openLifetimeUpgrade('Allegati avanzati'); return; }
    if (!lifetimeUnlocked && !isFreeSignalsMessage({ conversationType: conversation?.conversation_type || 'direct', messageType, metadata: { enigma: enigmaActive } })) { setError('Questa funzione è riservata a Signals Premium.'); openLifetimeUpgrade('Questo tipo di messaggio'); return; }
    setBusy(true); setUploading(Boolean(file)); setError('');
    let storedBody = body || (messageType === 'image' ? 'Immagine' : 'Video messaggio'), uploadFile = file;
    // Traduzione sul dispositivo del mittente, PRIMA di eventuale cifratura ENIGMA.
    if (translateOpen && body && !file) {
      if (!translateConsent()) return;
      try {
        const translated = draftTranslation || await translateText(body, chatTargetLang);
        const langLabel = (SIGNALS_TRANSLATE_LANGS.find(([c]) => c === chatTargetLang) || [])[1] || chatTargetLang;
        storedBody = translateMode === 'only' ? translated : body + '\n\n🌍 ' + langLabel + ': ' + translated;
      } catch (e) { setError('Traduzione non riuscita, messaggio non inviato: ' + e.message); return; }
    }
    let messageMetadata = file ? { upload_status: 'uploading' } : {};
    let storedName = file?.name || null, storedMime = file?.type || null, storedSize = file?.size || null;
    let uploadedPath = null;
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
        if (uploadFile.size > 50 * 1024 * 1024) {
          setUploadProgress(0);
          await uploadSignalsLargeFile(uploadFile, attachmentPath, setUploadProgress);
        } else {
          const { error: uploadError } = await supabase.storage.from('signals-private-media').upload(attachmentPath, uploadFile, { contentType: uploadFile.type || 'application/octet-stream', upsert: false });
          if (uploadError) throw uploadError;
        }
        uploadedPath = attachmentPath;
      }
      const messageId = createCallId();
      const { error: insertError } = await supabase.from('rs_chat_messages').insert({
        id: messageId,
        conversation_id: conversationId, sender_id: user.id, body: storedBody,
        message_type: messageType, attachment_path: uploadedPath,
        attachment_name: storedName, attachment_mime: storedMime,
        attachment_size: storedSize, metadata: file ? { ...messageMetadata, upload_status: 'sent' } : messageMetadata
      });
      if (insertError) throw insertError;
      shouldStickToBottomRef.current = true;
      void dispatchSignalsPush('message', messageId);
      setBeamSignal({ id: messageId, senderId: user.id });
      setDraft(''); setDraftTranslation(''); setAttachment(null);
      await Promise.all([loadMessages(conversationId), loadConversations(user.id)]);
    } catch (sendError) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from('signals-private-media').remove([uploadedPath]);
        if (cleanupError) console.warn('Signals orphan media cleanup:', cleanupError.message);
      }
      setError('Invio non riuscito. Testo e allegato restano nel composer: ' + (sendError?.message || 'errore'));
    } finally { setBusy(false); setUploading(false); setUploadProgress(0); }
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
      else { shouldStickToBottomRef.current = true; void dispatchSignalsPush('message', messageId); await loadMessages(active); }
    }, err => { setBusy(false); setError(err.message || 'Posizione non disponibile.'); }, { enableHighAccuracy: true, timeout: 12000 });
  }

  async function sendSticker(sticker) {
    if (!active || !user || busy) return;
    setBusy(true); setError('');
    let body = 'rs-sticker:' + sticker;
    let metadata = { sticker_id: sticker };
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, sticker);
        metadata = { enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId, sticker_id: sticker };
      } catch (e) { setBusy(false); setStickerOpen(false); setError('Sticker non inviato: ' + e.message); return; }
    }
    const messageId = createCallId();
    const { error: e } = await supabase.from('rs_chat_messages').insert({ id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'sticker', metadata });
    setBusy(false); setStickerOpen(false);
    if (e) setError(e.message); else { shouldStickToBottomRef.current = true; void dispatchSignalsPush('message', messageId); await Promise.all([loadMessages(active), loadConversations(user.id)]); }
  }

  async function sendGift(giftId) {
    if (!active || !user || busy) return;
    const gift = RIVERSPEND_GIFTS.find(item => item.id === giftId);
    if (!gift) return;
    setBusy(true); setError('');
    // Regali del Fiume: gratis per tutti, esclusivi SpaceSignals by RiverSpend.
    let body = 'rs-gift:' + giftId;
    let metadata = { kind: 'river_gift', gift_id: giftId, collection: 'Regali del Fiume', brand: 'SpaceSignals by RiverSpend' };
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        // Con ENIGMA il gift viaggia cifrato: nei metadati resta solo il tipo, non quale regalo.
        body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, body);
        metadata = { kind: 'river_gift', enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
      } catch (e) { setBusy(false); setGiftOpen(false); setError('Regalo non inviato: ' + e.message); return; }
    }
    const messageId = createCallId();
    const { error: e } = await supabase.from('rs_chat_messages').insert({ id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'gift', metadata });
    setBusy(false); setGiftOpen(false);
    if (e) setError(e.message); else { shouldStickToBottomRef.current = true; void dispatchSignalsPush('message', messageId); await Promise.all([loadMessages(active), loadConversations(user.id)]); }
  }


  async function sendRiverLetter(body) {
    if (!active || !user || busy || !body) return;
    setBusy(true); setError('');
    const isGame = String(body).startsWith('rs-heartgame:');
    let storedBody = body;
    let metadata = { kind: isGame ? 'river_heart_game' : 'river_letter', collection: 'Lettere del Fiume', brand: 'SpaceSignals by RiverSpend' };
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        // Con ENIGMA lettera e giochi viaggiano cifrati: nei metadati resta solo il tipo.
        storedBody = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, body);
        metadata = { kind: isGame ? 'river_heart_game' : 'river_letter', enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
      } catch (e) { setBusy(false); setLetterOpen(false); setError('Lettera non inviata: ' + e.message); return; }
    }
    const messageId = createCallId();
    const { error: e } = await supabase.from('rs_chat_messages').insert({ id: messageId, conversation_id: active, sender_id: user.id, body: storedBody, message_type: 'text', metadata });
    setBusy(false); setLetterOpen(false);
    if (e) setError(e.message); else { shouldStickToBottomRef.current = true; setNotice(isGame ? '🎲 Gioco inviato.' : '💌 Lettera inviata.'); void dispatchSignalsPush('message', messageId); await Promise.all([loadMessages(active), loadConversations(user.id)]); }
  }

  async function sendMorseMessage(plainText) {
    if (!active || !user || busy || !plainText) return;
    setBusy(true); setError('');
    let body = plainText;
    let metadata = { kind: 'area51_morse', brand: 'SpaceSignals by RiverSpend' };
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, body);
        metadata = { kind: 'area51_morse', enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
      } catch (e) { setBusy(false); setError('Morse non inviato: ' + e.message); return; }
    }
    const messageId = createCallId();
    const { error: e } = await supabase.from('rs_chat_messages').insert({ id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'text', metadata });
    setBusy(false);
    if (e) setError(e.message); else { shouldStickToBottomRef.current = true; setNotice('〰️ Messaggio Morse inviato.'); void dispatchSignalsPush('message', messageId); await Promise.all([loadMessages(active), loadConversations(user.id)]); }
  }

  async function sendAlienMessage(plainText, alphabet = 'alien') {
    if (!active || !user || busy || !plainText) return;
    setBusy(true); setError('');
    // Alfabeti originali SpaceSignals by RiverSpend: Alieno, Egiziano, Maya, Aramaico, Primitivo.
    const cfg = getSymbolAlphabet(alphabet);
    let body = encodeSymbolText(plainText, cfg.id);
    let metadata = { kind: 'symbol_alphabet', alphabet: cfg.id, collection: cfg.title, brand: 'SpaceSignals by RiverSpend' };
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        // Con ENIGMA Cristorfer il messaggio alieno viaggia cifrato: nessun testo in chiaro nei metadati.
        body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, body);
        metadata = { kind: 'symbol_alphabet', enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
      } catch (e) { setBusy(false); setError('Messaggio in simboli non inviato: ' + e.message); return; }
    }
    const messageId = createCallId();
    const { error: e } = await supabase.from('rs_chat_messages').insert({ id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'text', metadata });
    setBusy(false);
    if (e) setError(e.message); else { shouldStickToBottomRef.current = true; setNotice(cfg.icon + ' Messaggio ' + cfg.label + ' inviato.'); void dispatchSignalsPush('message', messageId); await Promise.all([loadMessages(active), loadConversations(user.id)]); }
  }

  async function sendTranslatorMessage(plainText, systemId = 'egyptian') {
    if (!active || !user || busy || !plainText) return;
    setBusy(true); setError('');
    const system = TRANSLATOR_SYSTEMS[systemId] || TRANSLATOR_SYSTEMS.egyptian;
    let body = encodeTranslatorMessage(plainText, system.id);
    let metadata = { kind: 'alphabet_translator', system: system.id, brand: 'SpaceSignals by RiverSpend' };
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, body);
        metadata = { kind: 'alphabet_translator', enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
      } catch (e) { setBusy(false); setError('Traduzione non inviata: ' + e.message); return; }
    }
    const messageId = createCallId();
    const { error: e } = await supabase.from('rs_chat_messages').insert({ id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'text', metadata });
    setBusy(false);
    if (e) setError(e.message); else { shouldStickToBottomRef.current = true; setNotice(system.icon + ' Traduzione ' + system.label + ' inviata.'); void dispatchSignalsPush('message', messageId); await Promise.all([loadMessages(active), loadConversations(user.id)]); }
  }

  async function sendCoordinatesMessage(plainText) {
    if (!active || !user || busy || !plainText) return;
    setBusy(true); setError('');
    // Coordinate AREA51: inviate solo al tocco esplicito dell'utente nella chat aperta.
    let body = plainText;
    let metadata = { kind: 'area51_coordinates', brand: 'SpaceSignals by RiverSpend' };
    if (enigmaActive) {
      try {
        const { data: peerKeys, error: keyError } = await supabase.from('rs_chat_device_keys').select('device_id').eq('user_id', otherId).order('updated_at', { ascending: false });
        if (keyError) throw keyError;
        const peerDeviceId = peerKeys?.[0]?.device_id;
        if (!peerDeviceId) throw new Error('Chiave ENIGMA del destinatario non disponibile.');
        // Con ENIGMA Cristorfer le coordinate viaggiano cifrate, nessun dato in chiaro nei metadati.
        body = await encryptEnigmaText(supabase, user.id, active, otherId, peerDeviceId, body);
        metadata = { kind: 'area51_coordinates', enigma: true, enigma_sender_device_id: deviceInfo?.deviceId, enigma_recipient_device_id: peerDeviceId };
      } catch (e) { setBusy(false); setError('Coordinate non inviate: ' + e.message); return; }
    }
    const messageId = createCallId();
    const { error: e } = await supabase.from('rs_chat_messages').insert({ id: messageId, conversation_id: active, sender_id: user.id, body, message_type: 'text', metadata });
    setBusy(false);
    if (e) setError(e.message); else { shouldStickToBottomRef.current = true; setNotice('📍 Coordinate AREA51 inviate in chat.'); void dispatchSignalsPush('message', messageId); await Promise.all([loadMessages(active), loadConversations(user.id)]); }
  }

  function addEmoji(emoji) { setDraft(v => v + emoji); setEmojiOpen(false); }

  async function sendMoneyIntent(e) {
    e.preventDefault();
    const amount = Number(String(moneyAmount).replace(',', '.'));
    if (!active || !user || busy || !Number.isFinite(amount) || amount <= 0 || amount > 10000) return;
    const labels = { send: '💸 Proposta di invio denaro', request: '💰 Richiesta di denaro', donate: '🎁 Proposta di donazione', receive_donation: '🙏 Richiesta di donazione' };
    let body = labels[moneyAction] + '\\nImporto: € ' + amount.toFixed(2) + (moneyReason.trim() ? '\\nCausale: ' + moneyReason.trim() : '') + '\\n\\nStato: da concordare. Nessun pagamento è stato eseguito.';
    let metadata = { kind: 'money_intent', action: moneyAction, amount, currency: 'EUR', reason: moneyReason.trim(), status: 'awaiting_provider' };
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
    shouldStickToBottomRef.current = true;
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

  const filteredPeople = useMemo(() => {
    const existingContacts = new Set(conversations.filter(c => c.conversation_type !== 'group').map(c => c.participant_one === user?.id ? c.participant_two : c.participant_one));
    return profiles.filter(p => !existingContacts.has(p.id) &&
      (p.display_name || 'Membro RiverSpend').toLowerCase().includes(search.toLowerCase())
    );
  }, [profiles, search, conversations, user]);

  const visibleConversations = useMemo(() => {
    const seenPeers = new Set();
    return conversations.filter(c => {
      if (!lifetimeUnlocked && c.conversation_type === 'group') return false;
      if (c.conversation_type === 'group') return true;
      const peerId = c.participant_one === user?.id ? c.participant_two : c.participant_one;
      if (seenPeers.has(peerId)) return false;
      seenPeers.add(peerId);
      const named = profiles.some(p => p.id === peerId && p.display_name);
      return named || c.has_messages || (unreadCounts[c.id] || 0) > 0 || c.id === active;
    });
  }, [conversations, profiles, unreadCounts, lifetimeUnlocked, user, active]);

  const emailLoginForm = (
    <form onSubmit={otpSent ? verifyEmailCode : signInWithEmailPassword} className="mx-auto mt-4 max-w-sm space-y-3 text-left">
      <label className="block text-sm font-bold text-slate-700">Email già registrata
        <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="La tua email RiverSpend" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal outline-none focus:border-teal-500" />
      </label>
      {!otpSent && <label className="block text-sm font-bold text-slate-700">Password del tuo account
        <input type="password" required autoComplete="current-password" value={emailPassword} onChange={e => setEmailPassword(e.target.value)} placeholder="Scrivi la password solo qui" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal outline-none focus:border-teal-500" />
      </label>}
      {otpSent && <label className="block text-sm font-bold text-slate-700">Codice ricevuto via email
        <input inputMode="numeric" autoComplete="one-time-code" value={emailOtp} onChange={e => setEmailOtp(e.target.value)} placeholder="Codice" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal outline-none focus:border-teal-500" />
      </label>}
      <button disabled={authBusy} className="w-full rounded-xl bg-teal-600 px-4 py-3 font-bold text-white disabled:opacity-50">{authBusy ? 'Attendi…' : otpSent ? 'Entra con il codice' : 'Entra con email e password'}</button>
      {!otpSent && <button type="button" disabled={authBusy} onClick={sendEmailLogin} className="w-full rounded-xl border border-teal-700 px-4 py-3 font-bold text-teal-800 disabled:opacity-50">Prova codice via email</button>}
      <p className="text-xs leading-relaxed text-slate-500">Solo account già registrati: non viene creato nessun nuovo account. Scrivi la password solo in questa pagina, mai in chat.</p>
    </form>
  );

  return <>
    <Head>
      <title>SpaceSignals</title>
      <meta name="description" content="Messaggi privati SpaceSignals" />
      <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
      <meta name="theme-color" content="#0b141a" />
      <link rel="icon" href="/icons/space-signals-official.svg?v=20261217" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/icons/space-signals-official.svg?v=20261217" />
    </Head>
    {installPanelOpen && !isInstalled && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-install-title">
      <section className="w-full max-w-sm rounded-3xl border border-amber-300/70 bg-white p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-teal-50"><img src="/icons/space-signals-official.svg?v=20261217" alt="SpaceSignals" className="h-full w-full object-contain" /></div>
        <h2 id="signals-install-title" className="text-2xl font-black text-[#073b4c]">Installa SpaceSignals</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">Aggiungi Signals al telefono e aprilo dalla sua icona, come una normale app.</p>
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-left">
          <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900"><span aria-hidden="true">🛡️</span> Installazione dal sito ufficiale RiverSpend</div>
          <p className="mt-1 text-xs leading-relaxed text-emerald-900">SpaceSignals si installa direttamente tramite le funzioni del telefono: non devi scaricare APK o programmi da siti sconosciuti. Il dispositivo applica i propri controlli di sicurezza. Come per qualsiasi app o servizio online, non è corretto promettere rischio virus pari a zero.</p>
        </div>
        <button type="button" onClick={installApp} className="mt-5 w-full rounded-xl bg-[#087e8b] px-4 py-3 font-extrabold text-white shadow-lg">'SCARICA L’APP DIRETTAMENTE DA QUESTO SITO'</button>
        {installMessage && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">{installMessage}</p>}
        {!installPrompt && <p className="mt-3 text-xs text-slate-500">Se il dispositivo non offre l’installazione automatica, potrai continuare a usare Signals dal sito. La disponibilità dipende dal browser e dal sistema operativo.</p>}
        <button type="button" onClick={() => setInstallPanelOpen(false)} className="mt-4 text-sm font-semibold text-slate-500 underline">Continua sul sito</button>
      </section>
    </div>}
    <SignalsArea51 open={area51Open} onClose={() => setArea51Open(false)} onOpenFieldTools={(tab) => { if (requireLifetimeUnlock('Strumenti avanzati')) { setFieldToolsTab(tab); setFieldToolsOpen(true); } }} onOpenEnigma={() => { if (requireLifetimeUnlock('ENIGMA')) setNotice(active ? 'ENIGMA Cristorfer è disponibile nella barra di sicurezza della conversazione aperta.' : 'Apri una conversazione per attivare ENIGMA Cristorfer con il consenso di entrambi.'); }} canSendAlien={Boolean(active && user)} fieldToolsUnlocked={lifetimeUnlocked} onRequireFieldTools={() => requireLifetimeUnlock('Strumenti avanzati')} canTalk={Boolean(user && active && lifetimeUnlocked)} onVoiceReady={(file) => { setAttachment(file); setAttachMenuOpen(false); setNotice('Messaggio PTT pronto nella conversazione. Puoi ascoltarlo e premere Invia.'); }} onSendMorse={sendMorseMessage} onSendAlien={sendAlienMessage} onSendTranslator={sendTranslatorMessage} onSendCoordinates={sendCoordinatesMessage} />
    <SignalsFieldTools open={fieldToolsOpen && lifetimeUnlocked} onClose={() => setFieldToolsOpen(false)} initialTab={fieldToolsTab} canTalk={Boolean(user && active && lifetimeUnlocked)} onVoiceReady={(file) => {
      setAttachment(file);
      setAttachMenuOpen(false);
      setNotice('Messaggio PTT pronto nella conversazione. Puoi ascoltarlo e premere Invia.');
    }} />
    <main ref={appShellRef} translate="no" className="signals-whatsapp-theme fixed inset-x-0 top-0 z-0 flex w-screen max-w-none flex-col overflow-hidden overscroll-none bg-[#0b141a] text-[#e9edef]" style={{ height: "100dvh", width: "100vw", maxWidth: "100vw", left: 0, right: 0 }}>
      <header className="shrink-0 bg-[#0b141a] px-2 py-1 text-white shadow md:px-4">
        <div className="relative flex min-w-0 items-center justify-between gap-2">
          <div className="min-w-0 flex-1"><div className="whitespace-nowrap text-base font-bold tracking-tight text-[#f1f3f4] sm:text-xl">SpaceSignals</div></div>
          <button type="button" onClick={shareSignalsApp} aria-label="Condividi app SpaceSignals" title="Condividi app SpaceSignals" className="flex h-9 shrink-0 items-center gap-1 rounded-xl border border-amber-300/60 bg-amber-300 px-2 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-amber-200">↗ <span className="hidden min-[420px]:inline">{t('share')}</span></button>
          <button type="button" data-signals-menu-root onClick={() => { setSignalsMenuOpen(false); setAttachMenuOpen(false); setEmojiOpen(false); setStickerOpen(false); setGiftOpen(false); setMoreMenuOpen(v => !v); }} aria-label="Apri le opzioni SpaceSignals" aria-expanded={moreMenuOpen} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-cyan-200/50 bg-white/10 text-2xl font-bold text-white shadow-sm hover:bg-white/20">⋮</button>
          {moreMenuOpen && <nav data-signals-menu-root aria-label="Opzioni SpaceSignals" className="absolute right-12 top-12 z-[60] max-h-[78dvh] w-[min(90vw,330px)] overflow-y-auto rounded-3xl border border-cyan-100 bg-[#f4fbfb] py-2 text-sm text-slate-800 shadow-2xl">
            <div className="border-b border-cyan-100 bg-gradient-to-r from-[#073b4c] to-[#087e8b] px-4 py-3 text-white">
              <div className="flex items-start justify-between gap-2"><div className="text-xs font-semibold uppercase tracking-wider text-cyan-100">Il tuo profilo nel Fiume</div><button type="button" aria-label="Chiudi opzioni" onClick={closeSignalsMenus} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-xl font-bold">×</button></div>
              <div className="mt-0.5 truncate font-bold">{activeAccountLabel}</div>
              <div className="text-xs text-cyan-50/90">{'Sessione di collaudo attiva su questo telefono'}</div>
            </div>
            <button type="button" disabled={notificationBusy} onClick={openNotificationsFromMenu} className="flex w-full items-center gap-3 bg-amber-50 px-4 py-3 text-left font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-60"><span className="text-xl">🔔</span><span className="min-w-0"><span className="block">Notifiche · {notificationActionLabel}</span><span className="block text-xs font-medium text-amber-900/80">{notificationStatusLabel}</span></span></button>
            <button type="button" onClick={openSignalsSettings} className="flex w-full items-center gap-3 px-4 py-3 text-left font-semibold hover:bg-cyan-50"><span className="text-lg">🌊</span><span>Impostazioni SpaceSignals</span></button>
            {activeConversation?.conversation_type === 'group' && <button type="button" onClick={() => { setMoreMenuOpen(false); openGroupManagement(); }} className="flex w-full items-center gap-3 px-4 py-3 text-left font-semibold hover:bg-cyan-50"><span className="text-lg">⚙️</span><span>Gestisci questo gruppo</span></button>}
            <button type="button" onClick={() => { setMoreMenuOpen(false); setAvatarDialogOpen(true); }} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">🎭</span><span>{t('appearance')}</span></button>
            <button type="button" onClick={() => { setMoreMenuOpen(false); setGroupNameDraft(''); setGroupMemberSearch(''); setGroupSelectedIds([]); setGroupDialogOpen(true); }} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">👥</span><span>Crea gruppo scuola, sport, lavoro…</span></button>
            <button type="button" onClick={() => { setMoreMenuOpen(false); setNotice('Per usare SpaceSignals su un altro telefono apri signals.riverspend.com ed entra con lo stesso account. Le notifiche vanno attivate su ogni telefono da Opzioni → Notifiche.'); }} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">📱</span><span>Usa su un altro telefono</span></button>
            <Link href="/tutela#privacy" onClick={() => setMoreMenuOpen(false)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">🛡️</span><span>Privacy e tutela</span></Link>
            <Link href="/tutela" onClick={() => setMoreMenuOpen(false)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">🛟</span><span>Aiuto e assistenza</span></Link>
            <a href="https://www.riverspend.com/diritti-autore" target="_blank" rel="noreferrer" onClick={() => setMoreMenuOpen(false)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">©️</span><span>Diritti d’autore e segnalazioni</span></a>
            <a href="https://www.riverspend.com/guadagni-creatori" target="_blank" rel="noreferrer" onClick={() => setMoreMenuOpen(false)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">🪙</span><span>Guadagni creatori · Monete e Soldi di Carta<span className="block text-xs text-slate-500">In arrivo, nessun acquisto attivo</span></span></a>
            <a href="https://www.riverspend.com/diritti-autore#segnala" target="_blank" rel="noreferrer" onClick={() => setMoreMenuOpen(false)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">🚩</span><span>Segnala violazione copyright<span className="block text-xs text-slate-500">Segnalazione volontaria, chat private non lette</span></span></a>
            <button type="button" onClick={() => { setMoreMenuOpen(false); setNotice('SpaceSignals by RiverSpend: messaggi, chiamate, foto e gruppi nel tuo Fiume. Versione web installabile.'); }} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cyan-50"><span className="text-lg">ℹ️</span><span>Info su SpaceSignals</span></button>
            <button type="button" onClick={() => { setMoreMenuOpen(false); setMoneyAction('send'); if (!active) setNotice('Apri una conversazione per preparare una richiesta di denaro in chat. Nessun pagamento viene eseguito da SpaceSignals.'); }} className="flex w-full items-center gap-3 border-t border-cyan-100 px-4 py-3 text-left font-semibold text-emerald-900 hover:bg-emerald-50"><span className="text-lg">💸</span><span>Richiedi denaro in chat<span className="block text-xs font-medium text-emerald-900/70">Solo richiesta in chat, nessun pagamento eseguito</span></span></button>
            <button type="button" onClick={() => { setMoreMenuOpen(false); setSignalsMenuOpen(false); setArea51Open(true); }} className="flex w-full items-center gap-3 border-t border-cyan-100 px-4 py-3 text-left font-semibold text-emerald-900 hover:bg-emerald-50"><span className="text-lg">🚨</span><span>AREA51 · TOP SECRET</span></button>
          </nav>}

          <button type="button" data-signals-menu-root onClick={() => { setMoreMenuOpen(false); setAttachMenuOpen(false); setEmojiOpen(false); setStickerOpen(false); setGiftOpen(false); setSignalsMenuOpen(v => !v); }} aria-label="Apri il menu SpaceSignals" aria-expanded={signalsMenuOpen} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-200/50 bg-white/10 text-2xl font-bold text-white shadow-sm hover:bg-white/20">☰</button>
          {signalsMenuOpen && <nav data-signals-menu-root aria-label="Menu SpaceSignals" className="absolute right-0 top-12 z-50 grid max-h-[calc(100dvh-5.5rem)] w-[min(88vw,340px)] grid-cols-2 gap-2 overflow-y-auto overscroll-contain rounded-2xl border border-cyan-200/30 bg-[#06283b] p-3 pb-5 text-sm text-white shadow-2xl">
            <div className="col-span-2 flex items-start justify-between gap-2 rounded-xl bg-white/10 px-3 py-2"><div className="min-w-0"><div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-100">Il tuo profilo nel Fiume</div><div className="truncate font-bold">{activeAccountLabel}</div></div><button type="button" aria-label="Chiudi menu" onClick={closeSignalsMenus} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-xl font-bold">×</button></div>
            <button type="button" disabled={notificationBusy} onClick={openNotificationsFromMenu} className="col-span-2 rounded-xl border border-amber-200/60 bg-amber-300 px-3 py-3 text-left font-bold text-slate-950 disabled:opacity-60">🔔 Notifiche · {notificationActionLabel}<span className="block text-xs font-semibold text-slate-800">{notificationStatusLabel}</span></button>
            <button type="button" onClick={openSignalsSettings} className="col-span-2 rounded-xl border border-cyan-200/50 bg-cyan-300/15 px-3 py-3 text-left font-bold text-cyan-50">🌊 {t('settings')}<span className="block text-xs font-medium text-cyan-100">Profilo, suoni, privacy, chat, chiamate e spazio</span></button>
            <button type="button" onClick={() => { setMoreMenuOpen(false); setSignalsMenuOpen(false); setArea51Open(true); }} className="rounded-xl border border-amber-300/50 bg-[#263b2a] px-3 py-3 text-left font-bold text-amber-100">🚨 AREA51 · TOP SECRET</button>
              <button type="button" onClick={() => { if (activeConversation?.conversation_type === 'group') setNotice('ENIGMA è disponibile solo nelle chat private.'); else if (lifetimeUnlocked && active) (enigmaActive ? disableEnigma() : enableEnigma()); else if (!active) setNotice('Apri una chat privata per attivare ENIGMA con il consenso di entrambi.'); else enableEnigma(); setSignalsMenuOpen(false); }} className="rounded-xl border border-amber-300/50 bg-amber-50/10 px-3 py-3 text-left font-semibold text-amber-100">🔐 ENIGMA · {enigmaActive ? 'Disattiva' : lifetimeUnlocked ? 'Attiva' : 'Sblocca'}</button>
            <button type="button" onClick={() => { setMoneyAction('send'); setMoreMenuOpen(false); setSignalsMenuOpen(false); if (!active) setNotice('Apri una conversazione per preparare una richiesta di denaro in chat. Nessun pagamento viene eseguito da SpaceSignals.'); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">💸 Richiedi denaro in chat<span className="block text-xs font-medium text-white/70">Solo richiesta, nessun pagamento</span></button>
            <button type="button" onClick={() => { if (requireLifetimeUnlock('Alfabeto NATO')) { setFieldToolsTab('nato'); setFieldToolsOpen(true); } setSignalsMenuOpen(false); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">🔠 Alfabeto NATO</button>
            <button type="button" onClick={() => { if (requireLifetimeUnlock('Morse e Walkie')) { setFieldToolsTab('morse'); setFieldToolsOpen(true); } setSignalsMenuOpen(false); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">〰️ Codice Morse</button>
            <Link href="/scrollchat" onClick={() => setSignalsMenuOpen(false)} className="col-span-2 rounded-xl border border-violet-300/50 bg-gradient-to-r from-violet-700 to-fuchsia-700 px-3 py-3 font-bold text-white">🎬 ScrollChat by RiverSpend · Video e storie</Link>
            <Link href="/karma-zen-relax.html" onClick={() => setSignalsMenuOpen(false)} className="col-span-2 rounded-xl border border-cyan-200/40 bg-gradient-to-r from-[#0c536d] to-[#263b52] px-3 py-3 font-semibold text-cyan-50">🪷 Karma · Zen Relax · Mandala</Link>
            <Link href="/riverworld-live" onClick={() => setSignalsMenuOpen(false)} className="rounded-xl bg-emerald-300 px-3 py-3 font-bold text-slate-900">🌍 Mondo in diretta</Link>
            <Link href="/riversignals-universe" onClick={() => setSignalsMenuOpen(false)} className="rounded-xl border border-amber-300/50 bg-white/10 px-3 py-3 font-semibold text-amber-100">✨ Universo Signals</Link>
            <button type="button" onClick={() => { installApp(); setSignalsMenuOpen(false); }} className="rounded-xl bg-amber-300 px-3 py-3 font-bold text-slate-900">📲 Installa app</button>
            <Link href="/" onClick={() => setSignalsMenuOpen(false)} className="rounded-xl border border-white/30 px-3 py-3 font-semibold">RiverSpendShop</Link>
            <Link href="/riverspend-social-network" onClick={() => setSignalsMenuOpen(false)} className="col-span-2 rounded-xl border border-white/20 px-3 py-3 text-center font-semibold">Comunità RiverSpend</Link>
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
      {!authReady ? <section className="mx-auto mt-12 max-w-md rounded-3xl bg-white p-7 text-center text-sm text-slate-600 shadow-lg">Apertura SpaceSignals…</section> : !user ? <section className="mx-auto mt-12 max-w-md rounded-3xl bg-white p-7 text-center shadow-lg"><div className="mb-4 text-5xl">💬</div><h1 className="text-xl font-bold text-[#073b4c]">SpaceSignals</h1><p className="mt-2 text-sm text-slate-600">Accesso ospite non disponibile. Verifica la configurazione di accesso anonimo del servizio.</p></section> : <section className="grid min-h-0 w-full max-w-none flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden bg-white">
        <aside className={`min-h-0 overflow-y-auto border-r border-slate-200 ${active ? 'hidden' : 'block'}`}>
          <div className="border-b border-slate-200 p-4">
            <div className="mb-3">
              <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold text-[#073b4c]">Stati · 24 ore</h2><span className="text-[10px] text-slate-400">RiverSpace</span></div>
              <div className="flex gap-4 overflow-x-auto pb-2">
                <div className="w-40 shrink-0 text-center">
                  <div className="mx-auto grid h-24 w-24 place-items-center rounded-full border-[3px] border-dashed border-teal-500 bg-teal-50 text-3xl text-teal-800">📷</div>
                  <span className="mt-2 block text-xs font-semibold">Il mio stato</span>
                  <div className="mt-2 grid gap-1.5 text-left">
                    <label className="cursor-pointer rounded-lg bg-teal-700 px-2 py-2 text-center text-xs font-bold text-white">＋ Più foto
                      <input type="file" accept="image/*" multiple className="hidden" onChange={e => { const picked = Array.from(e.target.files || []); if (picked.length) setStatusFiles(current => [...current, ...picked]); e.target.value = ''; }} />
                    </label>
                    <label className="cursor-pointer rounded-lg bg-slate-700 px-2 py-2 text-center text-xs font-bold text-white">＋ Più video
                      <input type="file" accept="video/*" multiple className="hidden" onChange={e => { const picked = Array.from(e.target.files || []); if (picked.length) setStatusFiles(current => [...current, ...picked]); e.target.value = ''; }} />
                    </label>
                  </div>
                </div>
                {statuses.map(s => {
                  const p = profiles.find(x => x.id === s.user_id);
                  return <button key={s.id} type="button" onClick={() => setViewStatus(s)} className="w-24 shrink-0 text-center">
                    <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-violet-600 p-[3px]"><span className="grid h-full w-full place-items-center overflow-hidden rounded-full border-2 border-white bg-teal-50 text-2xl">{s.mediaUrl && s.media_type === 'image' ? <img src={s.mediaUrl} alt="" className="h-full w-full object-cover" /> : s.media_type === 'video' ? '🎥' : '🌊'}</span></span>
                    <span className="mt-2 block truncate text-xs font-semibold">{p?.display_name || 'Membro'}</span>
                  </button>;
                })}
              </div>
              {(statusFiles.length || statusCaption) && <div className="mt-2 rounded-xl bg-teal-50 p-2">
                <div className="mb-2 flex items-center justify-between gap-2"><strong className="text-xs">{statusFiles.length} contenuti selezionati</strong><button type="button" onClick={() => setStatusEditorOpen(true)} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">✏️ Modifica e privacy</button></div>
                <input value={statusCaption} onChange={e => setStatusCaption(e.target.value)} placeholder="Aggiungi una didascalia…" className="w-full rounded-lg border border-teal-100 bg-white px-2 py-2 text-xs" />
                <div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => { setStatusFiles([]); setStatusCaption(''); setStatusEditorOpen(false); }} className="text-xs text-slate-500">Annulla</button><button type="button" onClick={() => setStatusEditorOpen(true)} className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">Avanti</button></div>
              </div>}
            </div>
            <div className="flex items-center justify-between"><h1 className="text-xl font-bold text-[#073b4c]">Messaggi</h1><span className="text-[11px] text-emerald-700">● Sessione salvata</span></div>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca persone…" className="mt-3 w-full rounded-xl bg-slate-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500" />
          </div>
          <div className="p-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Le tue conversazioni</div>
            {visibleConversations.map(c => {
              const id = c.conversation_type === 'group' ? '' : c.participant_one === user.id ? c.participant_two : c.participant_one;
              const person = profiles.find(p => p.id === id);
              const label = c.conversation_type === 'group' ? (c.group_name || 'Gruppo RiverSpace') : (person?.display_name || 'Contatto senza nome');
              return <button key={c.id} onClick={() => setActive(c.id)} className={`mb-1 flex w-full items-center gap-3 rounded-xl p-3 text-left ${active === c.id ? 'bg-teal-50 ring-1 ring-teal-200' : 'hover:bg-slate-50'}`}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-100 text-lg">{c.conversation_type === 'group' ? signalsGroupCategory(c.group_category).icon : '👤'}</span>
                <span className="min-w-0"><span className="block truncate font-semibold">{label}</span><span className="text-xs text-slate-500">{c.conversation_type === 'group' ? signalsGroupCategory(c.group_category).label + ' · gruppo SpaceSignals' : 'Apri conversazione'}</span></span>{(unreadCounts[c.id] || 0) > 0 && <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{unreadCounts[c.id]}</span>}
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

        <div className={`flex h-full min-h-0 flex-col overflow-hidden ${active ? 'flex' : 'hidden md:flex'}`}>
          {active ? <>
            <div className="flex w-full min-w-0 shrink-0 items-center gap-1.5 overflow-hidden border-b border-slate-200 px-2 py-1">
              <button onClick={() => setActive('')} className="shrink-0 rounded-lg px-0.5 py-0.5 text-lg md:hidden" aria-label="Torna ai contatti">‹</button>
              <SignalsStableAvatar appearance={otherProfile?.appearance} name={otherProfile?.display_name || ''} className="h-8 w-8 shrink-0 text-base" />
              <div className="min-w-0 flex-1 overflow-hidden"><div className="truncate text-[15px] font-bold leading-tight">{activeConversation?.conversation_type === 'group' ? (activeConversation.group_name || 'Gruppo RiverSpace') : (otherProfile?.display_name || 'Contatto senza nome')}</div><div className="truncate text-[11px] leading-tight text-emerald-400">{activeConversation?.conversation_type === 'group' ? signalsGroupCategory(activeConversation.group_category).icon + ' Gruppo ' + signalsGroupCategory(activeConversation.group_category).label + ' · chat, foto, file, gift e traduttore' : peerTyping ? 'sta scrivendo…' : beamSignal ? (beamSignal.senderId === user?.id ? '✦ Signals Beam · inviato da te' : '✦ Signals Beam · ricevuto') : 'Conversazione privata · Signals Beam pronto'}</div></div>
              <div className="ml-auto flex shrink-0 items-center gap-1"><span className="hidden min-[560px]:flex flex-col items-center"><SignalsStableAvatar appearance={myAppearance} name={myProfileName || ''} fallback="🌊" className="h-8 w-8 text-base" /><span className="text-[8px] font-bold text-slate-400">TU</span></span>
                {activeConversation?.conversation_type === 'group' ? <button type="button" onClick={() => { if (requireLifetimeUnlock('RiverMeet · videochiamate di gruppo')) setGroupMeetingOpen(true); }} disabled={Boolean(callInfo || incomingCall || groupMeetingOpen)} aria-label="Avvia conferenza audio/video di gruppo" title="RiverMeet · Conferenza audio/video di gruppo" className="grid h-8 w-8 place-items-center rounded-full bg-cyan-100 text-base text-cyan-900 disabled:opacity-40">🎥</button> : <>
                  <button type="button" onClick={() => startCall('audio')} disabled={Boolean(callInfo || incomingCall)} aria-label="Avvia chiamata audio" title="Chiama con audio" className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-base text-emerald-800 disabled:opacity-40">📞</button>
                  <button type="button" onClick={() => startCall('video')} disabled={Boolean(callInfo || incomingCall)} aria-label="Avvia videochiamata" title="Videochiama" className="grid h-8 w-8 place-items-center rounded-full bg-teal-50 text-base text-teal-800 disabled:opacity-40">🎥</button>
                </>}
                <Link href="/karma-zen-relax.html" className="hidden min-[560px]:inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-[#073b4c] px-1.5 py-1 text-[10px] font-semibold text-white"><img src="/images/karma-zen-animated.svg?v=1" alt="" className="h-5 w-5 rounded-full object-cover" />Karma</Link>
                              </div>
            </div>

            {moneyAction && active && <div className="shrink-0 border-b border-amber-200 bg-amber-50 p-3">
              <form onSubmit={sendMoneyIntent} className="mx-auto max-w-xl space-y-2">
                <div className="flex items-center justify-between gap-2"><strong className="text-sm text-amber-950">Richiesta di denaro in chat · nessun pagamento eseguito</strong><button type="button" onClick={() => setMoneyAction("")} className="rounded-full px-2 text-lg text-slate-500" aria-label="Chiudi">×</button></div>
                <div className="grid grid-cols-2 gap-2">{[['send','💸 Propongo di inviare'],['request','💰 Richiedo denaro'],['donate','🎁 Propongo donazione'],['receive_donation','🙏 Richiedo donazione']].map(([value,label]) => <button key={value} type="button" onClick={() => setMoneyAction(value)} aria-pressed={moneyAction===value} className={'rounded-xl border px-3 py-2 text-xs font-bold '+(moneyAction===value?'border-teal-700 bg-teal-100 text-teal-950':'border-amber-200 bg-white text-slate-700')}>{label}</button>)}</div>
                <div className="grid grid-cols-[110px_1fr] gap-2"><label className="text-xs font-semibold text-slate-700" htmlFor="signals-money-amount">Importo (€)</label><input id="signals-money-amount" type="number" min="0.01" max="10000" step="0.01" required value={moneyAmount} onChange={e => setMoneyAmount(e.target.value)} placeholder="10.00" className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" /></div>
                <div className="grid grid-cols-[110px_1fr] gap-2"><label className="text-xs font-semibold text-slate-700" htmlFor="signals-money-reason">Causale</label><input id="signals-money-reason" maxLength={120} value={moneyReason} onChange={e => setMoneyReason(e.target.value)} placeholder="Motivo (facoltativo)" className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" /></div>
                <p className="text-[11px] leading-snug text-amber-900">Questa funzione invia una proposta nella chat. Non trasferisce denaro: il pagamento reale sarà attivato solo dopo il collegamento sicuro del gestore.</p>
                <div className="flex justify-end"><button type="submit" disabled={busy || !moneyAmount || Number(String(moneyAmount).replace(",", ".")) <= 0} className="rounded-lg bg-[#087e8b] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{busy ? "Invio…" : "Invia nella chat"}</button></div>
              </form>
            </div>}
            <div ref={messagesContainerRef} onScroll={event => {
              const element = event.currentTarget;
              shouldStickToBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100;
              if (element.scrollTop < 80) void loadOlderMessages();
            }} className={'h-0 min-h-0 flex-1 touch-pan-y space-y-2 overflow-y-auto overscroll-y-contain px-2 py-2 md:p-4 ' + (signalsPrefs.chatTheme === 'notte' ? 'bg-[#0b2233]' : signalsPrefs.chatTheme === 'laguna' ? 'bg-[#dff5ec]' : 'bg-[#f4fafa]')}>
              {loadingOlderMessages && <div role="status" className="py-2 text-center text-xs text-slate-500">Caricamento messaggi precedenti…</div>}
              {!hasOlderMessages && messages.length > 0 && <div className="py-2 text-center text-[10px] text-slate-400">Inizio della conversazione</div>}
              {messages.length === 0 && <div className="mx-auto mt-12 max-w-xs text-center text-sm text-slate-400">Questa conversazione è pronta. Invia il tuo primo messaggio 👋</div>}
              {messages.map(m => <div key={m.id} className={`flex ${m.sender_id === user.id ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] min-w-0 rounded-2xl px-3 py-1.5 shadow-sm md:max-w-[70%] ${m.sender_id === user.id ? 'rounded-br-sm bg-[#087e8b] text-white' : 'rounded-bl-sm bg-white text-slate-800'}`}>
                  {m.metadata?.upload_status === 'uploading' && <div className="mb-2 text-xs opacity-80">⏳ Invio del file in corso…</div>}
                  {m.metadata?.upload_status === 'failed' && <div className="mb-2 text-xs text-red-600">⚠️ Invio del file non riuscito<div className="mt-1"><button type="button" onClick={() => removeFailedAttachmentMessage(m)} className="rounded-lg border border-red-300 px-2 py-1 text-xs font-semibold underline">Rimuovi messaggio non riuscito</button></div></div>}
                  {m.message_type === 'sticker' && <div className="flex justify-center py-2">{m.metadata?.sticker_id || String(m.displayBody || m.body || '').startsWith('rs-sticker:') ? <RiverSpendSticker id={m.metadata?.sticker_id || String(m.displayBody || m.body || '').replace(/^rs-sticker:/, '')} size={112} /> : <span className="text-7xl">{m.displayBody || m.body}</span>}</div>}
                  {m.message_type === 'gift' && (() => { const giftId = m.metadata?.gift_id || (String(m.displayBody || '').startsWith('rs-gift:') ? String(m.displayBody).replace(/^rs-gift:/, '') : ''); const gift = RIVERSPEND_GIFTS.find(item => item.id === giftId); return gift ? <div className="flex flex-col items-center px-2 py-2 text-center"><RiverSpendGift id={gift.id} size={150} /><div className="mt-1 text-sm font-black">🎁 {gift.label}</div><div className="text-[10px] font-semibold opacity-75">{m.sender_id === user.id ? 'Regalo inviato' : 'Regalo ricevuto'} · SpaceSignals by RiverSpend</div></div> : <p className="whitespace-pre-wrap break-words text-sm">{m.displayBody || '🎁 Regalo SpaceSignals by RiverSpend'}</p>; })()}
                  {isRiverLetterMessage(m.displayBody || m.body) && <RiverLetterMessage body={m.displayBody || m.body} mine={m.sender_id === user.id} onReply={() => setLetterOpen(true)} onSendGame={sendRiverLetter} />}
                  {isTranslatorMessage(m.displayBody || m.body, m.metadata) && <TranslatorMessage body={m.displayBody || m.body} metadata={m.metadata} />}
                  {!isTranslatorMessage(m.displayBody || m.body, m.metadata) && isSymbolMessage(m.displayBody || m.body, m.metadata) && <SymbolMessage body={m.displayBody || m.body} metadata={m.metadata} />}
                  {m.message_type === 'image' && mediaUrls[m.id] && (signalsPrefs.autoMedia || revealedMediaIds.includes(m.id)) && <a href={mediaUrls[m.id]} target="_blank" rel="noreferrer"><img src={mediaUrls[m.id]} alt={m.attachment_name || 'Immagine condivisa'} className="mb-2 max-h-64 max-w-full rounded-xl object-contain" /></a>}
                  {m.message_type === 'audio' && mediaUrls[m.id] && (signalsPrefs.autoMedia || revealedMediaIds.includes(m.id)) && <audio controls preload="metadata" src={mediaUrls[m.id]} className="mb-2 max-w-full" />}
                  {m.message_type === 'video' && mediaUrls[m.id] && (signalsPrefs.autoMedia || revealedMediaIds.includes(m.id)) && <video controls playsInline preload="metadata" src={mediaUrls[m.id]} className="mb-2 max-h-64 max-w-full rounded-xl" />}
                  {['image','audio','video'].includes(m.message_type) && mediaUrls[m.id] && !signalsPrefs.autoMedia && !revealedMediaIds.includes(m.id) && <button type="button" onClick={() => setRevealedMediaIds(current => [...current, m.id])} className="mb-2 block rounded-lg bg-black/10 px-3 py-2 text-sm font-semibold underline">Mostra {m.message_type === 'image' ? 'foto' : m.message_type === 'video' ? 'video' : 'audio'}</button>}
                  {m.message_type === 'file' && mediaUrls[m.id] && <a href={mediaUrls[m.id]} target="_blank" rel="noreferrer" className="mb-2 block rounded-lg bg-black/10 px-3 py-2 text-sm underline">📎 {m.attachment_name || 'Apri documento'}</a>}
                  {!['sticker', 'gift'].includes(m.message_type) && !isRiverLetterMessage(m.displayBody || m.body) && !isTranslatorMessage(m.displayBody || m.body, m.metadata) && !isSymbolMessage(m.displayBody || m.body, m.metadata) && <p className="whitespace-pre-wrap break-words" style={{ fontSize: signalsPrefs.textSize === 'grande' ? '1.125rem' : signalsPrefs.textSize === 'piccola' ? '0.8125rem' : '0.9375rem', lineHeight: 1.45 }}>{m.displayBody || m.body}</p>}
                  {m.message_type === 'text' && !String(m.displayBody || m.body || '').startsWith('rs-heartgame:') && !isTranslatorMessage(m.displayBody || m.body, m.metadata) && !isSymbolMessage(m.displayBody || m.body, m.metadata) && <span className="mt-1 flex flex-wrap gap-1">
                    <button type="button" onClick={() => translateMessage(m)} className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-bold leading-tight">🌍 Traduci</button>
                    {messageTranslations[m.id]?.text && <button type="button" onClick={() => speakTranslated(messageTranslations[m.id].text, messageTranslations[m.id].target)} className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-bold leading-tight">🔊 Ascolta</button>}
                  </span>}
                  {messageTranslations[m.id]?.busy && <span className="mt-1 block text-xs opacity-75">Traduzione in corso…</span>}
                  {messageTranslations[m.id]?.text && <span className="mt-1 block rounded-lg bg-black/10 px-2 py-1.5 text-sm">🌍 {messageTranslations[m.id].text}{!signalsVoiceFor(messageTranslations[m.id].target) && <span className="mt-0.5 block text-[10px] opacity-75">Voce non disponibile su questo telefono per questa lingua.</span>}</span>}
                  {messageTranslations[m.id]?.error && <span className="mt-1 block text-xs text-red-600">{messageTranslations[m.id].error}</span>}
                  <div className={`mt-1 text-right text-[10px] ${m.sender_id === user.id ? 'text-teal-100' : 'text-slate-400'}`}>{new Date(m.created_at).toLocaleString('it-IT', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</div>
                </div>
              </div>)}
            </div>
            {translateOpen && <div className="shrink-0 border-t border-cyan-100 bg-cyan-50 px-2 py-2 text-xs text-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-black">🌍 Traduttore simultaneo</span>
                <label>Lingua destinatario <select value={chatTargetLang} onChange={e => chooseChatTargetLang(e.target.value)} className="max-w-[150px] rounded-lg border border-cyan-200 bg-white px-1.5 py-1.5 font-bold">{SIGNALS_TRANSLATE_LANGS.map(([code,label]) => <option key={code} value={code}>{label}</option>)}</select></label>
                <select value={translateMode} onChange={e => setTranslateMode(e.target.value)} className="rounded-lg border border-cyan-200 bg-white px-1.5 py-1.5 font-bold" aria-label="Modalità invio traduzione"><option value="both">Originale + traduzione</option><option value="only">Solo traduzione</option></select>
                <button type="button" onClick={dictateItalian} className="rounded-lg bg-white px-2 py-1.5 font-bold">{dictating ? '🎙️ Ascolto…' : '🎙️ Parla italiano'}</button>
                <button type="button" disabled={!draft.trim() || translateBusy} onClick={previewDraftTranslation} className="rounded-lg bg-teal-700 px-2 py-1.5 font-bold text-white disabled:opacity-40">{translateBusy ? 'Traduco…' : 'Traduci anteprima'}</button>
                {draftTranslation && <button type="button" onClick={() => speakTranslated(draftTranslation, chatTargetLang)} className="rounded-lg bg-white px-2 py-1.5 font-bold">🔊 Ascolta traduzione</button>}
              </div>
              {draftTranslation && <p className="mt-1.5 rounded-lg bg-white px-2 py-1.5 text-sm">🌍 {draftTranslation}</p>}
              <p className="mt-1 text-[10px] leading-snug text-slate-500">Rilevamento lingua automatico. Solo il testo scelto va al traduttore River, con il tuo consenso. Con ENIGMA si traduce sul telefono prima della cifratura. Voce solo se il telefono ha quella lingua{signalsVoiceFor(chatTargetLang) ? '' : ' (non disponibile per la lingua scelta)'}.</p>
            </div>}
            <form onSubmit={sendMessage} className="relative z-20 flex shrink-0 items-end gap-1.5 border-t border-slate-200 bg-white p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:gap-2 md:p-3">
              <button type="button" data-signals-menu-root onClick={() => { setMoreMenuOpen(false); setSignalsMenuOpen(false); setAttachMenuOpen(v => !v); setEmojiOpen(false); setGiftOpen(false); setLetterOpen(false); setStickerOpen(false); }} className="rounded-xl bg-slate-100 px-2 py-2 text-lg md:px-3 md:py-3 md:text-xl" title="Apri allegati e condivisione" aria-label="Apri menu allegati">📎</button>
              {attachMenuOpen && <div data-signals-menu-root className="absolute bottom-16 left-2 z-20 grid w-[min(310px,calc(100vw-24px))] grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl"><div className="col-span-2 flex items-center justify-between"><span className="text-sm font-black text-[#073b4c]">Allegati</span><button type="button" aria-label="Chiudi allegati" onClick={closeSignalsMenus} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-xl font-bold text-slate-600">×</button></div>
                <p className="col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">©️ Invia solo foto, video e musica tuoi o con permesso. <a href="https://www.riverspend.com/diritti-autore" target="_blank" rel="noreferrer" className="font-extrabold underline">Regole diritti d’autore</a></p>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-teal-50">🖼️ <span>Foto e video<input type="file" accept="image/*,video/*" className="hidden" onChange={handleChatMediaSelected} /></span></label>
                <button type="button" onClick={() => { setAttachMenuOpen(false); setGiftOpen(true); }} className="rounded-xl p-3 text-left text-sm font-semibold hover:bg-amber-50">🎁 Regali del Fiume · gratis</button>
                <button type="button" onClick={() => { setAttachMenuOpen(false); setLetterOpen(true); }} className="rounded-xl p-3 text-left text-sm font-semibold hover:bg-rose-50">💌 Lettere del Fiume · amore, medievale, gotica…</button>
                <button type="button" onClick={() => { setAttachMenuOpen(false); setTranslateOpen(true); }} className="rounded-xl p-3 text-left text-sm font-semibold hover:bg-cyan-50">🌍 Traduttore simultaneo · parla e traduci</button>
                <button type="button" onClick={() => { setAttachMenuOpen(false); setStickerOpen(true); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎨 Sticker RiverSpend · gratuito in prova</button>
                {lifetimeUnlocked ? <>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-teal-50">📄 <span>Documenti<input type="file" accept=".pdf,.txt,.doc,.docx,.xls,.xlsx" className="hidden" onChange={e => { setAttachment(e.target.files?.[0] || null); setAttachMenuOpen(false); }} /></span></label>
                  <button type="button" onClick={() => { setAttachMenuOpen(false); sendLocation(); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">📍 Posizione GPS</button>
                  <button type="button" onClick={() => startMediaRecording("audio")} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎙️ Registra vocale</button>
                </> : <button type="button" onClick={() => { setAttachMenuOpen(false); openLifetimeUpgrade('Documenti, posizione e messaggi vocali'); }} className="rounded-xl bg-amber-50 p-3 text-left text-sm font-semibold text-amber-950">🔒 Altri allegati e strumenti · Premium</button>}
                <button type="button" onClick={() => { setAttachMenuOpen(false); setEmojiOpen(true); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">😊 Emoji</button>
                <button type="button" onClick={() => startMediaRecording("video")} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎥 Registra video</button>
              </div>}
              {letterOpen && <div data-signals-menu-root className="absolute bottom-16 left-2 z-30 flex max-h-[min(78dvh,620px)] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-rose-200 bg-white p-3 shadow-2xl"><div className="mb-2 flex shrink-0 items-center justify-between gap-2"><div><div className="text-sm font-black text-[#073b4c]">💌 Lettere del Fiume</div><div className="text-[10px] font-semibold text-slate-500">Stili originali · SpaceSignals by RiverSpend</div></div><button type="button" aria-label="Chiudi lettere" onClick={() => setLetterOpen(false)} className="rounded-full px-2 py-1 text-lg text-slate-500">✕</button></div><div className="min-h-0 overflow-y-auto overscroll-contain"><RiverLetterComposer onSend={sendRiverLetter} busy={busy} /></div></div>}
              {giftOpen && <div data-signals-menu-root className="absolute bottom-16 left-2 z-30 flex max-h-[min(74dvh,560px)] w-[min(370px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-amber-200 bg-white p-3 shadow-2xl"><div className="mb-2 flex shrink-0 items-center justify-between gap-2"><div><div className="text-sm font-black text-[#073b4c]">🎁 Regali del Fiume</div><div className="text-[10px] font-semibold text-slate-500">Gift originali esclusivi · SpaceSignals by RiverSpend</div></div><button type="button" aria-label="Chiudi regali" onClick={() => setGiftOpen(false)} className="rounded-full px-2 py-1 text-lg text-slate-500">✕</button></div><div className="min-h-0 overflow-y-auto overscroll-contain"><RiverSpendGiftPicker onSelect={sendGift} /></div></div>}
              {stickerOpen && <div data-signals-menu-root className="absolute bottom-16 left-2 z-30 flex max-h-[min(70dvh,520px)] w-[min(350px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-cyan-200 bg-white p-3 shadow-2xl"><div className="mb-2 flex shrink-0 items-center justify-between gap-2"><div><div className="text-sm font-black text-[#073b4c]">RiverSpend Exclusive</div><div className="text-[10px] text-slate-500">Sticker originali · SpaceSignals</div></div><button type="button" aria-label="Chiudi sticker" onClick={() => setStickerOpen(false)} className="rounded-full px-2 py-1 text-lg text-slate-500">✕</button></div><div className="min-h-0 overflow-y-auto overscroll-contain"><RiverSpendStickerPicker onSelect={sendSticker} /></div><div className="mt-2 shrink-0 border-t border-slate-100 pt-2 text-center text-[10px] text-slate-400">Collezione RiverSpend · {24} sticker</div></div>}
              {emojiOpen && <div data-signals-menu-root className="absolute bottom-16 left-2 z-30 max-h-[min(70dvh,520px)] w-[min(350px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-cyan-200 bg-white p-3 shadow-2xl"><div className="mb-2 flex items-center justify-between"><div><div className="text-sm font-black text-[#073b4c]">RiverSpendEmoji</div><div className="text-[10px] text-slate-500">100 emoji · Collezione RiverSpend</div></div><button type="button" aria-label="Chiudi emoji" onClick={() => setEmojiOpen(false)} className="rounded-full px-2 py-1 text-lg text-slate-500">✕</button></div><div className="max-h-[min(58dvh,440px)] overflow-y-auto overscroll-contain"><RiverSpendEmojiPicker onSelect={addEmoji} /></div></div>}
              {recording && <button type="button" onClick={stopMediaRecording} className="rounded-lg bg-red-100 px-2 py-2 text-xs font-semibold text-red-800">⏹ Ferma {recording === 'video' ? 'video' : 'vocale'}</button>}
              {attachment && <span className="max-w-28 truncate rounded-lg bg-teal-50 px-2 py-2 text-xs text-teal-900">{attachment.name} <button type="button" onClick={() => setAttachment(null)} aria-label="Rimuovi allegato">×</button></span>}
              <textarea ref={draftTextareaRef} value={draft} onChange={e => { handleDraftChange(e.target.value); setDraftTranslation(''); }} onInput={resizeDraftTextarea} rows={1} placeholder={t('writeMessage')} className="max-h-[144px] min-h-10 min-w-0 flex-1 resize-none overflow-y-auto rounded-xl bg-slate-100 px-3 py-2 text-sm leading-5 md:min-h-12 md:px-4 md:py-3 outline-none focus:ring-2 focus:ring-teal-500" />
              {(draft.trim() || attachment || uploading) ? <button disabled={busy || Boolean(recording)} className="shrink-0 rounded-xl bg-[#087e8b] px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-40 md:px-5 md:py-3 md:text-base">{uploading ? (uploadProgress ? 'Carico ' + uploadProgress + '%' : 'Carico…') : busy ? '…' : 'Invia'}</button> : <button type="button" disabled={busy || Boolean(recording)} onClick={() => lifetimeUnlocked ? startMediaRecording('audio') : openLifetimeUpgrade('Messaggi vocali')} className="shrink-0 rounded-xl bg-[#087e8b] px-3 py-2.5 text-lg text-white disabled:opacity-40 md:px-4 md:py-3" title="Registra messaggio vocale" aria-label="Registra messaggio vocale">🎙️</button>}
            </form>
          </> : <div className="grid flex-1 place-items-center p-8 text-center">
            <div><div className="text-6xl">🌊</div><h2 className="mt-4 text-2xl font-bold text-[#073b4c]">Il tuo spazio, i tuoi segnali</h2><p className="mt-2 max-w-sm text-sm text-slate-500">Scegli una conversazione oppure trova un membro RiverSpend per iniziare a scrivere.</p><Link href="/karma-zen-relax.html" className="mt-5 inline-block rounded-full border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800">🪷 Apri Karma Zen Relax</Link></div>
          </div>}
        </div>
      </section>}

      {settingsOpen && user && <div className="fixed inset-0 z-[145] grid place-items-center bg-slate-950/75 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-settings-title">
        <section className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-cyan-200/70 bg-[#f4fbfb] text-slate-800 shadow-2xl">
          <header className="shrink-0 bg-gradient-to-r from-[#073b4c] via-[#087e8b] to-[#35b779] px-5 py-4 text-white">
            <div className="flex items-start justify-between gap-3">
              <div><h2 id="signals-settings-title" className="text-xl font-black">🌊 {t('settings')}</h2><p className="mt-1 text-xs text-cyan-50">Il tuo angolo nel Fiume: profilo, avvisi, chat e chiamate.</p></div>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Chiudi impostazioni" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15 text-2xl font-bold">×</button>
            </div>
          </header>
          <div className={"min-h-0 space-y-4 overflow-y-auto overscroll-y-contain touch-pan-y p-4 " + (signalsPrefs.highContrast ? "contrast-125 " : "") + (signalsPrefs.largeText ? "text-lg " : "") + (signalsPrefs.reduceMotion ? "[&_*]:!transition-none [&_*]:!animate-none" : "")}>
            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">👤 Profilo e account attivo</h3>
              <div className="mt-2 flex items-center gap-3"><span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-300 via-emerald-300 to-amber-300 text-3xl shadow">{myAppearance.avatar_preset || '🌊'}</span><span className="min-w-0"><span className="block truncate text-lg font-black">{myProfileName || 'Imposta il tuo nome'}</span><span className="block break-words text-sm font-semibold text-slate-500">{activeAccountLabel}</span><span className="text-xs text-slate-400">@{profileHandle} · segnale personale nel Fiume</span></span></div>
              {!myProfileName && <p className="mt-3 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-950">Imposta il tuo nome: senza nome gli altri ti vedono come membro generico.</p>}
              <label className="mt-3 block text-sm font-bold text-[#073b4c]">Il tuo nome visibile<input value={nameDraft} onChange={e => setNameDraft(e.target.value)} placeholder="Per esempio Maurizio Lella" autoComplete="name" className="mt-1 w-full rounded-xl border border-cyan-200 bg-white px-3 py-3 font-semibold text-slate-900 outline-none focus:border-cyan-500" /></label>
              <button type="button" disabled={nameBusy} onClick={saveMyDisplayName} className="mt-2 w-full rounded-xl bg-[#073b4c] px-4 py-3 font-black text-white disabled:opacity-50">{nameBusy ? 'Salvataggio…' : 'Salva il mio nome'}</button>
              <img src={'https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=8&data=' + encodeURIComponent(profileLink)} alt="Codice QR del tuo profilo SpaceSignals" className="mx-auto mt-3 h-40 w-40 rounded-2xl border border-cyan-100 bg-white p-2" />
              <p className="mt-2 break-all text-center text-xs text-slate-500">{profileLink}</p>
              <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" onClick={() => shareText('Il mio profilo SpaceSignals', 'Aggiungimi su SpaceSignals: ' + profileHandle, profileLink)} className="rounded-xl bg-amber-300 px-3 py-3 font-black text-slate-950">↗ Condividi profilo</button><button type="button" onClick={() => shareText('SpaceSignals', profileLink, profileLink)} className="rounded-xl border border-cyan-200 px-3 py-3 font-bold text-[#073b4c]">Copia link QR</button></div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{user.email ? 'Questo è l’account che riceve messaggi e chiamate su questo telefono.' : 'Account ospite: messaggi e chiamate arrivano solo a questo account su questo telefono. Controlla sempre il nome esatto dei contatti.'}</p>
              <button type="button" onClick={() => { setSettingsOpen(false); setAvatarDialogOpen(true); }} className="mt-3 w-full rounded-xl bg-[#087e8b] px-4 py-3 font-bold text-white">🎭 Aspetto, avatar e foto profilo</button>
            </section>

            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
              <h3 className="font-black text-amber-950">🔔 {t('notifications')}</h3>
              <p className="mt-1 text-sm font-semibold">{notificationStatusLabel}</p>
              <button type="button" disabled={notificationBusy} onClick={enableSignalsNotifications} className="mt-3 w-full rounded-xl bg-amber-300 px-4 py-3 font-black text-slate-950 disabled:opacity-60">{notificationActionLabel}</button>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={signalsPrefs.vibration} onClick={() => updateSignalsPref('vibration', !signalsPrefs.vibration)} className="rounded-xl border border-amber-300 bg-white px-3 py-3 text-left text-sm font-bold">📳 Vibrazione in app<br /><span className="text-xs font-semibold text-slate-500">{signalsPrefs.vibration ? 'Accesa' : 'Spenta'} su questo telefono</span></button>
                <button type="button" onClick={testSignalsVibration} className="rounded-xl border border-amber-300 bg-white px-3 py-3 text-left text-sm font-bold">Prova vibrazione<br /><span className="text-xs font-semibold text-slate-500">Se il browser la consente</span></button>
                <button type="button" aria-pressed={signalsPrefs.sound} onClick={() => updateSignalsPref('sound', !signalsPrefs.sound)} className="rounded-xl border border-amber-300 bg-white px-3 py-3 text-left text-sm font-bold">🎵 Suono avvisi<br /><span className="text-xs font-semibold text-slate-500">{signalsPrefs.sound ? 'Acceso' : 'Spento'} per squillo e avvisi</span></button>
                <button type="button" onClick={playSignalsSound} className="rounded-xl border border-amber-300 bg-white px-3 py-3 text-left text-sm font-bold">▶️ Prova squillo<br /><span className="text-xs font-semibold text-slate-500">Tono chiamate scelto sotto</span></button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-amber-950/80">Lo squillo SpaceSignals suona in app finché rispondi o rifiuti. A telefono bloccato o in silenzioso, suono e vibrazione dipendono anche da Android/iPhone e dal browser: attiva le notifiche e tocca una volta SpaceSignals per sbloccare l’audio.</p>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">🛡️ Privacy</h3>
              <ul className="mt-2 space-y-2 text-sm leading-relaxed">
                <li><strong>Ultimo accesso:</strong> SpaceSignals non lo mostra agli altri.</li>
                <li><strong>Foto e avatar:</strong> visibili ai membri RiverSpend nelle conversazioni; puoi cambiarli da Aspetto e avatar.</li>
                <li><strong>Info account:</strong> {user.email ? 'email attiva solo per il tuo accesso, non mostrata nelle chat.' : 'account ospite senza email su questo telefono.'}</li>
                <li><strong>Blocchi:</strong> il blocco contatti non è ancora disponibile; per ora non aprire chat da nomi simili e segnala il problema in Assistenza.</li>
              </ul>
              <Link href="/tutela#privacy" className="mt-3 block rounded-xl border border-cyan-200 px-4 py-3 text-center font-bold text-[#073b4c]">Leggi Privacy e tutela</Link>
              <a href="https://www.riverspend.com/diritti-autore" target="_blank" rel="noreferrer" className="mt-2 block rounded-xl border border-cyan-200 px-4 py-3 text-center font-bold text-[#073b4c]">©️ Diritti d’autore, guadagni e segnalazioni</a>
              <a href="https://www.riverspend.com/guadagni-creatori" target="_blank" rel="noreferrer" className="mt-2 block rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center font-bold text-amber-950">🪙 Monete River e Soldi di Carta del Fiume · in arrivo</a>
              <a href="https://www.riverspend.com/diritti-autore#segnala" target="_blank" rel="noreferrer" className="mt-2 block rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-center font-bold text-rose-950">🚩 Segnala una violazione copyright</a>
              <p className="mt-2 text-xs leading-5 text-slate-500">Nelle chat private SpaceSignals non legge i contenuti per il copyright: la segnalazione è volontaria e la compili tu, senza inviare password o chiavi.</p>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">💬 Chat</h3>
              <div className="mt-2 text-xs font-bold uppercase tracking-wider text-slate-400">Sfondo conversazione</div>
              <div className="mt-1 grid grid-cols-3 gap-2">
                {[['fiume-chiaro','Fiume chiaro'],['laguna','Laguna'],['notte','Notte sul Fiume']].map(([value,label]) => <button key={value} type="button" aria-pressed={signalsPrefs.chatTheme === value} onClick={() => updateSignalsPref('chatTheme', value)} className={'rounded-xl border px-2 py-3 text-xs font-bold ' + (signalsPrefs.chatTheme === value ? 'border-[#087e8b] bg-cyan-100 text-[#073b4c]' : 'border-slate-200 bg-white text-slate-600')}>{label}</button>)}
              </div>
              <div className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-400">Dimensione testo messaggi</div>
              <div className="mt-1 grid grid-cols-3 gap-2">
                {[['piccola','Piccola'],['normale','Normale'],['grande','Grande']].map(([value,label]) => <button key={value} type="button" aria-pressed={signalsPrefs.textSize === value} onClick={() => updateSignalsPref('textSize', value)} className={'rounded-xl border px-2 py-3 text-xs font-bold ' + (signalsPrefs.textSize === value ? 'border-[#087e8b] bg-cyan-100 text-[#073b4c]' : 'border-slate-200 bg-white text-slate-600')}>{label}</button>)}
              </div>
              <button type="button" aria-pressed={signalsPrefs.autoMedia} onClick={() => updateSignalsPref('autoMedia', !signalsPrefs.autoMedia)} className="mt-3 w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-bold">🖼️ Anteprima foto e video automatica<br /><span className="text-xs font-semibold text-slate-500">{signalsPrefs.autoMedia ? 'Accesa: foto e video si mostrano subito' : 'Spenta: tocchi tu per mostrarli e risparmi dati'}</span></button>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">📞 Chiamate</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Prova microfono e fotocamera prima di chiamare. La prova si ferma subito e non registra nulla.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => testCallDevices('audio')} className="rounded-xl bg-[#073b4c] px-3 py-3 font-bold text-white">🎙️ Prova microfono</button>
                <button type="button" onClick={() => testCallDevices('video')} className="rounded-xl bg-[#087e8b] px-3 py-3 font-bold text-white">📷 Prova video</button>
              </div>
              {deviceTestInfo && <p role="status" className="mt-3 rounded-xl bg-cyan-50 p-3 text-sm leading-relaxed text-[#073b4c]">{deviceTestInfo}</p>}
            </section>


            <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
              <h3 className="font-black text-emerald-950">🎬 File grandi fino a 2 GB</h3>
              <p className="mt-1 text-sm leading-relaxed">In chat privata puoi inviare video e file fino a <strong>2 GB</strong> con caricamento a pezzi, progresso e ripresa se la connessione cade: riseleziona lo stesso file e riparte da dove eri.</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-emerald-950/90">
                <li>Foto: limite 10 MB. Con ENIGMA attivo: limite 50 MB per la cifratura sul telefono.</li>
                <li>Consigliato Wi-Fi: un filmato da 2 GB consuma banda e spazio veri.</li>
                <li>Stato onesto: da provare sul telefono; il piano gratuito dello storage può ancora rifiutare file molto grandi finché non passiamo a spazio dedicato.</li>
              </ul>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">💾 {t('dataSpace')}</h3>
              <p className="mt-1 text-sm leading-relaxed">{storageInfo || 'Tocca Aggiorna per vedere lo spazio usato su questo telefono.'}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={refreshStorageInfo} className="rounded-xl border border-cyan-200 px-3 py-3 font-bold text-[#073b4c]">Aggiorna spazio</button>
                <button type="button" onClick={clearSignalsCache} className="rounded-xl border border-red-200 bg-red-50 px-3 py-3 font-bold text-red-800">Svuota cache</button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={signalsPrefs.downloadPhotos} onClick={() => updateSignalsPref('downloadPhotos', !signalsPrefs.downloadPhotos)} className="rounded-xl border border-slate-200 px-3 py-3 text-left text-sm font-bold">Foto automatiche<span className="block text-xs text-slate-500">{signalsPrefs.downloadPhotos ? 'Accese' : 'Spente, risparmi dati'}</span></button>
                <button type="button" aria-pressed={signalsPrefs.downloadVideos} onClick={() => updateSignalsPref('downloadVideos', !signalsPrefs.downloadVideos)} className="rounded-xl border border-slate-200 px-3 py-3 text-left text-sm font-bold">Video automatici<span className="block text-xs text-slate-500">{signalsPrefs.downloadVideos ? 'Accesi' : 'Spenti, risparmi dati'}</span></button>
              </div>
              <p className="mt-2 text-xs text-slate-500">Uso rete: stimato dallo spazio sul telefono qui sopra. Svuotare la cache non cancella messaggi, foto sul server o account.</p>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">📱 {t('devices')}</h3>
              <p className="mt-1 text-sm leading-relaxed">Questo telefono: {isInstalled ? 'app installata' : 'browser'} · notifiche {pushSubscriptionReady ? 'attive' : 'da completare'}.</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Su un altro telefono apri signals.riverspend.com ed entra con lo stesso account; poi attiva le notifiche anche lì. Gli account ospite non si trasferiscono da soli.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={installApp} className="rounded-xl bg-amber-300 px-3 py-3 font-bold text-slate-950">📲 Installa app</button>
                <button type="button" onClick={shareSignalsApp} className="rounded-xl border border-cyan-200 px-3 py-3 font-bold text-[#073b4c]">↗ Condividi app</button>
              </div>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">🌍 {t('language')}</h3>
              <p className="mt-1 text-xs text-slate-500">{t('languageNote')}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">{RS_LANGUAGES.map(([v,l]) => <button key={v} type="button" onClick={() => { setRsLanguage(v); rsSetLanguage(v); updateSignalsPref('language', v); if (!RS_ACTIVE_LANGUAGES.includes(v)) setNotice(t('comingSoon') + ': ' + l); }} className={'rounded-xl border px-2 py-3 text-xs font-bold ' + (rsLanguage === v ? 'border-cyan-500 bg-cyan-100' : 'border-slate-200')}>{l}{RS_ACTIVE_LANGUAGES.includes(v) ? '' : ' · ' + t('comingSoon')}</button>)}</div>
            </section>


            <section className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-cyan-50 p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">💎 {t('subscriptions')}</h3>
              <p className="mt-1 text-xs text-slate-600">Stato attuale onesto: piano gratuito attivo. Prezzi Argento, Oro e Diamante non ancora decisi: in arrivo, nessun pagamento finto.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">{[['🥉 Bronzo','Gratis · attivo'],['🥈 Argento','In arrivo'],['🥇 Oro','In arrivo'],['💎 Diamante','In arrivo']].map(([n,v]) => <div key={n} className="rounded-xl bg-white/80 p-3 text-sm font-bold">{n}<span className="block text-xs font-semibold text-slate-500">{v}</span></div>)}</div>
              <Link href="/river-ai" className="mt-3 block rounded-xl bg-[#073b4c] px-4 py-3 text-center font-bold text-white">Apri River e i suoi piani</Link>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">🔐 {t('accountSecurity')}</h3>
              <ul className="mt-2 space-y-2 text-sm leading-relaxed">
                <li><strong>Account attivo:</strong> {activeAccountLabel}</li>
                <li><strong>Email:</strong> {user.email || 'nessuna, account ospite su questo telefono'}</li>
                <li><strong>Avvisi di sicurezza:</strong> controlla sempre nome esatto e account attivo; nomi simili sono persone diverse.</li>
                <li><strong>Sessione:</strong> questo telefono · notifiche {pushSubscriptionReady ? 'attive' : 'da completare'} · {isInstalled ? 'app installata' : 'browser'}.</li>
                <li><strong>Cambio numero:</strong> non applicabile, SpaceSignals non usa il numero di telefono. Login unico RiverSpend in arrivo per unire gli account.</li>
              </ul>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">🛰️ Liste del Fiume</h3>
              <p className="mt-1 text-xs text-slate-500">Preferiti, archiviati, silenziati e bloccati locali su questo telefono. Il blocco locale nasconde il contatto dalle tue liste; il blocco server completo è in arrivo.</p>
              <div className="mt-3 space-y-2">{profiles.slice(0,12).map(person => <div key={person.id} className="rounded-xl border border-slate-100 p-3"><div className="truncate text-sm font-bold">{person.display_name || 'Membro RiverSpend'}</div><div className="mt-2 grid grid-cols-4 gap-1">{[['favorites','⭐'],['archived','🗄️'],['muted','🔕'],['blocked','🚫']].map(([key,icon]) => <button key={key} type="button" aria-pressed={(signalsPrefs[key] || []).includes(person.id)} onClick={() => togglePrefList(key, person.id)} className={'rounded-lg border px-1 py-2 text-sm ' + ((signalsPrefs[key] || []).includes(person.id) ? 'border-cyan-400 bg-cyan-100' : 'border-slate-200')}>{icon}</button>)}</div></div>)}{!profiles.length && <p className="text-sm text-slate-500">Nessun contatto caricato ancora.</p>}</div>
              <p className="mt-2 text-xs text-slate-500">⭐ preferiti · 🗄️ archiviati · 🔕 silenziati · 🚫 bloccati locali. Messaggi effimeri: in arrivo, non ancora attivi.</p>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">🎨 Aspetto spaziale River</h3>
              <p className="mt-1 text-xs text-slate-500">Tema chat e colori si scelgono in Chat qui sopra. Icona app: installa SpaceSignals dal pulsante Dispositivi; l’icona è quella ufficiale RiverSpend.</p>
              <div className="mt-3 grid grid-cols-3 gap-2">{[['fiume-chiaro','🌊 Fiume'],['laguna','🪐 Laguna'],['notte','🌌 Notte']].map(([v,l]) => <button key={v} type="button" onClick={() => updateSignalsPref('chatTheme', v)} className={'rounded-xl border px-2 py-3 text-xs font-bold ' + (signalsPrefs.chatTheme === v ? 'border-cyan-500 bg-cyan-100' : 'border-slate-200')}>{l}</button>)}</div>
              <button type="button" onClick={exportActiveChat} className="mt-3 w-full rounded-xl border border-cyan-200 px-4 py-3 font-bold text-[#073b4c]">⬇️ Esporta copia personale della chat aperta</button>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">📅 Eventi nel Fiume</h3>
              <p className="mt-1 text-xs text-slate-500">Eventi personali salvati su questo telefono. Gli EventDay RiverSpend si vedono in RSPC e nello Shop quando sono pubblicati.</p>
              <input value={eventTitle} onChange={e => setEventTitle(e.target.value)} placeholder="Titolo evento" className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" />
              <input type="date" value={eventDate} onChange={e => setEventDate(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" />
              <button type="button" onClick={addLocalEvent} className="mt-2 w-full rounded-xl bg-[#087e8b] px-4 py-3 font-bold text-white">Aggiungi evento</button>
              <div className="mt-3 space-y-2">{(signalsPrefs.events || []).map(ev => <div key={ev.id} className="flex items-center gap-2 rounded-xl bg-cyan-50 p-3 text-sm"><span className="min-w-0 flex-1"><strong className="block truncate">{ev.title}</strong><span className="text-xs text-slate-500">{ev.date}</span></span><button type="button" onClick={() => updateSignalsPref('events', (signalsPrefs.events || []).filter(item => item.id !== ev.id))} className="rounded-lg border border-red-200 bg-white px-2 py-1 text-xs font-bold text-red-700">Elimina</button></div>)}</div>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">🎼 Suonerie SpaceSignals</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Suonerie originali SpaceSignals by RiverSpend, generate in app senza file esterni. Tocca una suoneria per ascoltarla e sceglierla; resta salvata su questo telefono.</p>
              {[['toneCalls','📞 Chiamate audio'],['toneVideoCalls','🎥 Videochiamate'],['toneMessages','💬 Messaggi'],['toneGroups','👥 Gruppi']].map(([key,label]) => <div key={key} className="mt-4"><div className="text-xs font-bold uppercase tracking-wider text-slate-400">{label} · {signalsRingtoneById(signalsPrefs[key]).icon} {signalsRingtoneById(signalsPrefs[key]).label}</div><div className="mt-1 grid grid-cols-2 gap-2">{SIGNALS_RINGTONES.map(ringtone => <button key={key + ringtone.id} type="button" aria-pressed={signalsPrefs[key] === ringtone.id} onClick={() => { updateSignalsPref(key, ringtone.id); playSignalsSound(ringtone.id); }} className={'rounded-xl border px-3 py-2 text-left text-xs font-bold ' + (signalsPrefs[key] === ringtone.id ? 'border-amber-400 bg-amber-100 text-amber-950' : 'border-slate-200 bg-white text-slate-600')}><span className="block text-sm">{ringtone.icon} {ringtone.label}{signalsPrefs[key] === ringtone.id ? ' ✓' : ''}</span><span className="block font-semibold text-slate-500">{ringtone.desc} · ▶️ ascolta</span></button>)}</div></div>)}
              <div className="mt-4">
                <label htmlFor="signals-ring-volume" className="text-xs font-bold uppercase tracking-wider text-slate-400">🔊 Volume suoneria · {signalsPrefs.ringVolume ?? 80}%</label>
                <input id="signals-ring-volume" type="range" min="0" max="100" step="5" value={signalsPrefs.ringVolume ?? 80} onChange={e => updateSignalsPref('ringVolume', Number(e.target.value))} onMouseUp={() => playSignalsSound(signalsPrefs.toneCalls)} onTouchEnd={() => playSignalsSound(signalsPrefs.toneCalls)} className="mt-2 w-full accent-amber-500" />
                <p className="text-xs text-slate-500">Vale per squillo, tono di attesa e anteprime in app. A telefono bloccato o in silenzioso decide anche il sistema del telefono.</p>
              </div>
              <div className="mt-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">📳 Modello di vibrazione chiamate</div>
                <div className="mt-1 grid grid-cols-2 gap-2">{SIGNALS_VIBRATION_PATTERNS.map(item => <button key={item.id} type="button" aria-pressed={signalsPrefs.vibrationPattern === item.id} onClick={() => { updateSignalsPref('vibrationPattern', item.id); try { if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(item.pattern); } catch {} }} className={'rounded-xl border px-3 py-2 text-left text-xs font-bold ' + (signalsPrefs.vibrationPattern === item.id ? 'border-amber-400 bg-amber-100 text-amber-950' : 'border-slate-200 bg-white text-slate-600')}>{item.icon} {item.label}{signalsPrefs.vibrationPattern === item.id ? ' ✓' : ''}<span className="block font-semibold text-slate-500">Tocca per provare</span></button>)}</div>
              </div>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">🌐 Ecosistema RiverSpend</h3>
              <p className="mt-1 text-xs text-slate-500">Le nostre app, un unico Fiume: niente Facebook o Instagram collegati.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <a href="https://scrollchat.riverspend.com" className="rounded-xl bg-cyan-50 px-3 py-3 text-center font-bold text-[#073b4c]">📱 ScrollChat</a>
                <Link href="/river-ai" className="rounded-xl bg-cyan-50 px-3 py-3 text-center font-bold text-[#073b4c]">🤖 River</Link>
                <Link href="/" className="rounded-xl bg-cyan-50 px-3 py-3 text-center font-bold text-[#073b4c]">🛍️ RiverSpendShop</Link>
                <button type="button" onClick={() => shareText('SpaceSignals RiverSpend', 'Entra in SpaceSignals, il messaggero di RiverSpend', 'https://signals.riverspend.com')} className="rounded-xl bg-amber-300 px-3 py-3 font-black text-slate-950">✉️ {t('invite')}</button>
              </div>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">♿ Accessibilità</h3>
              <div className="mt-3 grid grid-cols-1 gap-2">
                {[['highContrast','Contrasto alto'],['largeText','Testo grande nelle impostazioni'],['reduceMotion','Animazioni ridotte']].map(([key,label]) => <button key={key} type="button" aria-pressed={!!signalsPrefs[key]} onClick={() => updateSignalsPref(key, !signalsPrefs[key])} className="rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-bold">{label}<span className="block text-xs font-semibold text-slate-500">{signalsPrefs[key] ? 'Acceso' : 'Spento'} su questo telefono</span></button>)}
              </div>
              <p className="mt-2 text-xs text-slate-500">Per il testo dei messaggi usa anche Dimensione testo in Chat.</p>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-white p-4 shadow-sm">
              <h3 className="font-black text-[#073b4c]">🛟 Assistenza e informazioni</h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link href="/tutela" className="rounded-xl border border-cyan-200 px-3 py-3 text-center font-bold text-[#073b4c]">Aiuto e assistenza</Link>
                <button type="button" onClick={() => setNotice('SpaceSignals by RiverSpend: messaggi, chiamate, foto e gruppi nel tuo Fiume. Versione web installabile.')} className="rounded-xl border border-cyan-200 px-3 py-3 font-bold text-[#073b4c]">Info su SpaceSignals</button>
                <button type="button" onClick={() => shareText('Feedback SpaceSignals', 'Feedback per SpaceSignals RiverSpend: ', 'https://signals.riverspend.com')} className="rounded-xl border border-cyan-200 px-3 py-3 font-bold text-[#073b4c]">Invia feedback</button>
                <button type="button" onClick={() => shareText('SpaceSignals RiverSpend', 'Entra in SpaceSignals, il messaggero di RiverSpend', 'https://signals.riverspend.com')} className="rounded-xl bg-amber-300 px-3 py-3 font-black text-slate-950">{t('invite')}</button>
              </div>
            </section>

            <button type="button" onClick={signOutSignals} className="w-full rounded-2xl border border-red-300 bg-red-50 px-4 py-4 font-black text-red-800">🚪 Esci da SpaceSignals su questo telefono</button>
            <p className="pb-2 text-center text-xs text-slate-400">SpaceSignals by RiverSpend · il tuo Fiume, le tue conversazioni</p>
          </div>
        </section>
      </div>}

      {avatarDialogOpen && user && <div className="fixed inset-0 z-[140] grid place-items-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-avatar-title">
        <section className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-cyan-300/60 bg-[#071f31] text-white shadow-2xl">
          <header className="flex shrink-0 items-center justify-between border-b border-cyan-200/20 px-5 py-4"><div><h2 id="signals-avatar-title" className="text-lg font-black">Il mio ologramma</h2><p className="text-xs text-cyan-100/70">La tua identità visiva in SpaceSignals</p></div><button type="button" onClick={() => setAvatarDialogOpen(false)} aria-label="Chiudi" className="text-2xl">×</button></header>
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-y-contain touch-pan-y p-5">
            <div><div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Scegli un avatar</div><div className="grid grid-cols-5 gap-2 sm:grid-cols-6">{['🌊','🦊','🐺','🦁','🐉','🦅','🤖','👩‍🚀','🧑‍🚀','🧙','🦋','🐬','😀','😎','🥰','😇','🤩','🥳','🤠','🤓','😈','👻','💀','👽','🧑‍🎤','👨‍🚀','👩‍🚀','🧑‍🎨','🧔','👩‍🦰','🐯','🐼','🐸','🦄','🐙','🦈','🦜','🦉','🌟','🔥','💎','❤️','💜','🌹','🌻','🍀','⚽','🎧','🚀','🏎️','🎮','🛡️','⚡','🌈','🪷','🐠','🦖','🐻','🐰','🐱'].map(icon => <button key={icon} type="button" onClick={() => { setMyAppearance(v => ({ ...v, avatar_kind: 'preset', avatar_preset: icon, avatar_path: null })); setAvatarFile(null); }} aria-pressed={myAppearance.avatar_kind === 'preset' && myAppearance.avatar_preset === icon} className={'grid min-h-12 touch-manipulation place-items-center rounded-xl border text-3xl active:scale-95 ' + (myAppearance.avatar_kind === 'preset' && myAppearance.avatar_preset === icon ? 'border-cyan-300 bg-cyan-300/20 ring-2 ring-cyan-300/40' : 'border-white/15 bg-white/5')}>{icon}</button>)}</div></div>
            <label className="block cursor-pointer touch-manipulation rounded-xl border border-dashed border-cyan-200/40 bg-white/5 p-3 text-sm active:bg-white/10"><span className="font-semibold">📷 Usa una tua foto</span><span className="mt-1 block text-xs text-cyan-100/70">JPG, PNG o WebP · massimo 5 MB</span><input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full text-xs" onChange={e => { const file = e.target.files?.[0] || null; setAvatarFile(file); if (file) setMyAppearance(v => ({ ...v, avatar_kind: 'photo' })); }} /></label>
            {avatarFile && <p className="text-xs text-cyan-100">Foto selezionata: {avatarFile.name}</p>}
            <div><div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Colore del tuo raggio</div><div className="grid grid-cols-4 gap-2">{[{id:'red',label:'Rosso',color:'#ef4444'},{id:'blue',label:'Blu',color:'#3b82f6'},{id:'green',label:'Verde',color:'#22c55e'},{id:'yellow',label:'Giallo',color:'#facc15'}].map(item => <button key={item.id} type="button" onClick={() => setMyAppearance(v => ({ ...v, beam_color: item.id }))} className={'rounded-xl border px-2 py-2 text-xs font-bold ' + (myAppearance.beam_color === item.id ? 'border-white bg-white/15' : 'border-white/15 bg-white/5')}><span className="mx-auto mb-1 block h-4 w-4 rounded-full" style={{background:item.color,boxShadow:'0 0 12px '+item.color}} />{item.label}</button>)}</div></div>
            <button type="button" disabled={appearanceBusy} onClick={saveSignalsAppearance} className="w-full rounded-xl bg-cyan-300 px-4 py-3 font-black text-[#052638] disabled:opacity-50">{appearanceBusy ? 'Salvataggio…' : 'Salva il mio aspetto'}</button>
          </div>
        </section>
      </div>}
      {incomingCall && <div className="fixed inset-0 z-[130] grid place-items-center bg-gradient-to-b from-[#041d28] via-[#073b4c] to-[#087e8b] p-4" role="dialog" aria-modal="true" aria-labelledby="signals-incoming-call-title">
        <section className="w-full max-w-sm rounded-3xl border border-teal-200/60 bg-white/95 p-6 text-center shadow-2xl">
          <div className="relative mx-auto grid h-28 w-28 place-items-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-teal-300/50" aria-hidden="true" />
            <span className="absolute inset-3 animate-pulse rounded-full bg-cyan-200/70" aria-hidden="true" />
            <span className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-cyan-300 via-emerald-300 to-amber-300 text-4xl font-black text-[#073b4c] shadow">{(incomingCall.callerName || 'R').trim().charAt(0).toUpperCase()}</span>
          </div>
          <h2 id="signals-incoming-call-title" className="mt-4 text-2xl font-black text-[#073b4c]">{incomingCall.callerName}</h2>
          <p className="mt-1 text-base font-semibold text-slate-600">{incomingCall.kind === 'video' ? '🎥 Videochiamata SpaceSignals' : '📞 Chiamata SpaceSignals'} in arrivo…</p>
          <p className="mt-1 text-xs text-slate-500">Squillo originale SpaceSignals by RiverSpend</p>
          {ringAudioBlocked && <button type="button" onClick={() => { unlockSignalsAudio().then(ok => { if (ok) startCallRingtone('incoming', incomingCall.kind); }); }} className="mt-4 w-full rounded-xl bg-amber-300 px-4 py-3 font-black text-slate-950">🔔 Tocca per attivare il suono dello squillo</button>}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button type="button" onClick={rejectIncomingCall} className="rounded-2xl bg-red-600 px-4 py-4 text-lg font-black text-white shadow">✕ {t('decline')}</button>
            <button type="button" onClick={acceptIncomingCall} className="rounded-2xl bg-emerald-600 px-4 py-4 text-lg font-black text-white shadow">✓ {t('answer')}</button>
          </div>
        </section>
      </div>}
      {groupMeetingOpen && activeConversation?.conversation_type === 'group' && <SignalsGroupMeeting conversationId={activeConversation.id} title={activeConversation.group_name || 'Meeting SpaceSignals'} onClose={() => setGroupMeetingOpen(false)} />}
      {callInfo && <div className={callCompact ? 'fixed bottom-3 right-3 z-[125] flex w-[min(94vw,360px)] flex-col overflow-hidden rounded-2xl border border-cyan-300/40 bg-[#041d28] p-2 text-white shadow-2xl' : 'fixed inset-0 z-[125] flex flex-col items-center justify-center overflow-y-auto bg-[#041d28] p-3 text-white'} role="dialog" aria-modal="false" aria-label={callInfo.kind === 'video' ? 'Videochiamata SpaceSignals' : 'Chiamata audio SpaceSignals'}>
        <div className="mb-2 flex w-full items-center justify-between gap-2 text-center">
          <div className="min-w-0 flex-1 text-left"><div className="truncate text-sm font-bold">{profiles.find(profile => profile.id === callInfo.peerId)?.display_name || 'Contatto RiverSpend'}</div>
          <div className="mt-1 text-xs text-teal-200">{callStatus === 'outgoing' ? 'Chiamata in uscita…' : callStatus === 'connecting' ? 'Collegamento…' : callStatus === 'connected' ? 'Connesso' : callStatus === 'reconnecting' ? 'Riconnessione…' : callStatus === 'failed' ? 'Connessione non riuscita' : 'Chiamata in corso'}</div></div>
          <button type="button" onClick={() => setCallCompact(value => !value)} className="shrink-0 rounded-lg bg-white/15 px-3 py-2 text-xs font-bold">{callCompact ? 'Espandi' : 'Apri chat'}</button>
        </div>
        {callInfo.kind === 'video' ? <div className={'relative flex w-full items-center justify-center overflow-hidden rounded-2xl bg-black ' + (callCompact ? 'h-40' : 'max-h-[65dvh] max-w-3xl')}>
          <video ref={remoteVideoRef} autoPlay playsInline className={callCompact ? 'h-40 w-full object-contain' : 'max-h-[65dvh] w-full object-contain'} />
          <video ref={localVideoRef} autoPlay muted playsInline className="absolute bottom-2 right-2 max-h-20 w-16 rounded-lg border border-white/50 bg-slate-900 object-cover shadow-xl" />
        </div> : <div className={callCompact ? 'flex h-12 items-center justify-center rounded-xl bg-teal-900 text-2xl' : 'grid h-32 w-full max-w-xs place-items-center rounded-full bg-teal-900 text-7xl'}>🌊<audio ref={remoteAudioRef} autoPlay /></div>}
        {callError && <p role="alert" className="mt-3 max-w-lg rounded-xl bg-red-950 px-3 py-2 text-center text-xs text-red-100">{callError}</p>}
        <div className={'mt-2 flex flex-wrap items-center justify-center gap-2 ' + (callCompact ? 'text-xs' : 'mt-4')}>
          <button type="button" onClick={toggleCallMicrophone} className="rounded-full bg-slate-700 px-3 py-2 text-xs font-bold">{micMuted ? '🎙️ Attiva microfono' : '🔇 Silenzia'}</button>
          {callInfo.kind === 'video' && <button type="button" onClick={toggleCallCamera} className="rounded-full bg-slate-700 px-3 py-2 text-xs font-bold">{cameraOff ? '📷 Attiva video' : '🚫 Spegni video'}</button>}
          <button type="button" onClick={() => stopActiveCall(true)} className="rounded-full bg-red-600 px-4 py-2 text-xs font-black">☎ Termina</button>
        </div>
      </div>}
      {statusEditorOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-3">
        <section className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-y-auto rounded-2xl bg-slate-950 text-white shadow-2xl">
          <header className="sticky top-0 z-10 flex items-center justify-between bg-slate-950 p-4"><div><h2 className="text-lg font-bold">Modifica stato</h2><p className="text-xs text-slate-400">Prepara i contenuti prima di pubblicare</p></div><button type="button" onClick={() => setStatusEditorOpen(false)} className="rounded-full px-3 py-1 text-2xl">×</button></header>
          {statusFiles.length > 0 && <div className="flex items-center justify-center gap-3 p-3">
            <button type="button" disabled={statusActiveIndex<=0} onClick={() => setStatusActiveIndex(i=>Math.max(0,i-1))} className="rounded-full bg-slate-800 px-3 py-2">‹</button>
            <div className="relative flex h-[min(48dvh,420px)] min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-black">
              {statusFiles[statusActiveIndex]?.type.startsWith('video/') ? <video key={statusActiveIndex} src={URL.createObjectURL(statusFiles[statusActiveIndex])} controls playsInline className="max-h-full max-w-full" /> : <img src={URL.createObjectURL(statusFiles[statusActiveIndex])} alt="Anteprima stato" style={{transform:'rotate('+statusRotation+'deg)'}} className="max-h-full max-w-full object-contain" />}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full touch-none" onPointerDown={e=>{if(!statusDrawActive)return;e.currentTarget.setPointerCapture(e.pointerId);const r=e.currentTarget.getBoundingClientRect();setStatusDrawStrokes(st=>[...st,{color:statusDrawColor,points:[{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}]}]);}} onPointerMove={e=>{if(!statusDrawActive||!(e.buttons&1))return;const r=e.currentTarget.getBoundingClientRect();setStatusDrawStrokes(st=>{if(!st.length)return st;const copy=[...st],last=copy[copy.length-1];copy[copy.length-1]={...last,points:[...last.points,{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}]};return copy;});}} onPointerUp={()=>setStatusDrawActive(false)}>{statusDrawStrokes.map((stroke,i)=><polyline key={i} points={stroke.points.map(p=>(p.x*100)+','+(p.y*100)).join(' ')} fill="none" stroke={stroke.color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>)}</svg>
              {(statusOverlayText || statusOverlayEmoji) && <div className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 text-center text-2xl font-black text-white [text-shadow:0_2px_8px_#000]">{statusOverlayEmoji} {statusOverlayText}</div>}
            </div>
            <button type="button" disabled={statusActiveIndex>=statusFiles.length-1} onClick={() => setStatusActiveIndex(i=>Math.min(statusFiles.length-1,i+1))} className="rounded-full bg-slate-800 px-3 py-2">›</button>
          </div>}
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>setStatusRotation(v=>(v+90)%360)} className="rounded-lg bg-slate-800 px-3 py-2 text-sm">↻ Ruota</button><button type="button" onClick={()=>setStatusCropMode(v=>v==='original'?'square':v==='square'?'portrait':'original')} className="rounded-lg bg-slate-800 px-3 py-2 text-sm">✂️ Ritaglio: {statusCropMode==='original'?'libero':statusCropMode==='square'?'quadrato':'verticale'}</button><button type="button" onClick={()=>setStatusDrawActive(v=>!v)} className={'rounded-lg px-3 py-2 text-sm '+(statusDrawActive?'bg-amber-400 text-slate-950':'bg-slate-800')}>🖌️ {statusDrawActive?'Disegno attivo':'Matita'}</button><button type="button" onClick={()=>setStatusDrawStrokes([])} className="rounded-lg bg-slate-800 px-3 py-2 text-sm">Cancella disegno</button><button type="button" onClick={()=>setStatusOverlayEmoji(v=>v?'':'❤️')} className="rounded-lg bg-slate-800 px-3 py-2 text-sm">😀 Emoji</button><button type="button" onClick={()=>setStatusOverlayText(v=>v?'':'Il mio stato')} className="rounded-lg bg-slate-800 px-3 py-2 text-sm">✏️ Testo</button></div>
            <input value={statusOverlayText} onChange={e=>setStatusOverlayText(e.target.value)} placeholder="Scrivi un titolo da sovrapporre…" className="w-full rounded-lg bg-slate-800 px-3 py-3 text-sm text-white"/>
            <div className="flex flex-wrap gap-2">{['❤️','😂','🔥','😍','👏','🌊','⭐','🎉','👍','🥰'].map(emoji=><button key={emoji} type="button" onClick={()=>setStatusOverlayEmoji(v=>v===emoji?'':emoji)} className={'rounded-lg px-3 py-2 text-xl '+(statusOverlayEmoji===emoji?'bg-teal-700':'bg-slate-800')}>{emoji}</button>)}</div>
            <label className="block text-sm font-bold">Chi può vedere il tuo stato?</label>
            <select value={statusAudienceMode} onChange={e=>setStatusAudienceMode(e.target.value)} className="w-full rounded-lg bg-slate-800 px-3 py-3 text-sm text-white"><option value="everyone">Tutti</option><option value="contacts">I miei contatti (chat dirette)</option><option value="except">Tutti tranne…</option><option value="selected">Condividi solo con…</option></select>
            {(statusAudienceMode==='except'||statusAudienceMode==='selected') && <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl bg-slate-900 p-2">{profiles.map(person=><label key={person.id} className="flex items-center gap-2 p-2 text-sm"><input type="checkbox" checked={statusAudienceIds.includes(person.id)} onChange={e=>setStatusAudienceIds(ids=>e.target.checked?[...ids,person.id]:ids.filter(id=>id!==person.id))}/>{person.display_name||'Contatto'}</label>)}</div>}
            <textarea value={statusCaption} onChange={e=>setStatusCaption(e.target.value)} placeholder="Aggiungi una didascalia…" rows={2} className="w-full rounded-lg bg-slate-800 px-3 py-3 text-sm text-white"/>
            <div className="flex justify-end gap-2"><button type="button" onClick={()=>setStatusEditorOpen(false)} className="rounded-lg px-4 py-3 text-sm">Indietro</button><button type="button" disabled={statusBusy || (statusAudienceMode==='selected'&&!statusAudienceIds.length)} onClick={publishStatus} className="rounded-lg bg-teal-600 px-5 py-3 text-sm font-bold disabled:opacity-40">{statusBusy?'Pubblicazione…':'Condividi stato'}</button></div>
          </div>
        </section>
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
      {user && <div className="fixed bottom-20 right-4 z-30 flex flex-col items-end gap-2">
        {assistantOpen && lifetimeUnlocked && <section className="flex max-h-[70dvh] w-[min(92vw,360px)] flex-col overflow-hidden rounded-2xl border border-amber-300/70 bg-white shadow-2xl">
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
        </section>}
        <button type="button" onClick={() => { if (requireLifetimeUnlock('RiverSSAI dentro Signals')) setAssistantOpen(v => !v); }} aria-label="Apri Nova · RiverSSAI" title={lifetimeUnlocked ? 'Nova · RiverSSAI' : 'Nova · RiverSSAI · Premium'} className="grid h-12 w-12 place-items-center rounded-full border-2 border-amber-300 bg-[#073b4c] text-2xl text-white shadow-xl">{lifetimeUnlocked ? '🤖' : '🔒'}</button>
      </div>}
      {groupManageOpen && lifetimeUnlocked && activeConversation?.conversation_type === 'group' && <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/70 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-group-manage-title">
        <section className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-teal-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-[#073b4c] px-4 py-3 text-white"><h2 id="signals-group-manage-title" className="font-bold">Gestisci {activeConversation.group_name || 'gruppo'}</h2><button type="button" onClick={() => setGroupManageOpen(false)} aria-label="Chiudi" className="text-2xl">×</button></header>
          <div className="overflow-y-auto p-4 space-y-3">
            <div className="rounded-2xl bg-teal-50 p-3 text-sm text-teal-950">
              <div className="font-black">{signalsGroupCategory(activeConversation.group_category).icon} Gruppo {signalsGroupCategory(activeConversation.group_category).label} · membri attivi {groupManageMembers.length}</div>
              {activeConversation.group_description && <p className="mt-1 text-xs leading-relaxed">{activeConversation.group_description}</p>}
              <p className="mt-2 text-xs leading-relaxed">Chat gruppo con messaggi, foto, video, file, gift e traduttore. Solo account veri con nome: niente ospiti anonimi. ENIGMA resta per chat private; nei gruppi non viene dichiarato attivo finché non esiste cifratura multi-dispositivo verificata.</p>
              <p className="mt-2 text-xs leading-relaxed"><b>Conferenza audio/video:</b> pulsante 🎥 nella chat. Motore LiveKit predisposto ma non ancora attivo sul server: finché non viene collegato, l'app lo dichiara e non promette grandi conferenze senza server dedicato.</p>
            </div>
            {(groupManageMembers.find(m => m.user_id === user?.id)?.member_role === 'owner' || groupManageMembers.find(m => m.user_id === user?.id)?.member_role === 'admin') && <section className="space-y-3 rounded-2xl border border-cyan-200 bg-cyan-50 p-3">
              <h3 className="text-sm font-black text-[#073b4c]">🔗 Invito link e QR</h3>
              <p className="text-xs leading-relaxed text-slate-700">Crea un invito valido 7 giorni, massimo 20 ingressi. Chi lo apre deve entrare con account vero RiverSpend. Il QR viene generato sul telefono, senza mandare il link a servizi esterni.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={groupInviteBusy} onClick={createGroupInvite} className="rounded-xl bg-[#073b4c] px-4 py-3 text-sm font-black text-white disabled:opacity-40">{groupInviteBusy ? 'Creazione…' : 'Crea invito link/QR'}</button>
                <button type="button" disabled={groupInviteBusy} onClick={revokeGroupInvites} className="rounded-xl border border-red-300 bg-white px-4 py-3 text-sm font-black text-red-700 disabled:opacity-40">Revoca inviti</button>
              </div>
              {groupInviteQr && <img src={groupInviteQr} alt="QR invito gruppo SpaceSignals" className="mx-auto h-52 w-52 rounded-2xl border border-cyan-200 bg-white p-2" />}
              {groupInviteLink && <div className="space-y-2">
                <p className="break-all rounded-xl bg-white p-3 text-xs text-slate-700">{groupInviteLink}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => shareText('Invito gruppo SpaceSignals', 'Entra nel gruppo ' + (activeConversation.group_name || 'SpaceSignals') + ' con il tuo account vero RiverSpend.', groupInviteLink)} className="rounded-xl bg-amber-300 px-3 py-3 text-sm font-black text-slate-950">↗ Condividi invito</button>
                  <button type="button" onClick={() => shareText('Invito gruppo SpaceSignals', groupInviteLink, groupInviteLink)} className="rounded-xl border border-cyan-300 bg-white px-3 py-3 text-sm font-black text-[#073b4c]">Copia link</button>
                </div>
              </div>}
              {groupInviteStatus && <p role="status" className="text-xs font-semibold text-teal-900">{groupInviteStatus}</p>}
            </section>}
            {groupManageBusy && <div className="text-sm text-slate-500">Aggiornamento…</div>}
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
      {groupDialogOpen && lifetimeUnlocked && <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/70 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-group-title">
        <section className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-teal-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-[#073b4c] px-4 py-3 text-white"><h2 id="signals-group-title" className="font-bold">Crea gruppo SpaceSignals</h2><button type="button" onClick={() => setGroupDialogOpen(false)} aria-label="Chiudi" className="text-2xl">×</button></header>
          <div className="space-y-3 overflow-y-auto p-4">
            <div>
              <div className="mb-2 text-xs font-black uppercase tracking-wider text-teal-800">Che gruppo vuoi creare?</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SIGNALS_GROUP_CATEGORIES.map(category => <button key={category.id} type="button" onClick={() => { setGroupCategory(category.id); setGroupDescription(category.description); }} aria-pressed={groupCategory === category.id} className={'rounded-2xl border px-3 py-3 text-left ' + (groupCategory === category.id ? 'border-teal-700 bg-teal-50 ring-2 ring-teal-200' : 'border-slate-200 bg-white')}>
                  <span className="block text-2xl">{category.icon}</span>
                  <span className="block text-sm font-black text-[#073b4c]">{category.label}</span>
                  <span className="block text-[11px] leading-snug text-slate-500">{category.hint}</span>
                </button>)}
              </div>
            </div>
            <input value={groupNameDraft} onChange={e => setGroupNameDraft(e.target.value)} maxLength={80} placeholder={'Nome gruppo ' + signalsGroupCategory(groupCategory).label + ' (max 80 caratteri)'} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <textarea value={groupDescription} onChange={e => setGroupDescription(e.target.value)} maxLength={280} rows={3} placeholder="Descrizione e regole del gruppo (facoltativa)" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <div className="rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
              <b>Solo utenti veri:</b> creatore e membri devono avere account email RiverSpend e nome visibile. Niente ospiti anonimi nuovi. Dopo la creazione, da <b>Gestisci gruppo</b> puoi nominare admin, creare invito link/QR revocabile e avviare conferenza audio/video 🎥.
              <span className="mt-1 block">Conferenze grandi richiedono server LiveKit attivo: è predisposto ma non ancora collegato, quindi SpaceSignals non le promette finché non sono provate.</span>
            </div>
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
            <p className="text-xs text-slate-500">La ricerca mostra solo profili con nome visibile, fino a 100 risultati per volta. Il server ricontrolla che siano account email veri prima di aggiungerli.</p>
          </div>
          <footer className="flex justify-end gap-2 border-t border-slate-100 p-3"><button type="button" onClick={() => setGroupDialogOpen(false)} className="rounded-xl border px-3 py-2 text-sm">Annulla</button><button type="button" disabled={busy || !groupNameDraft.trim() || !groupSelectedIds.length} onClick={createSignalsGroup} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{busy ? 'Creazione…' : signalsGroupCategory(groupCategory).icon + ' Crea gruppo ' + signalsGroupCategory(groupCategory).label}</button></footer>
        </section>
      </div>}
      {false && upgradeOpen && user && <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-upgrade-title">
        <section className="w-full max-w-md rounded-3xl border border-amber-300 bg-white p-6 shadow-2xl">
          <div className="text-4xl">🌊</div>
          <h2 id="signals-upgrade-title" className="mt-2 text-2xl font-black text-[#073b4c]">Signals Premium · per sempre</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">Il piano gratuito resta sempre disponibile: chat private uno-a-uno, testo, foto e video.</p>
          <div className="mt-4 rounded-2xl bg-amber-50 p-4">
            <div className="text-3xl font-black text-amber-950">2 € <span className="text-sm font-semibold">una volta sola</span></div>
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
          <button type="button" disabled={upgradeBusy || entitlementLoading || !paymentsAvailable} onClick={beginLifetimePurchase} className="mt-4 w-full rounded-xl bg-[#073b4c] px-4 py-3 font-black text-white disabled:opacity-50">{upgradeBusy ? 'Apro il pagamento…' : !paymentsAvailable ? 'Pagamento non ancora disponibile' : 'Sblocca Signals per 2 € con PayPal'}</button>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-slate-500">Licenza associata al tuo account RiverSpend, non al telefono. L’accesso Premium si attiva solo dopo la conferma del pagamento.</p>
          <button type="button" onClick={() => setUpgradeOpen(false)} className="mt-3 w-full py-2 text-sm font-semibold text-slate-500">Continua con Signals gratis</button>
        </section>
      </div>}
      <footer className="hidden shrink-0 flex-wrap items-center justify-center gap-4 py-2 text-xs text-slate-500 md:flex"><span>SpaceSignals · RiverSpend · Comunicazioni private</span><button type="button" onClick={() => window.dispatchEvent(new Event("riverspend:open-cookie-settings"))} className="underline underline-offset-2">Privacy e cookie</button><Link href="/" className="underline underline-offset-2">Torna al sito RiverSpend</Link></footer>
    </main>
  </>;
}
