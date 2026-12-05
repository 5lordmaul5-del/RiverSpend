import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { createRiverLiveClient } from '../infra/river-live/src/browser-sdk.mjs';
import { hasFailedMediaTransport, areMediaTransportsConnected } from '../infra/river-live/src/connection-state.mjs';
import { recoverRiverLiveSession } from '../infra/river-live/src/reconnect-session.mjs';
import { createRiverLiveRetryController } from '../infra/river-live/src/reconnect-retry-controller.mjs';

const SDK_URL = 'https://cdn.jsdelivr.net/npm/livekit-client/dist/livekit-client.umd.min.js';

export default function SignalsGroupMeeting({ conversationId, title, onClose }) {
  const [sdkReady, setSdkReady] = useState(false);
  const [riverLiveActive, setRiverLiveActive] = useState(false);
  const [joining, setJoining] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [mediaNotice, setMediaNotice] = useState('');
  const [participants, setParticipants] = useState([]);
  const [canModerate, setCanModerate] = useState(false);
  const [moderatingIdentity, setModeratingIdentity] = useState('');
  const [moderationNotice, setModerationNotice] = useState('');
  const [trackControlKey, setTrackControlKey] = useState('');
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [screenNotice, setScreenNotice] = useState('');
  const roomRef = useRef(null);
  const riverLiveRef = useRef(null);
  const riverLiveStreamRef = useRef(null);
  const riverLivePollRef = useRef(null);
  const riverLiveConsumedRef = useRef(new Set());
  const riverLiveRemoteElementsRef = useRef(new Map());
  const riverLiveAttachRemoteRef = useRef(null);
  const riverLiveReconnectTimerRef = useRef(null);
  const riverLiveRetryControllerRef = useRef(null);
  const riverLiveReconnectAttemptsRef = useRef(0);
  const riverLiveReconnectInProgressRef = useRef(false);
  const riverLiveConnectionUnsubscribeRef = useRef(null);
  const riverLiveAccessTokenRef = useRef(null);
  const persistedRoomRef = useRef(null);
  const mediaRef = useRef(null);
  const localTracksRef = useRef([]);
  const screenTracksRef = useRef([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    if (process.env.NEXT_PUBLIC_RIVERLIVE_MEDIA_ENABLED === 'true' && process.env.NEXT_PUBLIC_RIVERLIVE_SIGNALING_URL) {
      setSdkReady(true);
      return () => { mountedRef.current = false; };
    }
    if (window.LivekitClient) { setSdkReady(true); return () => { mountedRef.current = false; }; }
    let script = document.querySelector('script[data-scrollchat-livekit]');
    const created = !script;
    if (!script) {
      script = document.createElement('script');
      script.src = SDK_URL;
      script.async = true;
      script.dataset.scrollchatLivekit = 'true';
      document.head.appendChild(script);
    }
    const ready = () => setSdkReady(Boolean(window.LivekitClient));
    const failed = () => setError('Motore video non raggiungibile. Controlla la connessione.');
    script.addEventListener('load', ready);
    script.addEventListener('error', failed);
    return () => {
      mountedRef.current = false;
      script?.removeEventListener('load', ready);
      script?.removeEventListener('error', failed);
      if (created && !window.LivekitClient) script?.remove();
    };
  }, []);

  function refreshParticipants(room) {
    const rows = [];
    if (room?.localParticipant) rows.push({ id: room.localParticipant.identity, name: room.localParticipant.name || 'Tu' });
    room?.remoteParticipants?.forEach((p) => rows.push({ id: p.identity, name: p.name || p.identity || 'Partecipante' }));
    setParticipants(rows);
  }

  function attachTrack(track, participant) {
    if (!mediaRef.current) return;
    const element = track.attach();
    element.autoplay = true;
    element.playsInline = true;
    element.className = 'w-full aspect-video rounded-xl bg-black object-contain';
    element.dataset.participant = participant?.identity || 'local';
    mediaRef.current.appendChild(element);
  }

  async function stopScreenShare() {
    const room = roomRef.current;
    const tracks = screenTracksRef.current;
    screenTracksRef.current = [];
    for (const track of tracks) {
      try { await room?.localParticipant?.unpublishTrack(track); } catch {}
      try { track.stop(); track.detach().forEach((node) => node.remove()); } catch {}
    }
    setScreenSharing(false);
  }

  async function startScreenShare() {
    if (riverLiveActive) {
      setScreenNotice('La condivisione schermo RiverLive non è ancora abilitata. Il meeting audio-video resta disponibile.');
      return;
    }
    if (!roomRef.current || screenSharing) return;
    setScreenNotice('');
    const sdk = window.LivekitClient;
    if (!navigator.mediaDevices?.getDisplayMedia || !sdk?.createLocalScreenTracks) {
      setScreenNotice('La condivisione schermo non è supportata da questo browser o dispositivo. Prova da un browser desktop aggiornato.');
      return;
    }
    try {
      const tracks = await sdk.createLocalScreenTracks({ audio: false });
      if (!tracks.length) throw new Error('Nessuna sorgente schermo selezionata.');
      screenTracksRef.current = tracks;
      for (const track of tracks) {
        await roomRef.current.localParticipant.publishTrack(track);
        attachTrack(track, roomRef.current.localParticipant);
        if (track.mediaStreamTrack) track.mediaStreamTrack.onended = () => { void stopScreenShare(); };
      }
      setScreenSharing(true);
    } catch (e) {
      await stopScreenShare();
      setScreenNotice(e?.name === 'NotAllowedError' ? 'Condivisione annullata o autorizzazione negata.' : e?.message || 'Non riesco ad avviare la condivisione schermo.');
    }
  }

  async function toggleScreenShare() {
    if (screenSharing) await stopScreenShare();
    else await startScreenShare();
  }
  async function disposeMediaConnection() {
    await stopScreenShare();
    riverLiveRetryControllerRef.current?.cancel();
    riverLiveRetryControllerRef.current = null;
    if (riverLiveReconnectTimerRef.current) window.clearTimeout(riverLiveReconnectTimerRef.current);
    riverLiveReconnectTimerRef.current = null;
    riverLiveReconnectAttemptsRef.current = 0;
    riverLiveReconnectInProgressRef.current = false;
    riverLiveConnectionUnsubscribeRef.current?.();
    riverLiveConnectionUnsubscribeRef.current = null;
    riverLiveAttachRemoteRef.current = null;
    riverLiveAccessTokenRef.current = null;
    if (riverLivePollRef.current) window.clearInterval(riverLivePollRef.current);
    riverLivePollRef.current = null;
    if (riverLiveStreamRef.current) {
      riverLiveStreamRef.current.getTracks().forEach((track) => { try { track.stop(); } catch {} });
      riverLiveStreamRef.current = null;
    }
    if (riverLiveRef.current) {
      const client = riverLiveRef.current;
      riverLiveRef.current = null;
      try { await client.close(); } catch {}
    }
    for (const [producerId, entry] of riverLiveRemoteElementsRef.current) {
      try { entry.element.pause(); entry.element.srcObject = null; entry.element.remove(); } catch {}
      try { entry.consumer.track?.stop?.(); } catch {}
      try { riverLiveRef.current?.closeRemoteProducer?.(producerId); } catch {}
    }
    riverLiveRemoteElementsRef.current.clear();
    riverLiveConsumedRef.current.clear();
    setRiverLiveActive(false);
    localTracksRef.current.forEach((track) => {
      try { track.stop(); track.detach().forEach((node) => node.remove()); } catch {}
    });
    localTracksRef.current = [];
    const room = roomRef.current;
    roomRef.current = null;
    try { await room?.disconnect(); } catch {}
    if (mediaRef.current) mediaRef.current.replaceChildren();
    setParticipants([]);
    setConnected(false);
    setMicOn(false);
    setCameraOn(false);
  }

  async function leave({ notifyServer = false } = {}) {
    await disposeMediaConnection();
    const persistedRoomId = persistedRoomRef.current;
    persistedRoomRef.current = null;
    if (notifyServer && persistedRoomId) {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data?.session?.access_token;
        if (accessToken) await fetch('/api/river-live/rooms/' + persistedRoomId + '/leave', {
          method: 'POST', headers: { Authorization: 'Bearer ' + accessToken }
        });
      } catch (e) { console.warn('RiverLive room leave was not confirmed:', e?.message || e); }
    }
    setCanModerate(false);
    setModerationNotice('');
    setScreenNotice('');
  }

  function getRiverLiveRetryController() {
    if (!riverLiveRetryControllerRef.current) {
      riverLiveRetryControllerRef.current = createRiverLiveRetryController({
        isActive: () => mountedRef.current && Boolean(persistedRoomRef.current) && Boolean(riverLiveStreamRef.current),
        runAttempt: () => recoverRiverLiveConnection(),
        setTimer: (callback, delay) => window.setTimeout(callback, delay),
        clearTimer: (timer) => window.clearTimeout(timer),
        onAttemptStart: (attempt) => { riverLiveReconnectAttemptsRef.current = attempt; },
        onScheduled: ({ delay, nextAttempt }) => setMediaNotice('Connessione instabile: tentativo ' + nextAttempt + ' tra ' + Math.round(delay / 1000) + ' secondi…'),
        onExhausted: () => setMediaNotice('Connessione media non ripristinata dopo 3 tentativi. Resti nella stanza: puoi riprovare senza uscire.')
      });
    }
    return riverLiveRetryControllerRef.current;
  }

  function scheduleRiverLiveReconnect() {
    if (!mountedRef.current || !persistedRoomRef.current || !riverLiveStreamRef.current ||
        riverLiveReconnectInProgressRef.current) return;
    getRiverLiveRetryController().schedule();
  }

  async function recoverRiverLiveConnection() {
    if (riverLiveReconnectInProgressRef.current || !mountedRef.current) return;
    const roomId = persistedRoomRef.current;
    let accessToken = riverLiveAccessTokenRef.current;
    const stream = riverLiveStreamRef.current;
    const signalingUrl = process.env.NEXT_PUBLIC_RIVERLIVE_SIGNALING_URL;
    if (!roomId || !accessToken || !stream || !signalingUrl) return;
    riverLiveReconnectInProgressRef.current = true;
    riverLiveReconnectAttemptsRef.current += 1;
    const attempt = riverLiveReconnectAttemptsRef.current;
    try {
      // Keep the durable room and local capture alive while rebuilding only
      // the media client. The helper guards every async boundary against leave
      // or unmount, including a client that resolves after the user has exited.
      for (const [producerId, entry] of riverLiveRemoteElementsRef.current) {
        try { entry.element.pause(); entry.element.srcObject = null; entry.element.remove(); } catch {}
        riverLiveRemoteElementsRef.current.delete(producerId);
      }
      riverLiveConsumedRef.current.clear();
      const recovery = await recoverRiverLiveSession({
        roomId,
        getCurrentRoomId: () => persistedRoomRef.current,
        isMounted: () => mountedRef.current,
        getSession: () => supabase.auth.getSession(),
        getPreviousClient: () => riverLiveRef.current,
        setActiveClient: (client) => { riverLiveRef.current = client; },
        unsubscribe: () => {
          riverLiveConnectionUnsubscribeRef.current?.();
          riverLiveConnectionUnsubscribeRef.current = null;
        },
        createClient: (config) => createRiverLiveClient(config),
        signalingUrl,
        tracks: stream.getTracks(),
        attachRemote: () => riverLiveAttachRemoteRef.current?.()
      });
      if (recovery.stale) return true;
      accessToken = recovery.accessToken;
      riverLiveAccessTokenRef.current = accessToken;
      const client = recovery.client;
      riverLiveConnectionUnsubscribeRef.current = client.onConnectionStateChange((event) => {
        if (!mountedRef.current || riverLiveRef.current !== client) return;
        const states = client.getConnectionStates();
        if (areMediaTransportsConnected(states)) {
          riverLiveRetryControllerRef.current?.reset();
          riverLiveReconnectAttemptsRef.current = 0;
          if (riverLiveReconnectTimerRef.current) window.clearTimeout(riverLiveReconnectTimerRef.current);
          riverLiveReconnectTimerRef.current = null;
          setConnected(true);
          setMediaNotice('Connessione RiverLive ripristinata. Sei ancora nella stessa stanza.');
        } else if (event.state === 'failed' || event.state === 'disconnected') {
          scheduleRiverLiveReconnect();
        }
      });
      const recoveredStates = client.getConnectionStates();
      if (hasFailedMediaTransport(recoveredStates)) setMediaNotice('Trasporto media non stabile: preparo un nuovo tentativo…');
      await riverLiveAttachRemoteRef.current?.();
      if (!riverLivePollRef.current) {
        riverLivePollRef.current = window.setInterval(() => {
          void riverLiveAttachRemoteRef.current?.().catch((pollError) => {
            if (mountedRef.current) setMediaNotice(pollError?.message || 'Connessione RiverLive instabile.');
          });
        }, 2000);
      }
      const finalStates = client.getConnectionStates();
      if (areMediaTransportsConnected(finalStates)) {
        riverLiveRetryControllerRef.current?.reset();
        riverLiveReconnectAttemptsRef.current = 0;
        setConnected(true);
        setMediaNotice('Audio e video ricollegati. Partecipazione alla stanza mantenuta.');
      } else {
        setMediaNotice('Segnalazione RiverLive riaperta; attendo la conferma dei trasporti audio e video…');
      }
      return !hasFailedMediaTransport(finalStates);
    } catch (reconnectError) {
      if (mountedRef.current) {
        setMediaNotice('Tentativo ' + attempt + ' non riuscito: ' + (reconnectError?.message || 'rete non disponibile') + '.');
      }
      return false;
    } finally {
      riverLiveReconnectInProgressRef.current = false;
      // A transport may already be failed before its listener is attached.
      // Events received while recovery is running cannot schedule a retry,
      // so re-check after releasing the in-progress guard.
      const activeClient = riverLiveRef.current;
      const activeStates = activeClient?.getConnectionStates?.();
      if (mountedRef.current && persistedRoomRef.current === roomId &&
          riverLiveStreamRef.current && hasFailedMediaTransport(activeStates)) {
        // The retry controller schedules the next attempt from the false
        // result; events emitted during recovery are intentionally coalesced.
      }
    }
  }

  async function join() {
    if (!sdkReady || joining || connected) return;
    setJoining(true); setError(''); setMediaNotice('');
    try {
      // A manual re-entry after a media disconnect must dispose the old
      // LiveKit connection without marking the durable RiverLive room as left.
      if (roomRef.current || localTracksRef.current.length || screenTracksRef.current.length) {
        await disposeMediaConnection();
      }
      const { data } = await supabase.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (!accessToken) throw new Error('Accedi a SpaceSignals prima di entrare.');
      const authHeaders = { Authorization: 'Bearer ' + accessToken };
      // RiverLive is opt-in until its media network and room persistence are
      // configured and tested. Do not make the legacy LiveKit path depend on
      // RiverLive room APIs or review-only database contracts.
      const riverLiveEnabled = process.env.NEXT_PUBLIC_RIVERLIVE_MEDIA_ENABLED === 'true';
      const riverLiveSignalingUrl = process.env.NEXT_PUBLIC_RIVERLIVE_SIGNALING_URL;
      if (riverLiveEnabled && riverLiveSignalingUrl) {
        const lookupResponse = await fetch('/api/river-live/rooms?conversationId=' + encodeURIComponent(conversationId), { headers: authHeaders });
        const lookupPayload = await lookupResponse.json().catch(() => ({}));
        if (!lookupResponse.ok) throw new Error(lookupPayload.error || 'Non riesco a recuperare la stanza RiverLive.');
        let durableRoom = lookupPayload.room;
        if (!durableRoom) {
          const createResponse = await fetch('/api/river-live/rooms', {
            method: 'POST',
            headers: { ...authHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({ conversationId })
          });
          const createPayload = await createResponse.json().catch(() => ({}));
          if (!createResponse.ok || !createPayload.room?.roomId) throw new Error(createPayload.error || 'Non riesco a creare la stanza RiverLive.');
          durableRoom = createPayload.room;
        } else {
          const joinResponse = await fetch('/api/river-live/rooms/' + durableRoom.roomId + '/join', { method: 'POST', headers: authHeaders });
          const joinPayload = await joinResponse.json().catch(() => ({}));
          if (!joinResponse.ok) throw new Error(joinPayload.error || 'Non riesco a entrare nella stanza RiverLive.');
          durableRoom = joinPayload.room || durableRoom;
        }
        persistedRoomRef.current = durableRoom.roomId;
        riverLiveAccessTokenRef.current = accessToken;
        const client = await createRiverLiveClient({
          signalingUrl: riverLiveSignalingUrl,
          accessToken,
          roomId: durableRoom.roomId
        });
        riverLiveRef.current = client;
        await client.connect();
        const localTracks = [];
        const mediaErrors = [];
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          localTracks.push(...audioStream.getAudioTracks());
        } catch { mediaErrors.push('microfono non disponibile'); }
        try {
          const videoStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
          localTracks.push(...videoStream.getVideoTracks());
        } catch { mediaErrors.push('videocamera non disponibile'); }
        if (!localTracks.length) throw new Error('Non riesco ad accedere né al microfono né alla videocamera. Controlla i permessi del dispositivo.');
        const stream = new MediaStream(localTracks);
        riverLiveStreamRef.current = stream;
        localTracksRef.current = stream.getTracks();
        const localVideo = document.createElement('video');
        localVideo.autoplay = true;
        localVideo.muted = true;
        localVideo.playsInline = true;
        localVideo.className = 'w-full aspect-video rounded-xl bg-black object-contain';
        localVideo.dataset.participant = 'local-riverlive';
        localVideo.srcObject = stream;
        mediaRef.current?.appendChild(localVideo);
        void localVideo.play().catch(() => {});
        for (const track of stream.getTracks()) await client.publishLocalTrack(track);

        let pollingRemote = false;
        const attachRemote = async () => {
          const activeClient = riverLiveRef.current;
          if (!activeClient || !mountedRef.current || pollingRemote) return;
          pollingRemote = true;
          try {
          const producers = await activeClient.listRemoteProducers();
          const nextParticipants = new Map();
          const activeProducerIds = new Set(producers.map((producer) => producer.producerId));
          for (const [staleProducerId, staleEntry] of riverLiveRemoteElementsRef.current) {
            if (activeProducerIds.has(staleProducerId)) continue;
            try { staleEntry.element.pause(); staleEntry.element.srcObject = null; staleEntry.element.remove(); } catch {}
            activeClient.closeRemoteProducer(staleProducerId);
            riverLiveRemoteElementsRef.current.delete(staleProducerId);
            riverLiveConsumedRef.current.delete(staleProducerId);
          }
          for (const producer of producers) {
            nextParticipants.set(producer.userId, { id: producer.userId, name: 'Partecipante ' + producer.userId.slice(0, 6) });
            if (riverLiveConsumedRef.current.has(producer.producerId)) continue;
            const consumer = await activeClient.consumeRemoteProducer(producer.producerId);
            riverLiveConsumedRef.current.add(producer.producerId);
            const element = document.createElement(consumer.track.kind === 'audio' ? 'audio' : 'video');
            element.autoplay = true;
            if (element.tagName === 'VIDEO') element.playsInline = true;
            element.className = 'w-full aspect-video rounded-xl bg-black object-contain';
            element.dataset.participant = producer.userId;
            element.srcObject = new MediaStream([consumer.track]);
            mediaRef.current?.appendChild(element);
            riverLiveRemoteElementsRef.current.set(producer.producerId, { element, consumer });
            const removeRemoteTrack = () => {
              try { element.pause(); element.srcObject = null; element.remove(); } catch {}
              riverLiveRemoteElementsRef.current.delete(producer.producerId);
              riverLiveConsumedRef.current.delete(producer.producerId);
            };
            consumer.on?.('producerclose', removeRemoteTrack);
            consumer.on?.('transportclose', removeRemoteTrack);
            consumer.on?.('trackended', removeRemoteTrack);
            void element.play().catch(() => {
              if (mountedRef.current) setMediaNotice('Tocca lo schermo o abilita l’audio per consentire la riproduzione del partecipante.');
            });
          }
          setParticipants([{ id: 'local-riverlive', name: 'Tu' }, ...nextParticipants.values()]);
          } finally { pollingRemote = false; }
        };
        riverLiveAttachRemoteRef.current = attachRemote;
        riverLiveConnectionUnsubscribeRef.current = client.onConnectionStateChange((event) => {
          if (!mountedRef.current || riverLiveRef.current !== client) return;
          const states = client.getConnectionStates();
          if (states.send === 'connected' && states.recv === 'connected') {
            riverLiveReconnectAttemptsRef.current = 0;
            if (riverLiveReconnectTimerRef.current) window.clearTimeout(riverLiveReconnectTimerRef.current);
            riverLiveReconnectTimerRef.current = null;
            setMediaNotice('Connessione RiverLive attiva.');
          } else if (event.state === 'failed' || event.state === 'disconnected') scheduleRiverLiveReconnect();
        });
        const initialStates = client.getConnectionStates();
        if (Object.values(initialStates).some((state) => state === 'failed' || state === 'disconnected')) scheduleRiverLiveReconnect();
        await attachRemote();
        riverLivePollRef.current = window.setInterval(() => {
          void attachRemote().catch((pollError) => {
            if (mountedRef.current) setMediaNotice(pollError?.message || 'Connessione RiverLive instabile.');
          });
        }, 2000);
        setRiverLiveActive(true);
        setMicOn(stream.getAudioTracks().some((track) => track.enabled));
        setCameraOn(stream.getVideoTracks().some((track) => track.enabled));
        setConnected(true);
        setCanModerate(false);
        setMediaNotice(mediaErrors.length ? 'RiverLive collegato con ' + stream.getTracks().map((track) => track.kind === 'audio' ? 'audio' : 'video').join(' e ') + '. ' + mediaErrors.join(' e ') + '.' : 'RiverLive collegato. La ricezione dei partecipanti viene aggiornata automaticamente.');
        return;
      }

      const response = await fetch('/api/signals/group-meeting-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ conversationId })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Meeting non disponibile.');
      setCanModerate(payload.canModerate === true);
      const sdk = window.LivekitClient;
      if (!sdk?.Room) throw new Error('Libreria video non caricata.');
      const room = new sdk.Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      room.on(sdk.RoomEvent.ParticipantConnected, () => refreshParticipants(room));
      room.on(sdk.RoomEvent.ParticipantDisconnected, () => refreshParticipants(room));
      room.on(sdk.RoomEvent.TrackSubscribed, (track, publication, participant) => attachTrack(track, participant));
      room.on(sdk.RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((node) => node.remove()));
      room.on(sdk.RoomEvent.Reconnecting, () => {
        if (mountedRef.current) setMediaNotice('Rete instabile: RiverMeet sta tentando di ripristinare audio e video senza chiudere la stanza.');
      });
      room.on(sdk.RoomEvent.Reconnected, () => {
        if (!mountedRef.current) return;
        refreshParticipants(room);
        setConnected(true);
        setMediaNotice('Connessione audio-video ripristinata. La stanza e la partecipazione sono state mantenute.');
      });
      room.on(sdk.RoomEvent.Disconnected, () => {
        if (mountedRef.current) {
          setConnected(false);
          setMediaNotice('Connessione interrotta. La stanza RiverLive resta disponibile per il rientro: premi Rientra nel meeting.');
        }
      });
      await room.connect(payload.serverUrl, payload.token);
      refreshParticipants(room);

      // Audio e video sono richiesti separatamente: il rifiuto di un permesso
      // non impedisce di partecipare usando l'altro dispositivo.
      const tracks = [];
      const mediaErrors = [];
      try { tracks.push(await sdk.createLocalAudioTrack()); }
      catch { mediaErrors.push('microfono non disponibile'); }
      try { tracks.push(await sdk.createLocalVideoTrack({ facingMode: 'user' })); }
      catch { mediaErrors.push('videocamera non disponibile'); }
      if (!tracks.length) {
        throw new Error('Non riesco ad accedere né al microfono né alla videocamera. Controlla i permessi del dispositivo.');
      }

      localTracksRef.current = tracks;
      for (const track of tracks) {
        await room.localParticipant.publishTrack(track);
        attachTrack(track, room.localParticipant);
      }
      setMicOn(tracks.some((track) => track.kind === 'audio'));
      setCameraOn(tracks.some((track) => track.kind === 'video'));
      setMediaNotice(mediaErrors.length ? 'Meeting avviato con ' + tracks.map((track) => track.kind === 'audio' ? 'audio' : 'video').join(' e ') + '. ' + mediaErrors.join(' e ') + '.' : '');
      setConnected(true);
    } catch (e) {
      setError(e?.message || 'Non riesco ad avviare il meeting.');
      await leave({ notifyServer: true });
    } finally { setJoining(false); }
  }

  useEffect(() => {
    if (!connected || !persistedRoomRef.current) return undefined;
    let stopped = false;
    const sendHeartbeat = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data?.session?.access_token;
        if (!accessToken || !persistedRoomRef.current) return;
        const response = await fetch('/api/river-live/rooms/' + persistedRoomRef.current + '/heartbeat', {
          method: 'POST', headers: { Authorization: 'Bearer ' + accessToken }
        });
        if (!response.ok && !stopped && mountedRef.current) setMediaNotice('Stiamo verificando la presenza nella stanza. Se la connessione è instabile, prova a rientrare.');
      } catch {
        if (!stopped && mountedRef.current) setMediaNotice('Connessione instabile: il meeting tenterà di recuperare la presenza.');
      }
    };
    void sendHeartbeat();
    const timer = window.setInterval(() => { void sendHeartbeat(); }, 20000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [connected]);

  async function removeMeetingParticipant(participant) {
    if (!canModerate || !participant?.id || moderatingIdentity || !roomRef.current) return;
    if (!window.confirm('Vuoi rimuovere ' + (participant.name || 'questo partecipante') + ' dal meeting?')) return;
    setModeratingIdentity(participant.id);
    setModerationNotice('');
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (!accessToken) throw new Error('Sessione non valida. Accedi di nuovo.');
      const response = await fetch('/api/signals/group-meeting-moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ conversationId, participantIdentity: participant.id })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Rimozione non riuscita.');
      setModerationNotice((participant.name || 'Partecipante') + ' è stato rimosso dal meeting.');
      refreshParticipants(roomRef.current);
    } catch (e) {
      setModerationNotice(e?.message || 'Non riesco a rimuovere il partecipante.');
    } finally { setModeratingIdentity(''); }
  }

  async function muteMeetingTrack(participant, mediaType) {
    if (!canModerate || !participant?.id || trackControlKey || !roomRef.current) return;
    if (!window.confirm('Vuoi disattivare ' + (mediaType === 'audio' ? 'il microfono' : 'la videocamera') + ' di ' + (participant.name || 'questo partecipante') + '?')) return;
    const key = participant.id + ':' + mediaType;
    setTrackControlKey(key);
    setModerationNotice('');
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (!accessToken) throw new Error('Sessione non valida. Accedi di nuovo.');
      const response = await fetch('/api/signals/group-meeting-track-control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ conversationId, participantIdentity: participant.id, mediaType })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Comando non riuscito.');
      setModerationNotice(payload.alreadyMuted
        ? (mediaType === 'audio' ? 'Il microfono' : 'La videocamera') + ' era già disattivato.'
        : (mediaType === 'audio' ? 'Microfono' : 'Videocamera') + ' disattivato per ' + (participant.name || 'il partecipante') + '.');
    } catch (e) {
      setModerationNotice(e?.message || 'Non riesco a disattivare il dispositivo.');
    } finally { setTrackControlKey(''); }
  }

  function toggleMic() {
    const next = !micOn;
    if (riverLiveActive && riverLiveStreamRef.current) {
      riverLiveStreamRef.current.getAudioTracks().forEach((track) => { track.enabled = next; });
      setMicOn(next);
      return;
    }
    roomRef.current?.localParticipant?.audioTrackPublications?.forEach((publication) => {
      if (next) publication.track?.unmute?.(); else publication.track?.mute?.();
    });
    setMicOn(next);
  }
  function toggleCamera() {
    const next = !cameraOn;
    if (riverLiveActive && riverLiveStreamRef.current) {
      riverLiveStreamRef.current.getVideoTracks().forEach((track) => { track.enabled = next; });
      setCameraOn(next);
      return;
    }
    roomRef.current?.localParticipant?.videoTrackPublications?.forEach((publication) => {
      if (next) publication.track?.unmute?.(); else publication.track?.mute?.();
    });
    setCameraOn(next);
  }

  useEffect(() => () => { void leave({ notifyServer: false }); }, []);

  return <div className="fixed inset-0 z-[150] flex flex-col bg-[#041d28] p-3 text-white" role="dialog" aria-modal="true" aria-label="RiverMeet SpaceSignals">
    <header className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
      <div><div className="text-xs font-bold uppercase tracking-widest text-cyan-300">RiverMeet · SpaceSignals</div><h2 className="text-lg font-black">{title || 'Meeting di gruppo'}</h2></div>
      <button type="button" onClick={async () => { await leave({ notifyServer: true }); onClose?.(); }} className="rounded-full border border-white/20 px-3 py-2 text-sm">Chiudi</button>
    </header>
    <div className="mt-3 flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs"><strong>Partecipanti</strong><span>{participants.length} collegati</span></div>
    {participants.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{participants.map(p => <span key={p.id} className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs"><span>{p.name}</span>{canModerate && p.id !== roomRef.current?.localParticipant?.identity && <><button type="button" disabled={Boolean(moderatingIdentity) || Boolean(trackControlKey)} onClick={() => muteMeetingTrack(p, 'audio')} className="rounded-full bg-amber-700/80 px-2 py-1 font-bold disabled:opacity-40">{trackControlKey === p.id + ':audio' ? 'Attendo…' : 'Spegni mic'}</button><button type="button" disabled={Boolean(moderatingIdentity) || Boolean(trackControlKey)} onClick={() => muteMeetingTrack(p, 'video')} className="rounded-full bg-amber-700/80 px-2 py-1 font-bold disabled:opacity-40">{trackControlKey === p.id + ':video' ? 'Attendo…' : 'Spegni video'}</button><button type="button" disabled={Boolean(moderatingIdentity) || Boolean(trackControlKey)} onClick={() => removeMeetingParticipant(p)} className="rounded-full bg-red-700/80 px-2 py-1 font-bold disabled:opacity-40">{moderatingIdentity === p.id ? 'Rimozione…' : 'Rimuovi'}</button></>}</span>)}</div>}
    {moderationNotice && <p role="status" className="mt-2 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-100">{moderationNotice}</p>}
    <div ref={mediaRef} className="mt-3 grid flex-1 content-start grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2" />
    {mediaNotice && <p role="status" className="mt-2 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-100">{mediaNotice}</p>}
    {screenNotice && <p role="status" className="mt-2 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-100">{screenNotice}</p>}
    {error && <p role="alert" className="mt-2 rounded-xl bg-red-950 p-3 text-sm text-red-100">{error}</p>}
    <footer className="mt-3 flex flex-wrap justify-center gap-2 border-t border-white/10 pt-3">
      {!connected ? <button type="button" disabled={!sdkReady || joining} onClick={join} className="rounded-full bg-cyan-400 px-5 py-3 font-black text-slate-950 disabled:opacity-40">{joining ? 'Collegamento…' : sdkReady ? (persistedRoomRef.current ? 'Rientra nel meeting' : 'Entra nel meeting') : 'Caricamento motore…'}</button> : <>
        {riverLiveActive && riverLiveReconnectAttemptsRef.current >= 3 && <button type="button" onClick={() => { getRiverLiveRetryController().reset(); riverLiveReconnectAttemptsRef.current = 0; scheduleRiverLiveReconnect(); }} className="rounded-full bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950">↻ Riprova connessione</button>}
        {localTracksRef.current.some((track) => track.kind === 'audio') && <button type="button" onClick={toggleMic} className="rounded-full bg-slate-700 px-4 py-3 text-sm font-bold">{micOn ? '🎙️ Microfono' : '🔇 Microfono spento'}</button>}
        {localTracksRef.current.some((track) => track.kind === 'video') && <button type="button" onClick={toggleCamera} className="rounded-full bg-slate-700 px-4 py-3 text-sm font-bold">{cameraOn ? '📷 Videocamera' : '🚫 Video spento'}</button>}
        <button type="button" onClick={toggleScreenShare} className="rounded-full bg-cyan-700 px-4 py-3 text-sm font-bold">{riverLiveActive ? '🖥️ Schermo non ancora disponibile' : screenSharing ? '🛑 Interrompi schermo' : '🖥️ Condividi schermo'}</button>
        <button type="button" onClick={() => leave({ notifyServer: true })} className="rounded-full bg-red-600 px-5 py-3 text-sm font-black">☎ Esci dal meeting</button>
      </>}
    </footer>
  </div>;
}
