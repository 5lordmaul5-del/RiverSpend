import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const LIVEKIT_SDK_URL = 'https://cdn.jsdelivr.net/npm/livekit-client/dist/livekit-client.umd.min.js';

export default function ScrollChatLiveStudio({ roomId, role = 'viewer', onClose }) {
  const [sdkReady, setSdkReady] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Pronto per collegarsi');
  const [mediaNotice, setMediaNotice] = useState('');
  const [participants, setParticipants] = useState([]);
  const mediaRef = useRef(null);
  const roomRef = useRef(null);
  const localTracksRef = useRef([]);
  const hostLiveRef = useRef(false);
  const disconnectInFlightRef = useRef(null);

  useEffect(() => {
    if (window.LivekitClient) { setSdkReady(true); return; }
    let script = document.querySelector('script[data-scrollchat-livekit]');
    const created = !script;
    if (!script) {
      script = document.createElement('script');
      script.src = LIVEKIT_SDK_URL;
      script.async = true;
      script.dataset.scrollchatLivekit = 'true';
      document.head.appendChild(script);
    }
    const ready = () => setSdkReady(Boolean(window.LivekitClient));
    const failed = () => setError('Libreria video non raggiungibile. Controlla la connessione.');
    script.addEventListener('load', ready);
    script.addEventListener('error', failed);
    if (window.LivekitClient) ready();
    return () => { script?.removeEventListener('load', ready); script?.removeEventListener('error', failed); if (created && !window.LivekitClient) script?.remove(); };
  }, []);

  function refreshParticipants(room) {
    if (!room) { setParticipants([]); return; }
    const entries = [];
    if (room.localParticipant) entries.push({ id: room.localParticipant.identity, name: room.localParticipant.name || 'Tu' });
    room.remoteParticipants?.forEach((participant) => {
      entries.push({ id: participant.identity, name: participant.name || participant.identity || 'Partecipante' });
    });
    setParticipants(entries);
  }

  function attachTrack(track) {
    const element = track.attach();
    element.autoplay = true;
    element.playsInline = true;
    element.className = 'w-full max-h-[55vh] rounded-xl bg-black object-contain';
    if (mediaRef.current) mediaRef.current.appendChild(element);
  }

  async function connect() {
    if (!sdkReady || connecting || connected) return;
    setConnecting(true); setError(''); setMediaNotice(''); setStatus('Autenticazione e collegamento…');
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (!accessToken) throw new Error('Accedi prima a ScrollChat con SpaceSignals.');
      const response = await fetch('/api/scrollchat/live-token', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ roomId, role })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Configurazione Live non disponibile.');
      const sdk = window.LivekitClient;
      if (!sdk?.Room) throw new Error('Libreria Live non caricata correttamente.');
      const room = new sdk.Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      room.on(sdk.RoomEvent.ParticipantConnected, () => refreshParticipants(room));
      room.on(sdk.RoomEvent.ParticipantDisconnected, () => refreshParticipants(room));
      room.on(sdk.RoomEvent.TrackSubscribed, (track) => attachTrack(track));
      room.on(sdk.RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((element) => element.remove()));
      room.on(sdk.RoomEvent.Disconnected, () => { setConnected(false); setStatus('Connessione terminata'); });
      await room.connect(payload.serverUrl, payload.token);
      refreshParticipants(room);
      if (role === 'host') {
        const availableTracks = [];
        const mediaErrors = [];
        // Request audio and video independently: one denied permission must not
        // prevent the other device from being used.
        try {
          const audioTrack = await sdk.createLocalAudioTrack();
          availableTracks.push(audioTrack);
        } catch (audioError) {
          mediaErrors.push('microfono non disponibile');
        }
        try {
          const videoTrack = await sdk.createLocalVideoTrack();
          availableTracks.push(videoTrack);
        } catch (videoError) {
          mediaErrors.push('videocamera non disponibile');
        }
        if (!availableTracks.length) {
          throw new Error('Non riesco ad accedere né al microfono né alla videocamera. Controlla i permessi del dispositivo.');
        }
        localTracksRef.current = availableTracks;
        for (const track of availableTracks) {
          await room.localParticipant.publishTrack(track);
          attachTrack(track);
        }
        setMediaNotice(mediaErrors.length ? 'Diretta avviata solo con ' + (availableTracks[0].kind === 'audio' ? 'audio' : 'video') + ': ' + mediaErrors.join(' e ') + '.' : '');
      }
      if (role === 'host') {
        const lifecycleResponse = await fetch('/api/scrollchat/live-state', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
          body: JSON.stringify({ roomId, action: 'start' })
        });
        const lifecyclePayload = await lifecycleResponse.json().catch(() => ({}));
        if (!lifecycleResponse.ok) throw new Error(lifecyclePayload.error || 'Non riesco ad attivare la diretta.');
      }
      if (role === 'host') hostLiveRef.current = true;
      setConnected(true); setStatus(role === 'host' ? 'Diretta attiva · sei in regia' : 'Collegato alla diretta');
    } catch (e) {
      setError(e?.message || 'Connessione Live non riuscita.');
      setMediaNotice('');
      setStatus('Non collegato');
      await disconnect();
    } finally { setConnecting(false); }
  }

  async function disconnect() {
    if (disconnectInFlightRef.current) return disconnectInFlightRef.current;
    const task = (async () => {
      // The ref survives React's effect cleanup and avoids reading stale state.
      if (hostLiveRef.current && role === 'host') {
        hostLiveRef.current = false;
        try {
          const { data } = await supabase.auth.getSession();
          const accessToken = data?.session?.access_token;
          if (accessToken) {
            await fetch('/api/scrollchat/live-state', {
              method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
              body: JSON.stringify({ roomId, action: 'end' })
            });
          }
        } catch (stateError) { console.warn('ScrollChat Live end state:', stateError?.message || stateError); }
      }
      try { localTracksRef.current.forEach((track) => { try { track.stop(); track.detach().forEach((element) => element.remove()); } catch {} }); } catch {}
      localTracksRef.current = [];
      try { await roomRef.current?.disconnect(); } catch {}
      roomRef.current = null;
      setParticipants([]);
      if (mediaRef.current) mediaRef.current.replaceChildren();
      setConnected(false); setConnecting(false);
      setStatus('Connessione terminata');
    })();
    disconnectInFlightRef.current = task;
    try { await task; } finally { disconnectInFlightRef.current = null; }
  }

  useEffect(() => () => { void disconnect(); }, []);

  return <section className="mt-3 rounded-2xl border border-cyan-300/20 bg-black/30 p-3">
    <div className="flex items-center justify-between gap-2"><strong className="text-sm">{role === 'host' ? '🎥 Regia della diretta' : '▶ Guarda la diretta'}</strong><span className="text-[10px] text-cyan-100">{status}</span></div>
    <div className="mt-3 flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs"><strong>Partecipanti</strong><span>{participants.length} {participants.length === 1 ? 'persona' : 'persone'}</span></div>
    {participants.length > 0 && <ul aria-label="Elenco partecipanti" className="mt-2 flex flex-wrap gap-2">{participants.map((participant) => <li key={participant.id} className="rounded-full border border-white/10 px-3 py-1 text-[11px]">{participant.name}</li>)}</ul>}
    <div ref={mediaRef} className="mt-3 grid gap-2" />
    {mediaNotice && <p role="status" className="mt-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-100">{mediaNotice}</p>}
    {error && <p role="alert" className="mt-2 rounded-lg bg-rose-500/10 p-2 text-xs text-rose-200">{error}</p>}
    <div className="mt-3 flex gap-2">{!connected ? <button type="button" disabled={!sdkReady || connecting} onClick={connect} className="flex-1 rounded-full bg-cyan-500 px-4 py-3 text-sm font-extrabold text-slate-950 disabled:opacity-40">{connecting ? 'Collegamento…' : sdkReady ? (role === 'host' ? 'Avvia trasmissione' : 'Entra nella diretta') : 'Caricamento motore…'}</button> : <button type="button" onClick={disconnect} className="flex-1 rounded-full border border-rose-300/40 px-4 py-3 text-sm font-bold text-rose-200">Esci dalla diretta</button>}{onClose && <button type="button" onClick={onClose} className="rounded-full border border-white/15 px-4 py-3 text-sm">Chiudi</button>}</div>
  </section>;
}
