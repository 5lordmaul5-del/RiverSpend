// SpaceSignals production entrypoint; keep this route enabled on main.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import SignalsFieldTools from '../components/SignalsFieldTools';
import SignalsArea51 from '../components/SignalsArea51';
import SignalsGroupMeeting from '../components/SignalsGroupMeeting';
import { ensureEnigmaDevice, encryptEnigmaText, decryptEnigmaText, encryptEnigmaFile, decryptEnigmaFile, isEnigmaCiphertext, isEnigmaConsentActive } from '../lib/signals-enigma';
import { isFreeSignalsMessage } from '../lib/signals-entitlements';


const SIGNALS_CHAT_THEMES = [
  { id: 'night', label: 'Blu notte', background: '#101b35', header: '#0b1428', accent: '#2563eb', ink: '#e8efff' },
  { id: 'black', label: 'Nero profondo', background: '#101216', header: '#090b0f', accent: '#475569', ink: '#f1f5f9' },
  { id: 'ocean', label: 'Blu oceano', background: '#082c43', header: '#062337', accent: '#0891b2', ink: '#e0f7ff' },
  { id: 'sky', label: 'Azzurro spaziale', background: '#16415b', header: '#10334a', accent: '#0284c7', ink: '#effaff' },
  { id: 'galaxy', label: 'Viola galassia', background: '#251b3e', header: '#1b1430', accent: '#7c3aed', ink: '#f5efff' },
  { id: 'petrol', label: 'Verde petrolio', background: '#103b3b', header: '#0b2d2e', accent: '#0f766e', ink: '#e6fffb' }
];
const SIGNALS_DOODLE_PATTERN = 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'180\' height=\'180\' viewBox=\'0 0 180 180\'%3E%3Cg fill=\'none\' stroke=\'%23dbeafe\' stroke-opacity=\'.10\' stroke-width=\'1.5\'%3E%3Cpath d=\'M24 28l5 10 11 2-8 7 2 11-10-6-10 6 2-11-8-7 11-2zM125 20c12-8 24 8 12 17-8 7-20-2-12-17zM46 111c12-12 27 6 13 16-10 8-23-4-13-16zM116 112l18 0m-9-9v18M20 150c8-12 18-12 26 0m-13-12v24M145 70c-10-8-19 4-9 12l9 8 9-8c10-8 1-20-9-12z\'/%3E%3Ccircle cx=\'88\' cy=\'74\' r=\'12\'/%3E%3Cpath d=\'M82 74h12m-6-6v12M70 154l8-8 8 8-8 8z\'/%3E%3C/g%3E%3C/svg%3E")';

