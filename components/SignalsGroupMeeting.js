import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const SDK_URL = 'https://cdn.jsdelivr.net/npm/livekit-client/dist/livekit-client.umd.min.js';

export default function SignalsGroupMeeting({ conversationId, title, onClose }) {
  const [sdkReady, setSdkReady] = useState(false);
  const [joining, setJoining] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [participants, setParticipants] = useState([]);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const roomRef = useRef(null);
  const mediaRef = useRef(null);
  const localTracksRef = useRef([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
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

  async function leave() {
    localTracksRef.current.forEach((track) => {
      try { track.stop(); track.detach().forEach((node) => node.remove()); } catch {}
    });
    localTracksRef.current = [];
    try { await roomRef.current?.disconnect(); } catch {}
    roomRef.current = null;
    if (mediaRef.current) mediaRef.current.replaceChildren();
    setParticipants([]);
    setConnected(false);
  }

  async function join() {
    if (!sdkReady || joining || connected) return;
    setJoining(true); setError('');
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (!accessToken) throw new Error('Accedi a SpaceSignals prima di entrare.');
      const response = await fetch('/api/signals/group-meeting-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
        body: JSON.stringify({ conversationId })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Meeting non disponibile.');
      const sdk = window.LivekitClient;
      if (!sdk?.Room) throw new Error('Libreria video non caricata.');
      const room = new sdk.Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      room.on(sdk.RoomEvent.ParticipantConnected, () => refreshParticipants(room));
      room.on(sdk.RoomEvent.ParticipantDisconnected, () => refreshParticipants(room));
      room.on(sdk.RoomEvent.TrackSubscribed, (track, publication, participant) => attachTrack(track, participant));
      room.on(sdk.RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((node) => node.remove()));
      room.on(sdk.RoomEvent.Disconnected, () => { if (mountedRef.current) setConnected(false); });
      await room.connect(payload.serverUrl, payload.token);
      refreshParticipants(room);
      const tracks = await sdk.createLocalTracks({ audio: true, video: { facingMode: 'user' } });
      localTracksRef.current = tracks;
      for (const track of tracks) {
        await room.localParticipant.publishTrack(track);
        attachTrack(track, room.localParticipant);
      }
      setConnected(true);
    } catch (e) {
      setError(e?.message || 'Non riesco ad avviare il meeting.');
      await leave();
    } finally { setJoining(false); }
  }

  function toggleMic() {
    const next = !micOn;
    roomRef.current?.localParticipant?.audioTrackPublications?.forEach((publication) => publication.track?.mute?.());
    if (next) roomRef.current?.localParticipant?.audioTrackPublications?.forEach((publication) => publication.track?.unmute?.());
    setMicOn(next);
  }
  function toggleCamera() {
    const next = !cameraOn;
    roomRef.current?.localParticipant?.videoTrackPublications?.forEach((publication) => {
      if (next) publication.track?.unmute?.(); else publication.track?.mute?.();
    });
    setCameraOn(next);
  }

  useEffect(() => () => { void leave(); }, []);

  return <div className="fixed inset-0 z-[150] flex flex-col bg-[#041d28] p-3 text-white" role="dialog" aria-modal="true" aria-label="RiverMeet SpaceSignals">
    <header className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
      <div><div className="text-xs font-bold uppercase tracking-widest text-cyan-300">RiverMeet · SpaceSignals</div><h2 className="text-lg font-black">{title || 'Meeting di gruppo'}</h2></div>
      <button type="button" onClick={async () => { await leave(); onClose?.(); }} className="rounded-full border border-white/20 px-3 py-2 text-sm">Chiudi</button>
    </header>
    <div className="mt-3 flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs"><strong>Partecipanti</strong><span>{participants.length} collegati</span></div>
    {participants.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{participants.map(p => <span key={p.id} className="rounded-full border border-white/15 px-3 py-1 text-xs">{p.name}</span>)}</div>}
    <div ref={mediaRef} className="mt-3 grid flex-1 content-start grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2" />
    {error && <p role="alert" className="mt-2 rounded-xl bg-red-950 p-3 text-sm text-red-100">{error}</p>}
    <footer className="mt-3 flex flex-wrap justify-center gap-2 border-t border-white/10 pt-3">
      {!connected ? <button type="button" disabled={!sdkReady || joining} onClick={join} className="rounded-full bg-cyan-400 px-5 py-3 font-black text-slate-950 disabled:opacity-40">{joining ? 'Collegamento…' : sdkReady ? 'Entra nel meeting' : 'Caricamento motore…'}</button> : <>
        <button type="button" onClick={toggleMic} className="rounded-full bg-slate-700 px-4 py-3 text-sm font-bold">{micOn ? '🎙️ Microfono' : '🔇 Microfono spento'}</button>
        <button type="button" onClick={toggleCamera} className="rounded-full bg-slate-700 px-4 py-3 text-sm font-bold">{cameraOn ? '📷 Videocamera' : '🚫 Video spento'}</button>
        <button type="button" onClick={leave} className="rounded-full bg-red-600 px-5 py-3 text-sm font-black">☎ Esci dal meeting</button>
      </>}
    </footer>
  </div>;
}