export default function SpaceSignals() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);
  useEffect(() => {
    if (!authReady) return;
    const timer = setTimeout(() => setSplashVisible(false), 1800);
    return () => clearTimeout(timer);
  }, [authReady]);
  const [email, setEmail] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
  const [chatTheme, setChatTheme] = useState('night');
  const [chatPattern, setChatPattern] = useState(true);
  const [chatThemeReady, setChatThemeReady] = useState(false);
  const selectedChatTheme = SIGNALS_CHAT_THEMES.find(theme => theme.id === chatTheme) || SIGNALS_CHAT_THEMES[0];
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('riverspend:signals-chat-theme');
      const savedPattern = window.localStorage.getItem('riverspend:signals-chat-pattern');
      if (SIGNALS_CHAT_THEMES.some(theme => theme.id === saved)) setChatTheme(saved);
      if (savedPattern === 'off') setChatPattern(false);
    } catch { /* Storage may be unavailable in private browsing. */ }
    finally { setChatThemeReady(true); }
  }, []);
  useEffect(() => {
    if (!chatThemeReady) return;
    try {
      window.localStorage.setItem('riverspend:signals-chat-theme', chatTheme);
      window.localStorage.setItem('riverspend:signals-chat-pattern', chatPattern ? 'on' : 'off');
    } catch { /* Theme remains active for this session. */ }
  }, [chatTheme, chatPattern, chatThemeReady]);
  const [myAppearance, setMyAppearance] = useState({ avatar_kind: 'preset', avatar_preset: '🌊', avatar_path: null, beam_color: 'cyan' });
  const [avatarFile, setAvatarFile] = useState(null);
  const [appearanceBusy, setAppearanceBusy] = useState(false);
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
  const [messageActionId, setMessageActionId] = useState('');
  const [messageEditId, setMessageEditId] = useState('');
  const [messageEditDraft, setMessageEditDraft] = useState('');
  const [beamSignal, setBeamSignal] = useState(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const typingChannelRef = useRef(null);
  const typingTimerRef = useRef(null);
  const typingSendTimerRef = useRef(null);
  const lastTypingSentRef = useRef(0);
  const [active, setActive] = useState('');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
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
  const [mediaDownloadUrls, setMediaDownloadUrls] = useState({});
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
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantActionIndex, setAssistantActionIndex] = useState(-1);
  const [assistantDraft, setAssistantDraft] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantRuntimeStatus, setAssistantRuntimeStatus] = useState('unknown');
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
  const upgradeReturnHandledRef = useRef('');
  const recorderRef = useRef(null);
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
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
      shell.style.height = `${height}px`;
      shell.style.top = `${offsetTop}px`;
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
    window.visualViewport?.addEventListener('scroll', keepAppAtVisibleTop);
    shell.addEventListener('focusin', onFieldFocus);
    return () => {
      window.removeEventListener('resize', keepAppAtVisibleTop);
      window.visualViewport?.removeEventListener('resize', keepAppAtVisibleTop);
      window.visualViewport?.removeEventListener('scroll', keepAppAtVisibleTop);
      shell.removeEventListener('focusin', onFieldFocus);
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, []);

  const mediaUrlsRef = useRef({});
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
        icon: '/icons/space-signals-app.svg',
        badge: '/icons/space-signals-app.svg',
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
      const response = await fetch('/api/signals/push/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ kind, id })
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
              icon: '/icons/space-signals-app.svg',
              badge: '/icons/space-signals-app.svg',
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
    if (!lifetimeUnlocked) { setStatuses([]); return; }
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
    const { data: appearanceRows, error: appearanceError } = await supabase.from('rs_signals_profile_appearance').select('user_id,avatar_kind,avatar_preset,avatar_path,beam_color').in('user_id', ids);
    if (appearanceError) throw appearanceError;
    const appearances = await Promise.all((appearanceRows || []).map(async item => {
      let avatarUrl = '';
      if (item.avatar_kind === 'photo' && item.avatar_path) {
        const { data: signed } = await supabase.storage.from('signals-avatars').createSignedUrl(item.avatar_path, 3600);
        avatarUrl = signed?.signedUrl || '';
      }
      return [item.user_id, { ...item, avatarUrl }];
    }));
    const byUser = Object.fromEntries(appearances);
    setProfiles(rows.map(row => ({ ...row, appearance: byUser[row.id] || null })));
    setMyAppearance(byUser[uid] || { avatar_kind: 'preset', avatar_preset: '🌊', avatar_path: null, beam_color: 'cyan' });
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

  const loadMessages = useCallback(async (conversationId) => {
    if (!conversationId) return setMessages([]);
    const { data, error: e } = await supabase.from('rs_chat_messages')
      .select('id,conversation_id,sender_id,body,created_at,read_at,message_type,attachment_path,attachment_name,attachment_mime,attachment_size,metadata,edited_at,deleted_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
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
    const downloadMedia = {};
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
      if (message.attachment_path) {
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
              downloadMedia[message.id] = media[message.id];
              row.attachment_name = result.meta.name; row.attachment_mime = result.meta.mime;
            } catch { row.displayBody = '🔒 Allegato ENIGMA: impossibile decifrare su questo dispositivo.'; }
          } else {
            media[message.id] = signed.signedUrl;
            const { data: downloadSigned, error: downloadError } = await supabase.storage.from('signals-private-media').createSignedUrl(message.attachment_path, 3600, { download: message.attachment_name || true });
            if (!downloadError && downloadSigned?.signedUrl) downloadMedia[message.id] = downloadSigned.signedUrl;
          }
        }
      }
      return row;
    }));
    const nextMediaValues = Object.values(media);
    Object.values(mediaUrlsRef.current).forEach(url => {
      if (typeof url === 'string' && url.startsWith('blob:') && !nextMediaValues.includes(url)) URL.revokeObjectURL(url);
    });
    mediaUrlsRef.current = media;
    setMessages(decoded); setMediaUrls(media); setMediaDownloadUrls(downloadMedia);
  }, [user, otherId, refreshUnreadCounts]);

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

  async function sendSignalsMagicLink(event) {
    event?.preventDefault?.();
    const address = email.trim();
    if (!address) { setError('Inserisci il tuo indirizzo email per ricevere il link di accesso.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const redirectTo = new URL('/riverspace-signals?auth_return=1', window.location.origin).toString();
      const { error: signInError } = await supabase.auth.signInWithOtp({
        email: address,
        options: { emailRedirectTo: redirectTo, shouldCreateUser: true }
      });
      if (signInError) throw signInError;
      setOtpSent(true);
      setNotice('Link di accesso inviato. Apri l’email su questo dispositivo e tocca il pulsante per entrare in SpaceSignals.');
    } catch (signInError) {
      setError(signInError?.message || 'Non è stato possibile inviare il link. Riprova.');
    } finally { setBusy(false); }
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
        // No automatic guest account: use the secure email magic-link flow.
        if (!alive || authEventReceived) return;
        setAuthReady(true);
      } catch (sessionError) {
        if (!alive || authEventReceived) return;
        setError('Impossibile verificare la sessione: ' + (sessionError?.message || 'Riprova.'));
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
    if (!user || !lifetimeUnlocked) {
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
    loadMessages(active).catch(e => setError(e.message || 'Non riesco a caricare i messaggi.'));
    const channel = supabase.channel('signals-messages-' + active)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rs_chat_messages', filter: 'conversation_id=eq.' + active }, payload => {
        if (payload.eventType === 'INSERT' && payload.new?.id) setBeamSignal({ id: payload.new.id, senderId: payload.new.sender_id });
        loadMessages(active).catch(e => setError(e.message));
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
    const container = messagesContainerRef.current;
    if (!container) return;

    // Keep the scroll inside the message pane; the app header and contact
    // controls must never move with the conversation.
    let frame = 0;
    const scrollToLatest = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        container.scrollTop = container.scrollHeight;
      });
    };

    // Observe the actual message list, including every newly inserted
    // message. The container itself has a fixed height, so observing only
    // its first child misses later messages and incoming content.
    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(scrollToLatest)
      : null;
    resizeObserver?.observe(container);
    Array.from(container.children).forEach(child => resizeObserver?.observe(child));

    // React may insert a new message without changing the first child's
    // dimensions. MutationObserver catches that case immediately.
    const mutationObserver = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(scrollToLatest)
      : null;
    mutationObserver?.observe(container, { childList: true, subtree: true, characterData: true });

    scrollToLatest();
    container.addEventListener('load', scrollToLatest, true);
    const viewport = typeof window !== 'undefined' ? window.visualViewport : null;
    viewport?.addEventListener('resize', scrollToLatest);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      container.removeEventListener('load', scrollToLatest, true);
      viewport?.removeEventListener('resize', scrollToLatest);
    };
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
        if (msg.conversation_id === active) { loadMessages(active).catch(e => setError(e.message)); return; }
        refreshUnreadCounts(user.id);
        setIncomingToast('Nuovo messaggio ricevuto');
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          navigator.serviceWorker?.ready.then(registration => registration.showNotification('SpaceSignals', {
            body: 'Hai ricevuto un nuovo messaggio',
            icon: '/icons/space-signals-app.svg',
            badge: '/icons/space-signals-app.svg',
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
    if (!requireLifetimeUnlock('Chat di gruppo')) return;
    if (!user || !groupNameDraft.trim() || !groupSelectedIds.length || busy) return;
    setBusy(true); setError('');
    try {
      const { data, error: groupError } = await supabase.rpc('signals_create_group', { p_name: groupNameDraft.trim(), p_member_ids: groupSelectedIds });
      if (groupError) throw groupError;
      await loadConversations(user.id);
      setActive(data);
      setNotice('Gruppo creato con ' + (groupSelectedIds.length + 1) + ' membri.');
      setGroupDialogOpen(false); setGroupNameDraft(''); setGroupMemberSearch(''); setGroupSelectedIds([]);
    } catch (e) { setError('Creazione gruppo non riuscita: ' + (e.message || 'errore')); }
    finally { setBusy(false); }
  }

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

  async function saveSignalsMessageEdit(messageId) {
    const body = messageEditDraft.trim();
    if (!body || body.length > 4000) { setError('Il messaggio deve contenere da 1 a 4000 caratteri.'); return; }
    const { data, error: editError } = await supabase.rpc('signals_edit_own_message', { p_message_id: messageId, p_body: body });
    if (editError || data !== true) { setError(editError?.message || 'Modifica non riuscita: puoi modificare solo i tuoi messaggi di testo.'); return; }
    setMessageEditId(''); setMessageEditDraft(''); setMessageActionId('');
    await loadMessages(active); setNotice('Messaggio modificato.');
  }

  async function recallSignalsMessage(messageId) {
    if (!window.confirm('Richiamare questo messaggio per tutti i partecipanti?')) return;
    const targetMessage = messages.find(item => item.id === messageId);
    const { data, error: recallError } = await supabase.rpc('signals_recall_own_message', { p_message_id: messageId });
    if (recallError || data !== true) { setError(recallError?.message || 'Non è stato possibile richiamare il messaggio.'); return; }
    let cleanupWarning = '';
    if (targetMessage?.attachment_path) {
      const { error: storageError } = await supabase.storage.from('signals-private-media').remove([targetMessage.attachment_path]);
      if (storageError) cleanupWarning = ' Il messaggio è stato richiamato, ma l’allegato non è stato eliminato dal deposito: ' + storageError.message;
    }
    setMessageActionId(''); setMessageEditId(''); setMessageEditDraft('');
    await loadMessages(active); setNotice('Messaggio richiamato per tutti.' + cleanupWarning);
  }

  async function sendMessage(e) {
    e.preventDefault();
    const body = draft.trim(), file = attachment, conversationId = active, conversation = activeConversation;
    if ((!body && !file) || !conversationId || !user || busy) return;
    const messageType = !file ? 'text' : file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : file.type.startsWith('audio/') ? 'audio' : 'file';
    if (file && ((messageType === 'image' && file.size > 10 * 1024 * 1024) || (messageType === 'video' && file.size > 50 * 1024 * 1024))) {
      setError(messageType === 'image' ? 'Foto troppo grande: limite Signals 10 MB per immagine.' : 'Video troppo grande: limite Signals 50 MB per video.'); return;
    }
    if (file && !['image','video'].includes(messageType) && !lifetimeUnlocked) { setError('Nel piano gratuito sono consentite solo foto e video.'); openLifetimeUpgrade('Allegati avanzati'); return; }
    if (!lifetimeUnlocked && !isFreeSignalsMessage({ conversationType: conversation?.conversation_type || 'direct', messageType, metadata: { enigma: enigmaActive } })) { setError('Questa funzione è riservata a Signals Premium.'); openLifetimeUpgrade('Questo tipo di messaggio'); return; }
    setBusy(true); setUploading(Boolean(file)); setError('');
    let storedBody = body || (messageType === 'image' ? 'Immagine' : 'Video messaggio'), uploadFile = file;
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
        const { error: uploadError } = await supabase.storage.from('signals-private-media').upload(attachmentPath, uploadFile, { contentType: uploadFile.type || 'application/octet-stream', upsert: false });
        if (uploadError) throw uploadError;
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
      void dispatchSignalsPush('message', messageId);
      setBeamSignal({ id: messageId, senderId: user.id });
      setDraft(''); setAttachment(null);
      await Promise.all([loadMessages(conversationId), loadConversations(user.id)]);
    } catch (sendError) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from('signals-private-media').remove([uploadedPath]);
        if (cleanupError) console.warn('Signals orphan media cleanup:', cleanupError.message);
      }
      setError('Invio non riuscito. Testo e allegato restano nel composer: ' + (sendError?.message || 'errore'));
    } finally { setBusy(false); setUploading(false); }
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
      else { void dispatchSignalsPush('message', messageId); await loadMessages(active); }
    }, err => { setBusy(false); setError(err.message || 'Posizione non disponibile.'); }, { enableHighAccuracy: true, timeout: 12000 });
  }

  async function sendSticker(sticker) {
    if (!requireLifetimeUnlock('Sticker')) return;
    if (!active || !user || busy) return;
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

  useEffect(() => {
    if (!assistantOpen || !user) return;
    let alive = true;
    setAssistantRuntimeStatus('checking');
    void (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) throw new Error('Sessione non attiva');
        const response = await fetch('/api/river-ai/signals-ready', {
          method: 'GET',
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store'
        });
        const status = await response.json().catch(() => ({}));
        if (alive) setAssistantRuntimeStatus(status.ok === true ? 'ready' : 'unavailable');
      } catch {
        if (alive) setAssistantRuntimeStatus('unavailable');
      }
    })();
    return () => { alive = false; };
  }, [assistantOpen, user]);

  async function sendAssistantMessage(e) {
    e?.preventDefault?.();
    // Nova remains free during the tester phase; no lifetime entitlement gate.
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

  return <>
    <Head>
      <title>SpaceSignals</title>
      <meta name="description" content="Messaggi privati SpaceSignals" />
      <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
      <meta name="theme-color" content="#0b141a" />
      <link rel="icon" href="/icons/space-signals-app.svg" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/icons/space-signals-app.svg" />
    </Head>
    {installPanelOpen && !isInstalled && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-install-title">
      <section className="w-full max-w-sm rounded-3xl border border-amber-300/70 bg-white p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-teal-50"><img src="/icons/space-signals-app.svg" alt="SpaceSignals" className="h-full w-full object-contain" /></div>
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
    <SignalsArea51 open={area51Open && lifetimeUnlocked} onClose={() => setArea51Open(false)} onOpenFieldTools={(tab) => { if (requireLifetimeUnlock('Strumenti avanzati')) { setFieldToolsTab(tab); setFieldToolsOpen(true); } }} onOpenEnigma={() => { if (requireLifetimeUnlock('ENIGMA')) setNotice(active ? 'ENIGMA è disponibile nella barra di sicurezza della conversazione aperta.' : 'Apri una conversazione per attivare ENIGMA con il consenso di entrambi.'); }} />
    <SignalsFieldTools open={fieldToolsOpen && lifetimeUnlocked} onClose={() => setFieldToolsOpen(false)} initialTab={fieldToolsTab} canTalk={Boolean(user && active && lifetimeUnlocked)} onVoiceReady={(file) => {
      setAttachment(file);
      setAttachMenuOpen(false);
      setNotice('Messaggio PTT pronto nella conversazione. Puoi ascoltarlo e premere Invia.');
    }} />
    {(!authReady || splashVisible) && <div role="status" aria-live="polite" aria-label="Caricamento SpaceSignals" className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#0b141a] text-white">
      <div className="relative mb-7 grid h-32 w-32 place-items-center">
        <div className="absolute inset-0 rounded-[2rem] border border-cyan-300/30 shadow-[0_0_55px_rgba(34,211,238,0.18)]" />
        <div className="absolute inset-2 animate-pulse rounded-[1.65rem] bg-cyan-400/10" />
        <img src="/icons/space-signals-app.svg" alt="Logo SpaceSignals" className="relative h-28 w-28 rounded-3xl object-contain drop-shadow-[0_0_22px_rgba(34,211,238,0.28)]" />
      </div>
      <div className="text-2xl font-black tracking-[0.16em]">SpaceSignals</div>
      <div className="mt-2 text-xs font-medium tracking-[0.22em] text-cyan-100/65">BY RIVERSPEND</div>
      <div className="mt-8 h-1 w-28 overflow-hidden rounded-full bg-white/10"><div className="h-full w-1/2 animate-pulse rounded-full bg-cyan-300" /></div>
    </div>}
    <main ref={appShellRef} translate="no" className="signals-whatsapp-theme fixed inset-x-0 top-0 z-0 flex flex-col overflow-hidden overscroll-none text-[#e9edef]" style={{ height: "100dvh", left: 0, right: 0, backgroundColor: selectedChatTheme.background }}>
      <header className="shrink-0 px-3 py-3 text-white shadow md:px-4 md:py-3" style={{ backgroundColor: selectedChatTheme.header }}>
        <div className="relative flex min-w-0 items-center justify-between gap-2">
          <div className="min-w-0 flex-1"><div className="truncate text-2xl font-bold tracking-tight text-[#f1f3f4]">SpaceSignals</div></div>
          <button type="button" onClick={() => setMoreMenuOpen(v => !v)} aria-label="Apri le opzioni SpaceSignals" aria-expanded={moreMenuOpen} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-200/50 bg-white/10 text-2xl font-bold text-white shadow-sm hover:bg-white/20">⋮</button>
          {moreMenuOpen && <nav aria-label="Opzioni SpaceSignals" className="absolute right-12 top-12 z-[60] max-h-[75dvh] w-[min(88vw,320px)] overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1 text-sm text-slate-800 shadow-2xl">
            <div className="border-b border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wide text-slate-600">Sfondi della chat</span>
                <button type="button" onClick={() => setChatPattern(value => !value)} aria-pressed={chatPattern} className="rounded-full border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700">{chatPattern ? 'Disegni ON' : 'Disegni OFF'}</button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SIGNALS_CHAT_THEMES.map(theme => <button key={theme.id} type="button" onClick={() => setChatTheme(theme.id)} aria-label={'Sfondo ' + theme.label} aria-pressed={chatTheme === theme.id} className={'flex min-w-0 flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-bold ' + (chatTheme === theme.id ? 'border-cyan-600 bg-cyan-50 text-cyan-900' : 'border-slate-200 bg-white text-slate-700')}>
                  <span className="h-8 w-full rounded-lg border border-black/10" style={{ backgroundColor: theme.background, backgroundImage: chatPattern ? SIGNALS_DOODLE_PATTERN : 'none', backgroundSize: '48px 48px' }} />
                  <span className="w-full truncate">{theme.label}</span>
                </button>)}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">La scelta si salva automaticamente su questo dispositivo.</p>
            </div>
            {activeConversation?.conversation_type === 'group' && <button type="button" onClick={() => { setMoreMenuOpen(false); openGroupManagement(); }} className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left font-semibold hover:bg-teal-50"><span className="text-lg">⚙️</span><span>Gestisci gruppo</span></button>}
            {[
              ['🎨','Sfondi, colori e avatar','__APPEARANCE__'],['👥','Crea gruppo','__CREATE_GROUP__'],['📱','Collega un dispositivo','Apri Signals sul secondo dispositivo e completa il collegamento ENIGMA.'],['🛟','Centro assistenza','Centro assistenza SpaceSignals in preparazione.'],['✉️','Invia un feedback','Feedback SpaceSignals: funzione di invio da collegare.'],['🛡️','Info sulla privacy','ENIGMA è beta e richiede il consenso di entrambi.'],['🚩','Segnalazioni persone e canali','Le segnalazioni richiedono ancora un flusso dedicato.'],['ℹ️','Info App','SpaceSignals · RiverSpend']
            ].map(([icon,label,detail]) => <button key={label} type="button" onClick={async () => { setMoreMenuOpen(false); if (label === 'Aspetto e avatar') setAvatarDialogOpen(true); else if (label === 'Crea gruppo') { if (!requireLifetimeUnlock('Chat di gruppo')) return; setGroupNameDraft(''); setGroupMemberSearch(''); setGroupSelectedIds([]); setGroupDialogOpen(true); } else if (label === 'Collega un dispositivo') { if (!requireLifetimeUnlock('Collegamento dispositivi ENIGMA')) return; setNotice(detail); } else setNotice(detail); }} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-teal-50"><span className="text-lg">{icon}</span><span>{label}{['Crea gruppo','Collega un dispositivo'].includes(label) && !lifetimeUnlocked ? ' 🔒' : ''}</span></button>)}
            <button type="button" onClick={() => { setMoreMenuOpen(false); setMoneyAction('send'); if (!active) setNotice('Apri una conversazione per inviare o richiedere denaro.'); }} className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-left font-semibold text-emerald-900 hover:bg-emerald-50">💸 Invia / richiedi denaro</button>
            <button type="button" onClick={() => { setMoreMenuOpen(false); if (requireLifetimeUnlock('AREA51')) setArea51Open(true); }} className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-left font-semibold text-emerald-900 hover:bg-emerald-50">🚨 AREA51 · TOP SECRET{lifetimeUnlocked ? '' : ' 🔒'}</button>
          </nav>}

          <button type="button" onClick={() => setSignalsMenuOpen(v => !v)} aria-label="Apri il menu SpaceSignals" aria-expanded={signalsMenuOpen} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-200/50 bg-white/10 text-2xl font-bold text-white shadow-sm hover:bg-white/20">☰</button>
          {signalsMenuOpen && <nav aria-label="Menu SpaceSignals" className="absolute right-0 top-12 z-50 grid w-[min(88vw,340px)] grid-cols-2 gap-2 rounded-2xl border border-cyan-200/30 bg-[#06283b] p-3 text-sm text-white shadow-2xl">
            {user && !pushSubscriptionReady && <button type="button" onClick={() => { enableSignalsNotifications(); setSignalsMenuOpen(false); }} className="col-span-2 rounded-xl border border-red-200/40 bg-red-950/40 px-3 py-3 text-left font-semibold">🔔 {notificationPermission === 'granted' ? 'Completa gli avvisi' : 'Attiva avvisi'}</button>}
            <button type="button" onClick={() => { if (requireLifetimeUnlock('AREA51')) setArea51Open(true); setSignalsMenuOpen(false); }} className="rounded-xl border border-amber-300/50 bg-[#263b2a] px-3 py-3 text-left font-bold text-amber-100">🚨 AREA51 · TOP SECRET {lifetimeUnlocked ? '' : '🔒'}</button>
              <button type="button" onClick={() => { if (activeConversation?.conversation_type === 'group') setNotice('ENIGMA è disponibile solo nelle chat private.'); else if (lifetimeUnlocked && active) (enigmaActive ? disableEnigma() : enableEnigma()); else if (!active) setNotice('Apri una chat privata per attivare ENIGMA con il consenso di entrambi.'); else enableEnigma(); setSignalsMenuOpen(false); }} className="rounded-xl border border-amber-300/50 bg-amber-50/10 px-3 py-3 text-left font-semibold text-amber-100">🔐 ENIGMA · {enigmaActive ? 'Disattiva' : lifetimeUnlocked ? 'Attiva' : 'Sblocca'}</button>
            <button type="button" onClick={() => { setMoneyAction('send'); setMoreMenuOpen(false); setSignalsMenuOpen(false); if (!active) setNotice('Apri una conversazione per inviare o richiedere denaro. Le opzioni sono disponibili senza Premium.'); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">💸 Invia / richiedi denaro</button>
            <button type="button" onClick={() => { if (requireLifetimeUnlock('Morse e Walkie')) { setFieldToolsTab('nato'); setFieldToolsOpen(true); } setSignalsMenuOpen(false); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">🔠 Morse · Walkie</button>
            <button type="button" onClick={() => { if (requireLifetimeUnlock('Morse e Walkie')) { setFieldToolsTab('morse'); setFieldToolsOpen(true); } setSignalsMenuOpen(false); }} className="rounded-xl bg-white/10 px-3 py-3 text-left font-semibold">📡 Alfabeto Morse</button>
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

      {!authReady || splashVisible ? null : !user ? <section className="mx-auto mt-12 max-w-md rounded-3xl bg-white p-7 text-center shadow-lg">
        <div className="mb-4 text-5xl">💬</div>
        <h1 className="text-xl font-bold text-[#073b4c]">SpaceSignals</h1>
        <p className="mt-2 text-sm text-slate-600">Accedi in modo sicuro con il link che riceverai via email. Non serve copiare codici.</p>
        <form onSubmit={sendSignalsMagicLink} className="mt-6 space-y-3 text-left">
          <label htmlFor="signals-login-email" className="block text-sm font-semibold text-slate-700">Indirizzo email</label>
          <input id="signals-login-email" type="email" autoComplete="email" required value={email} onChange={event => { setEmail(event.target.value); setOtpSent(false); }} placeholder="nome@esempio.it" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100" />
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#073b4c] px-4 py-3 font-bold text-white disabled:opacity-60">{busy ? 'Invio in corso…' : otpSent ? 'Invia di nuovo il link' : 'Ricevi il link di accesso'}</button>
        </form>
        <p className="mt-3 text-xs text-slate-500">Se non trovi l’email, controlla anche la cartella Spam.</p>
      </section> : <section className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 grid-cols-1 overflow-hidden bg-white shadow-xl md:grid-cols-[320px_1fr] md:rounded-3xl">
        <aside className={`min-h-0 overflow-y-auto border-r border-slate-200 ${active ? 'hidden md:block' : 'block'}`}>
          <div className="border-b border-slate-200 p-4">
            {lifetimeUnlocked ? (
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
            {conversations.filter(c => lifetimeUnlocked || c.conversation_type !== 'group').map(c => {
              const id = c.conversation_type === 'group' ? '' : c.participant_one === user.id ? c.participant_two : c.participant_one;
              const person = profiles.find(p => p.id === id);
              const label = c.conversation_type === 'group' ? (c.group_name || 'Gruppo RiverSpace') : (person?.display_name || 'Membro RiverSpend');
              return <button key={c.id} onClick={() => setActive(c.id)} className={`mb-1 flex w-full items-center gap-3 rounded-xl p-3 text-left ${active === c.id ? 'bg-teal-50 ring-1 ring-teal-200' : 'hover:bg-slate-50'}`}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-100 text-lg">{c.conversation_type === 'group' ? '👥' : '👤'}</span>
                <span className="min-w-0"><span className="block truncate font-semibold">{label}</span><span className="text-xs text-slate-500">{c.conversation_type === 'group' ? 'Gruppo · apri conversazione' : 'Apri conversazione'}</span></span>{(unreadCounts[c.id] || 0) > 0 && <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{unreadCounts[c.id]}</span>}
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
            <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-3 py-1.5">
              <button onClick={() => setActive('')} className="rounded-lg px-1 py-0.5 text-lg md:hidden" aria-label="Torna ai contatti">‹</button>
              <span className="grid h-8 w-8 min-w-8 shrink-0 flex-none place-items-center overflow-hidden rounded-full border-2 border-cyan-300 bg-teal-100 text-lg">{otherProfile?.appearance?.avatar_kind === "photo" && otherProfile?.appearance?.avatarUrl ? <img src={otherProfile.appearance.avatarUrl} alt="Avatar contatto" className="block h-full w-full object-cover" /> : (otherProfile?.appearance?.avatar_preset || "👤")}</span>
              <div><div className="font-bold">{activeConversation?.conversation_type === 'group' ? (activeConversation.group_name || 'Gruppo RiverSpace') : (otherProfile?.display_name || 'Membro RiverSpend')}</div><div className="text-xs text-emerald-400">{activeConversation?.conversation_type === 'group' ? 'Gruppo RiverSpace' : peerTyping ? 'sta scrivendo…' : 'Conversazione privata'}</div></div>
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                {activeConversation?.conversation_type === 'group' ? <button type="button" onClick={() => { if (requireLifetimeUnlock('RiverMeet · videochiamate di gruppo')) setGroupMeetingOpen(true); }} disabled={Boolean(callInfo || incomingCall || groupMeetingOpen)} aria-label="Avvia meeting di gruppo" title="RiverMeet · Videochiamata di gruppo" className="grid h-8 w-8 place-items-center rounded-full bg-cyan-100 text-base text-cyan-900 disabled:opacity-40">👥</button> : <>
                  <button type="button" onClick={() => startCall('audio')} disabled={Boolean(callInfo || incomingCall)} aria-label="Avvia chiamata audio" title="Chiama con audio" className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-base text-emerald-800 disabled:opacity-40">📞</button>
                  <button type="button" onClick={() => startCall('video')} disabled={Boolean(callInfo || incomingCall)} aria-label="Avvia videochiamata" title="Videochiama" className="grid h-8 w-8 place-items-center rounded-full bg-teal-50 text-base text-teal-800 disabled:opacity-40">🎥</button>
                </>}
                <Link href="/karma-zen-relax.html" className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-[#073b4c] px-1.5 py-1 text-[10px] font-semibold text-white"><img src="/images/karma-zen-animated.svg?v=1" alt="" className="h-5 w-5 rounded-full object-cover" />Karma</Link>
                              </div>
            </div>

            {moneyAction && active && <div className="shrink-0 border-b border-amber-200 bg-amber-50 p-3">
              <form onSubmit={sendMoneyIntent} className="mx-auto max-w-xl space-y-2">
                <div className="flex items-center justify-between gap-2"><strong className="text-sm text-amber-950">Pagamenti e denaro</strong><button type="button" onClick={() => setMoneyAction("")} className="rounded-full px-2 text-lg text-slate-500" aria-label="Chiudi">×</button></div>
                <div className="grid grid-cols-2 gap-2">{[['send','💸 Invia denaro'],['request','💰 Richiedi denaro'],['donate','🎁 Fai una donazione'],['receive_donation','🙏 Richiedi donazione']].map(([value,label]) => <button key={value} type="button" onClick={() => setMoneyAction(value)} aria-pressed={moneyAction===value} className={'rounded-xl border px-3 py-2 text-xs font-bold '+(moneyAction===value?'border-teal-700 bg-teal-100 text-teal-950':'border-amber-200 bg-white text-slate-700')}>{label}</button>)}</div>
                <div className="grid grid-cols-[110px_1fr] gap-2"><label className="text-xs font-semibold text-slate-700" htmlFor="signals-money-amount">Importo (€)</label><input id="signals-money-amount" type="number" min="0.01" max="10000" step="0.01" required value={moneyAmount} onChange={e => setMoneyAmount(e.target.value)} placeholder="10.00" className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" /></div>
                <div className="grid grid-cols-[110px_1fr] gap-2"><label className="text-xs font-semibold text-slate-700" htmlFor="signals-money-reason">Causale</label><input id="signals-money-reason" maxLength={120} value={moneyReason} onChange={e => setMoneyReason(e.target.value)} placeholder="Motivo (facoltativo)" className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" /></div>
                <p className="text-[11px] leading-snug text-amber-900">Questa funzione invia una proposta nella chat. Non trasferisce denaro: il pagamento reale sarà attivato solo dopo il collegamento sicuro del gestore.</p>
                <div className="flex justify-end"><button type="submit" disabled={busy || !moneyAmount || Number(String(moneyAmount).replace(",", ".")) <= 0} className="rounded-lg bg-[#087e8b] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{busy ? "Invio…" : "Invia nella chat"}</button></div>
              </form>
            </div>}
            {activeConversation?.conversation_type !== 'group' && <div className="signals-beam-stage signals-beam-compact shrink-0 border-b border-cyan-100 bg-[#061d31] px-2 py-1" aria-label="Collegamento energetico Signals">
              {(() => {
                const selfColor = ({ red: '#ff334f', blue: '#268cff', green: '#35e58c', yellow: '#ffd43b', cyan: '#25eaff' })[myAppearance.beam_color] || '#25eaff';
                const peerColor = ({ red: '#ff334f', blue: '#268cff', green: '#35e58c', yellow: '#ffd43b', cyan: '#25eaff' })[otherProfile?.appearance?.beam_color] || '#25eaff';
                const fromSelf = beamSignal?.senderId === user?.id;
                const beamColor = fromSelf ? selfColor : peerColor;
                const senderName = beamSignal ? (fromSelf ? 'Tu' : (otherProfile?.display_name || 'Contatto')) : 'Pronto';
                const Avatar = ({ appearance, fallback, label }) => <div className="signals-holo-avatar" title={label}>{appearance?.avatar_kind === 'photo' && appearance?.avatarUrl ? <img src={appearance.avatarUrl} alt={label} /> : <span>{appearance?.avatar_preset || fallback}</span>}</div>;
                return <div className="flex items-center gap-2">
                  <div className="flex w-9 shrink-0 flex-col items-center gap-0.5"><Avatar appearance={myAppearance} fallback="🌊" label="Il tuo avatar" /><span className="text-[9px] text-cyan-100">TU</span></div>
                  <div className="signals-energy-orbit-wrap relative flex h-10 min-w-0 flex-1 items-center justify-center">
                    <div className={`signals-energy-orbit ${beamSignal ? (fromSelf ? 'is-forward' : 'is-reverse') : ''}`} style={{ '--beam-color': beamColor }} key={beamSignal?.id || 'idle'} />
                    <span className="relative z-10 rounded-full border border-cyan-200/20 bg-[#0b141a]/95 px-2 py-1 text-[9px] font-semibold tracking-widest text-cyan-100">{beamSignal ? `✦ ${senderName}` : 'SIGNALS BEAM'}</span>
                  </div>
                  <div className="flex w-9 shrink-0 flex-col items-center gap-0.5"><Avatar appearance={otherProfile?.appearance} fallback="✨" label={otherProfile?.display_name || 'Contatto'} /><span className="max-w-12 truncate text-[9px] text-cyan-100">CONTATTO</span></div>
                </div>;
              })()}
            </div>}
            <div ref={messagesContainerRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 md:p-4" style={{ backgroundColor: selectedChatTheme.background, backgroundImage: chatPattern ? SIGNALS_DOODLE_PATTERN : 'none', backgroundSize: '180px 180px' }}>
              {messages.length === 0 && <div className="mx-auto mt-12 max-w-xs text-center text-sm text-slate-400">Questa conversazione è pronta. Invia il tuo primo messaggio 👋</div>}
              {messages.map(m => <div key={m.id} className={`flex ${m.sender_id === user.id ? 'justify-end' : 'justify-start'}`}>
                <div onClick={() => m.sender_id === user.id && !m.deleted_at && setMessageActionId(current => current === m.id ? '' : m.id)} className={`max-w-[85%] cursor-pointer rounded-2xl px-4 py-2 shadow-sm md:max-w-[70%] ${m.sender_id === user.id ? 'rounded-br-sm text-white' : 'rounded-bl-sm bg-white text-slate-800'}`} style={m.sender_id === user.id ? { backgroundColor: selectedChatTheme.accent } : undefined}>
                  {m.metadata?.upload_status === 'uploading' && <div className="mb-2 text-xs opacity-80">⏳ Invio del file in corso…</div>}
                  {m.metadata?.upload_status === 'failed' && <div className="mb-2 text-xs text-red-600">⚠️ Invio del file non riuscito<div className="mt-1"><button type="button" onClick={() => removeFailedAttachmentMessage(m)} className="rounded-lg border border-red-300 px-2 py-1 text-xs font-semibold underline">Rimuovi messaggio non riuscito</button></div></div>}
                  {!m.deleted_at && m.message_type === 'sticker' && <div className="py-2 text-center text-8xl leading-tight">{m.displayBody || m.body}</div>}
                  {!m.deleted_at && m.message_type === 'image' && mediaUrls[m.id] && <a href={mediaUrls[m.id]} target="_blank" rel="noreferrer"><img src={mediaUrls[m.id]} alt={m.attachment_name || 'Immagine condivisa'} className="mb-2 max-h-64 max-w-full rounded-xl object-contain" /></a>}
                  {!m.deleted_at && m.message_type === 'audio' && mediaUrls[m.id] && <audio controls preload="metadata" src={mediaUrls[m.id]} className="mb-2 max-w-full" />}
                  {!m.deleted_at && m.message_type === 'video' && mediaUrls[m.id] && <><video controls playsInline preload="metadata" src={mediaUrls[m.id]} className="mb-2 max-h-64 max-w-full rounded-xl" /><div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-black/10 px-3 py-2"><span className="min-w-0 truncate text-xs opacity-80">{m.attachment_name || 'Video'}</span>{mediaDownloadUrls[m.id] && <a href={mediaDownloadUrls[m.id]} download={m.attachment_name || 'SpaceSignals-video'} className="shrink-0 rounded-lg bg-white/15 px-3 py-2 text-xs font-bold underline" title="Scarica il video alla massima velocità consentita dalla connessione">⚡ Scarica veloce</a>}</div></>}
                  {!m.deleted_at && m.message_type === 'file' && mediaUrls[m.id] && <div className="mb-2 flex items-center gap-2 rounded-lg bg-black/10 px-3 py-2 text-sm"><a href={mediaUrls[m.id]} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate underline">📎 {m.attachment_name || 'Apri documento'}</a>{mediaDownloadUrls[m.id] && <a href={mediaDownloadUrls[m.id]} download={m.attachment_name || 'SpaceSignals-file'} className="shrink-0 rounded-lg bg-white/15 px-2 py-1 text-xs font-bold underline">⚡ Scarica</a>}</div>}
                  {m.deleted_at ? <p className="whitespace-pre-wrap break-words text-sm italic opacity-70">Messaggio eliminato</p> : <p className="whitespace-pre-wrap break-words text-sm">{m.displayBody || m.body}</p>}
                  {m.edited_at && !m.deleted_at && <span className="text-[9px] opacity-70"> · modificato</span>}
                  {m.sender_id === user.id && !m.deleted_at && messageActionId === m.id && <div className="mt-2 border-t border-white/15 pt-2" onClick={e => e.stopPropagation()}>
                    {messageEditId === m.id ? <div className="space-y-2"><textarea value={messageEditDraft} onChange={e => setMessageEditDraft(e.target.value.slice(0,4000))} rows={2} maxLength={4000} className="w-full rounded-lg border border-white/30 bg-black/10 p-2 text-sm text-current" /><div className="flex gap-2"><button type="button" onClick={() => saveSignalsMessageEdit(m.id)} className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-teal-900">Salva</button><button type="button" onClick={() => { setMessageEditId(''); setMessageEditDraft(''); }} className="rounded-lg border border-white/30 px-3 py-1 text-xs">Annulla</button></div></div> : <div className="flex gap-2"><button type="button" onClick={() => { setMessageEditId(m.id); setMessageEditDraft(m.body); }} disabled={m.message_type !== 'text' || m.metadata?.enigma} className="rounded-lg border border-white/30 px-3 py-1 text-xs font-bold disabled:opacity-40">Modifica</button><button type="button" onClick={() => recallSignalsMessage(m.id)} className="rounded-lg border border-rose-200/50 px-3 py-1 text-xs font-bold">Richiama per tutti</button></div>}
                  </div>}
                  <div className={`mt-1 text-right text-[10px] ${m.sender_id === user.id ? 'text-teal-100' : 'text-slate-400'}`}>{new Date(m.created_at).toLocaleString('it-IT', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</div>
                </div>
              </div>)}
            </div>
            <form onSubmit={sendMessage} className="relative flex shrink-0 items-end gap-1.5 border-t border-slate-200 bg-white p-2 md:gap-2 md:p-3">
              <button type="button" onClick={() => { setAttachMenuOpen(v => !v); setEmojiOpen(false); }} className="rounded-xl bg-slate-100 px-2 py-2 text-lg md:px-3 md:py-3 md:text-xl" title="Apri allegati e condivisione" aria-label="Apri menu allegati">📎</button>
              {attachMenuOpen && <div className="absolute bottom-16 left-2 z-20 grid w-[min(310px,calc(100vw-24px))] grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-teal-50">🖼️ <span>Foto e video<input type="file" accept="image/*,video/*" className="hidden" onChange={e => { setAttachment(e.target.files?.[0] || null); setAttachMenuOpen(false); }} /></span></label>
                {lifetimeUnlocked ? <>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl p-3 text-left text-sm hover:bg-teal-50">📄 <span>Documenti<input type="file" accept=".pdf,.txt,.doc,.docx,.xls,.xlsx" className="hidden" onChange={e => { setAttachment(e.target.files?.[0] || null); setAttachMenuOpen(false); }} /></span></label>
                  <button type="button" onClick={() => { setAttachMenuOpen(false); setStickerOpen(true); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎨 Sticker</button>
                  <button type="button" onClick={() => { setAttachMenuOpen(false); sendLocation(); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">📍 Posizione GPS</button>
                  <button type="button" onClick={() => startMediaRecording("audio")} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎙️ Registra vocale</button>
                </> : <button type="button" onClick={() => { setAttachMenuOpen(false); openLifetimeUpgrade('Documenti, sticker, posizione e messaggi vocali'); }} className="rounded-xl bg-amber-50 p-3 text-left text-sm font-semibold text-amber-950">🔒 Altri allegati e strumenti · Premium</button>}
                <button type="button" onClick={() => { setAttachMenuOpen(false); setEmojiOpen(true); }} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">😊 Emoji</button>
                <button type="button" onClick={() => startMediaRecording("video")} className="rounded-xl p-3 text-left text-sm hover:bg-teal-50">🎥 Registra video</button>
              </div>}
              {stickerOpen && lifetimeUnlocked && <div className="absolute bottom-16 left-2 z-20 grid w-[min(320px,calc(100vw-24px))] grid-cols-3 gap-2 rounded-2xl border bg-white p-3 shadow-xl"><div className="col-span-3 flex items-center justify-between text-sm font-semibold"><span>Sticker RiverSpace</span><button type="button" onClick={() => setStickerOpen(false)}>✕</button></div>{['🌊','🐠','🪷','💎','🚀','💚','🌟','🎁','🤗','❤️','🔥','👏','🥳','🦋','🐬'].map((x,i) => <button key={i} type="button" onClick={() => sendSticker(x)} className="grid aspect-square place-items-center rounded-2xl bg-teal-50 text-6xl shadow-sm transition-transform active:scale-105">{x}</button>)}</div>}
              {emojiOpen && <div className="absolute bottom-16 left-3 z-10 grid max-h-72 grid-cols-4 gap-2 overflow-y-auto rounded-2xl border bg-white p-3 shadow-xl sm:grid-cols-5">{['😀','😃','😄','😁','😆','😅','😂','🤣','🥹','😊','😇','🙂','😉','😍','🥰','😘','😋','😎','🤩','🥳','🤗','🤔','🙄','😴','😭','😡','🤯','😱','😌','🤝','🙏','👏','👍','👎','👌','✌️','🤞','💪','👋','❤️','🧡','💛','💚','💙','💜','🖤','🤍','💔','💕','💞','💖','💘','💝','🔥','✨','⭐','🌟','🎉','🎊','🎁','🌈','☀️','🌙','🌊','🪷','🌺','🌸','🌻','🍀','🐠','🐬','🦋','🚀','💎','💬','📍','🎵'].map(x => <button key={x} type="button" onClick={() => addEmoji(x)} className="grid min-h-14 min-w-0 place-items-center rounded-xl p-2 text-4xl leading-none hover:bg-slate-100 active:scale-110">{x}</button>)}</div>}
              {recording && <button type="button" onClick={stopMediaRecording} className="rounded-lg bg-red-100 px-2 py-2 text-xs font-semibold text-red-800">⏹ Ferma {recording === 'video' ? 'video' : 'vocale'}</button>}
              {attachment && <span className="max-w-28 truncate rounded-lg bg-teal-50 px-2 py-2 text-xs text-teal-900">{attachment.name} <button type="button" onClick={() => setAttachment(null)} aria-label="Rimuovi allegato">×</button></span>}
              <textarea value={draft} onChange={e => handleDraftChange(e.target.value)} rows={1} placeholder="Scrivi un messaggio…" className="max-h-24 min-h-10 flex-1 resize-y rounded-xl bg-slate-100 px-3 py-2 text-sm md:max-h-32 md:min-h-12 md:px-4 md:py-3 outline-none focus:ring-2 focus:ring-teal-500" />
              <button disabled={busy || Boolean(recording) || (!draft.trim() && !attachment)} className="rounded-xl bg-[#087e8b] px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-40 md:px-5 md:py-3 md:text-base">{uploading ? 'Carico…' : busy ? '…' : 'Invia'}</button>
            </form>
          </> : <div className="grid flex-1 place-items-center p-8 text-center">
            <div><div className="text-6xl">🌊</div><h2 className="mt-4 text-2xl font-bold text-[#073b4c]">Il tuo spazio, i tuoi segnali</h2><p className="mt-2 max-w-sm text-sm text-slate-500">Scegli una conversazione oppure trova un membro RiverSpend per iniziare a scrivere.</p><Link href="/karma-zen-relax.html" className="mt-5 inline-block rounded-full border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800">🪷 Apri Karma Zen Relax</Link></div>
          </div>}
        </div>
      </section>}

      {avatarDialogOpen && user && <div className="fixed inset-0 z-[140] grid place-items-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-labelledby="signals-avatar-title">
        <section className="w-full max-w-md overflow-hidden rounded-3xl border border-cyan-300/60 bg-[#071f31] text-white shadow-2xl">
          <header className="flex items-center justify-between border-b border-cyan-200/20 px-5 py-4"><div><h2 id="signals-avatar-title" className="text-lg font-black">Il mio ologramma</h2><p className="text-xs text-cyan-100/70">La tua identità visiva in SpaceSignals</p></div><button type="button" onClick={() => setAvatarDialogOpen(false)} aria-label="Chiudi" className="text-2xl">×</button></header>
          <div className="space-y-4 p-5">
            <div>
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Sfondo chat · scegli il tuo tema</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SIGNALS_CHAT_THEMES.map(theme => <button key={theme.id} type="button" onClick={() => setChatTheme(theme.id)} aria-pressed={chatTheme === theme.id} className={'flex min-h-16 items-center gap-2 rounded-xl border p-2 text-left text-xs font-bold ' + (chatTheme === theme.id ? 'border-cyan-200 bg-cyan-200/15' : 'border-white/15 bg-white/5')}>
                  <span className="h-10 w-10 shrink-0 rounded-lg border border-white/20" style={{ backgroundColor: theme.background, backgroundImage: SIGNALS_DOODLE_PATTERN, backgroundSize: '60px 60px' }} />
                  <span>{theme.label}{chatTheme === theme.id ? ' ✓' : ''}</span>
                </button>)}
              </div>
              <p className="mt-2 text-[11px] text-cyan-100/70">Il tema viene salvato su questo dispositivo e resta selezionato quando riapri SpaceSignals.</p>
              <button type="button" onClick={() => setChatPattern(value => !value)} aria-pressed={chatPattern} className="mt-3 flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/5 px-3 py-3 text-left text-sm font-semibold"><span>Disegni decorativi sullo sfondo</span><span className={chatPattern ? 'text-cyan-200' : 'text-slate-300'}>{chatPattern ? 'Attivi ✓' : 'Disattivati'}</span></button>
            </div>
            <div className="border-t border-cyan-200/15 pt-4"><div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Scegli un avatar</div><div className="grid grid-cols-6 gap-2">{['🌊','🦊','🐺','🦁','🐉','🦅','🤖','👩‍🚀','🧑‍🚀','🧙','🦋','🐬'].map(icon => <button key={icon} type="button" onClick={() => { setMyAppearance(v => ({ ...v, avatar_kind: 'preset', avatar_preset: icon })); setAvatarFile(null); }} aria-pressed={myAppearance.avatar_kind === 'preset' && myAppearance.avatar_preset === icon} className={'grid aspect-square place-items-center rounded-xl border text-3xl ' + (myAppearance.avatar_kind === 'preset' && myAppearance.avatar_preset === icon ? 'border-cyan-300 bg-cyan-300/20' : 'border-white/15 bg-white/5')}>{icon}</button>)}</div></div>
            <label className="block rounded-xl border border-dashed border-cyan-200/40 bg-white/5 p-3 text-sm"><span className="font-semibold">📷 Usa una tua foto</span><span className="mt-1 block text-xs text-cyan-100/70">JPG, PNG o WebP · massimo 5 MB</span><input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full text-xs" onChange={e => { const file = e.target.files?.[0] || null; setAvatarFile(file); if (file) setMyAppearance(v => ({ ...v, avatar_kind: 'photo' })); }} /></label>
            {avatarFile && <p className="text-xs text-cyan-100">Foto selezionata: {avatarFile.name}</p>}
            <div><div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-100">Colore del tuo raggio</div><div className="grid grid-cols-4 gap-2">{[{id:'red',label:'Rosso',color:'#ef4444'},{id:'blue',label:'Blu',color:'#3b82f6'},{id:'green',label:'Verde',color:'#22c55e'},{id:'yellow',label:'Giallo',color:'#facc15'}].map(item => <button key={item.id} type="button" onClick={() => setMyAppearance(v => ({ ...v, beam_color: item.id }))} className={'rounded-xl border px-2 py-2 text-xs font-bold ' + (myAppearance.beam_color === item.id ? 'border-white bg-white/15' : 'border-white/15 bg-white/5')}><span className="mx-auto mb-1 block h-4 w-4 rounded-full" style={{background:item.color,boxShadow:'0 0 12px '+item.color}} />{item.label}</button>)}</div></div>
            <button type="button" disabled={appearanceBusy} onClick={saveSignalsAppearance} className="w-full rounded-xl bg-cyan-300 px-4 py-3 font-black text-[#052638] disabled:opacity-50">{appearanceBusy ? 'Salvataggio…' : 'Salva il mio aspetto'}</button>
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
      {user && <div className="fixed bottom-20 right-4 z-30 flex flex-col items-end gap-2">
        {assistantOpen && <section className="flex max-h-[70dvh] w-[min(92vw,360px)] flex-col overflow-hidden rounded-2xl border border-amber-300/70 bg-white shadow-2xl">
          <header className="flex items-center justify-between gap-2 bg-[#073b4c] px-3 py-3 text-white"><div><strong className="text-sm">Nova · RiverSSAI</strong><div className="text-[10px] text-teal-100">{assistantRuntimeStatus === 'checking' ? 'Verifica collegamento Nova…' : assistantRuntimeStatus === 'ready' ? '● Nucleo RiverSSAI raggiungibile' : '○ Nucleo RiverSSAI non raggiungibile'}</div></div><button type="button" onClick={() => setAssistantOpen(false)} aria-label="Chiudi assistente" className="text-2xl">×</button></header>
          <div className="min-h-24 flex-1 space-y-2 overflow-y-auto bg-[#f4fafa] p-3">
            {!assistantMessages.length && <p className="rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-600">Ciao! Sono Nova · RiverSSAI. Posso aiutarti a scrivere, tradurre o riassumere testi e a orientarti in Signals. Non posso amministrare RiverSpend né accedere alle tue chat private.</p>}
            {assistantMessages.map((message, index) => <div key={index} onClick={() => message.role === 'user' && setAssistantActionIndex(current => current === index ? -1 : index)} className={'max-w-[92%] cursor-pointer whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-xs leading-relaxed ' + (message.role === 'user' ? 'ml-auto bg-[#087e8b] text-white' : 'bg-white text-slate-700 shadow-sm')}><div>{message.content}</div>{message.role === 'user' && assistantActionIndex === index && <div className="mt-2 flex gap-2 border-t border-white/20 pt-2" onClick={e => e.stopPropagation()}><button type="button" onClick={() => {setAssistantMessages(current => current.slice(0,index));setAssistantDraft(message.content);setAssistantActionIndex(-1);}} className="rounded-lg border border-white/30 px-2 py-1 text-[10px] font-bold">Correggi e reinvia</button><button type="button" onClick={() => {setAssistantMessages(current => current.slice(0,index));setAssistantActionIndex(-1);}} className="rounded-lg border border-white/30 px-2 py-1 text-[10px]">Rimuovi dalla chat</button></div>}</div>)}
            {assistantBusy && <div className="text-xs text-slate-500">Nova sta preparando la risposta…</div>}
            {assistantError && <div role="alert" className="rounded-lg bg-red-50 p-2 text-xs text-red-800">{assistantError}</div>}
          </div>
          <form onSubmit={sendAssistantMessage} className="flex gap-2 border-t border-slate-200 p-2">
            <input value={assistantDraft} onChange={e => setAssistantDraft(e.target.value)} maxLength={1600} placeholder="Scrivi a Nova · RiverSSAI…" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600" />
            <button type="submit" disabled={assistantBusy || !assistantDraft.trim()} className="rounded-xl bg-[#087e8b] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Invia</button>
          </form>
          <div className="flex items-center justify-between px-3 pb-2 text-[10px] text-slate-500"><span>Versione Base · risposte AI reali se il provider è configurato</span><Link href="/river-ai" className="font-semibold text-teal-800 underline">RiverSSAI 10.0</Link></div>
        </section>}
        <button type="button" onClick={() => setAssistantOpen(v => !v)} aria-label="Apri Nova · RiverSSAI" title="Nova · RiverSSAI" className="grid h-12 w-12 place-items-center rounded-full border-2 border-amber-300 bg-[#073b4c] text-2xl text-white shadow-xl">🤖</button>
      </div>}
      {groupManageOpen && lifetimeUnlocked && activeConversation?.conversation_type === 'group' && <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/70 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-group-manage-title">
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
      {groupDialogOpen && lifetimeUnlocked && <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/70 p-3" role="dialog" aria-modal="true" aria-labelledby="signals-group-title">
        <section className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-teal-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-[#073b4c] px-4 py-3 text-white"><h2 id="signals-group-title" className="font-bold">Crea gruppo RiverSpace</h2><button type="button" onClick={() => setGroupDialogOpen(false)} aria-label="Chiudi" className="text-2xl">×</button></header>
          <div className="space-y-3 overflow-y-auto p-4">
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
          <footer className="flex justify-end gap-2 border-t border-slate-100 p-3"><button type="button" onClick={() => setGroupDialogOpen(false)} className="rounded-xl border px-3 py-2 text-sm">Annulla</button><button type="button" disabled={busy || !groupNameDraft.trim() || !groupSelectedIds.length} onClick={createSignalsGroup} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{busy ? 'Creazione…' : 'Crea gruppo'}</button></footer>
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
