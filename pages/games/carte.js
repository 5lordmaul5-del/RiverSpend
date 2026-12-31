import Head from 'next/head';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../lib/supabase';

const SUITS = ['🪙','🏆','⚔️','🌿'];
const VALUES = ['A','2','3','4','5','6','7','F','C','R'];
const INITIAL_CHIPS = 1000;
const STAKE = 10;

function shuffledDeck() {
  const cards = [];
  for (let suit = 0; suit < 4; suit += 1) for (let rank = 1; rank <= 10; rank += 1) cards.push({ suit, rank, id: suit + '-' + rank });
  for (let i = cards.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}
function makeGame(players) {
  const deck = shuffledDeck();
  return { players, hands: [deck.splice(0, 3), deck.splice(0, 3)], table: deck.splice(0, 4), piles: [[], []], deck, turn: 0, lastTaker: 0, message: 'Inizia il giocatore 1.', finished: false, scores: [0, 0] };
}
function findCapture(card, table) {
  const same = table.findIndex((item) => item.rank === card.rank);
  if (same >= 0) return [same];
  let best = null;
  function walk(start, sum, chosen) {
    if (sum === card.rank) { if (!best || chosen.length > best.length) best = chosen; return; }
    for (let i = start; i < table.length; i += 1) if (sum + table[i].rank <= card.rank) walk(i + 1, sum + table[i].rank, [...chosen, i]);
  }
  walk(0, 0, []);
  return best;
}
function finishRound(game) {
  if (game.deck.length || game.hands.some((hand) => hand.length)) return game;
  if (game.table.length) game.piles[game.lastTaker].push(...game.table.splice(0));
  const scores = game.piles.map((pile) => pile.length);
  game.scores = scores;
  game.finished = true;
  game.message = scores[0] === scores[1] ? 'Pareggio! Le fiches virtuali restano ai giocatori.' : (scores[0] > scores[1] ? game.players[0] : game.players[1]) + ' vince la partita!';
  return game;
}
function applyMove(game, player, cardIndex) {
  if (game.finished || game.turn !== player || !game.hands[player]?.[cardIndex]) return game;
  const hand = game.hands[player];
  const [card] = hand.splice(cardIndex, 1);
  const capture = findCapture(card, game.table);
  if (capture?.length) {
    const taken = capture.map((index) => game.table[index]);
    capture.slice().sort((a, b) => b - a).forEach((index) => game.table.splice(index, 1));
    game.piles[player].push(...taken, card);
    game.lastTaker = player;
    game.message = game.players[player] + ' prende ' + (taken.length + 1) + ' carte.';
  } else {
    game.table.push(card);
    game.message = game.players[player] + ' lascia una carta sul tavolo.';
  }
  if (!game.hands[0].length && !game.hands[1].length && game.deck.length) {
    game.hands[0].push(...game.deck.splice(0, 3));
    game.hands[1].push(...game.deck.splice(0, 3));
  }
  game.turn = 1 - player;
  return finishRound(game);
}

export default function RiverSpendCarteMultiplayer() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [roomInput, setRoomInput] = useState('');
  const [players, setPlayers] = useState([]);
  const [game, setGame] = useState(null);
  const [status, setStatus] = useState('Scegli un nome e crea un tavolo oppure inserisci un codice invito.');
  const [isHost, setIsHost] = useState(false);
  const [mySeat, setMySeat] = useState(-1);
  const [selectedCard, setSelectedCard] = useState(-1);
  const [copied, setCopied] = useState('');
  const channelRef = useRef(null);
  const gameRef = useRef(null);
  const seatRef = useRef(-1);
  const hostRef = useRef(false);
  const nameRef = useRef('');
  const roomRef = useRef('');
  const inviteUrl = useMemo(() => typeof window === 'undefined' || !roomId ? '' : window.location.origin + '/games/carte?room=' + encodeURIComponent(roomId), [roomId]);

  useEffect(() => {
    if (!router.isReady) return;
    const invited = typeof router.query.room === 'string' ? router.query.room : '';
    if (invited) { setRoomInput(invited); setStatus('Hai ricevuto un invito. Inserisci il tuo nome e premi Entra nel tavolo.'); }
  }, [router.isReady, router.query.room]);

  const broadcast = useCallback(async (event, payload) => {
    const channel = channelRef.current;
    if (channel) await channel.send({ type: 'broadcast', event, payload });
  }, []);

  const publishGame = useCallback(async (next) => {
    gameRef.current = next;
    setGame(next);
    await broadcast('game-state', next);
  }, [broadcast]);

  const enterRoom = useCallback(async (asHost, requestedRoom) => {
    const cleanName = name.trim().slice(0, 24) || 'Giocatore';
    const id = requestedRoom || Math.random().toString(36).slice(2, 9).toUpperCase();
    if (channelRef.current) await supabase.removeChannel(channelRef.current);
    nameRef.current = cleanName; roomRef.current = id; hostRef.current = asHost;
    setName(cleanName); setRoomId(id); setIsHost(asHost); setMySeat(asHost ? 0 : 1); seatRef.current = asHost ? 0 : 1;
    setGame(null); gameRef.current = null; setPlayers(asHost ? [cleanName] : []); setSelectedCard(-1);
    const channel = supabase.channel('rsg-cards-' + id, { config: { broadcast: { self: false }, presence: { key: cleanName + '-' + Math.random().toString(36).slice(2, 7) } } });
    channelRef.current = channel;
    channel.on('presence', { event: 'sync' }, () => {
      const current = Object.values(channel.presenceState()).flat().map((entry) => entry.name).filter(Boolean);
      setPlayers([...new Set(current)].slice(0, 2));
    });
    channel.on('broadcast', { event: 'hello' }, ({ payload }) => {
      if (hostRef.current) {
        setPlayers((old) => [...new Set([...old, payload.name])].slice(0, 2));
        if (!gameRef.current && payload.name) setStatus(payload.name + ' è entrato. Avvia la partita quando siete pronti.');
      }
    });
    channel.on('broadcast', { event: 'start-game' }, ({ payload }) => {
      if (!hostRef.current && payload?.game) { gameRef.current = payload.game; setGame(payload.game); setStatus('Partita iniziata.'); }
    });
    channel.on('broadcast', { event: 'game-state' }, ({ payload }) => {
      if (!hostRef.current && payload) { gameRef.current = payload; setGame(payload); }
    });
    channel.on('broadcast', { event: 'move-request' }, async ({ payload }) => {
      if (!hostRef.current || !gameRef.current || payload?.seat !== 1) return;
      const next = applyMove(structuredClone(gameRef.current), 1, Number(payload.cardIndex));
      await publishGame(next);
    });
    channel.on('broadcast', { event: 'restart' }, ({ payload }) => {
      if (!hostRef.current && payload?.game) { gameRef.current = payload.game; setGame(payload.game); }
    });
    const result = await channel.subscribe(async (state) => {
      if (state === 'SUBSCRIBED') {
        await channel.track({ name: cleanName, joined_at: new Date().toISOString() });
        if (asHost) setStatus('Tavolo creato. Condividi il link con un amico; poi avvia la Scopa.');
        else { await channel.send({ type: 'broadcast', event: 'hello', payload: { name: cleanName } }); setStatus('Connessione al tavolo effettuata. Attendi che il creatore avvii la partita.'); }
      }
      if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') setStatus('Connessione non riuscita. Riprova tra poco.');
    });
    return result;
  }, [name, publishGame]);

  useEffect(() => () => { if (channelRef.current) supabase.removeChannel(channelRef.current); }, []);

  const startGame = async () => {
    if (!isHost || players.length < 2) { setStatus('Serve un amico al tavolo prima di iniziare.'); return; }
    const next = makeGame([nameRef.current, players.find((player) => player !== nameRef.current) || 'Amico']);
    await publishGame(next);
    setStatus('Partita in corso: fiches solo virtuali.');
  };
  const playCard = async () => {
    if (!game || selectedCard < 0 || game.turn !== mySeat || game.finished) return;
    if (isHost) await publishGame(applyMove(structuredClone(game), 0, selectedCard));
    else await broadcast('move-request', { seat: 1, cardIndex: selectedCard });
    setSelectedCard(-1);
  };
  const shareInvite = async (destination) => {
    const text = 'Ti sfido a Scopa su RiverSpendGames! Entra al mio tavolo: ' + inviteUrl;
    try {
      if (navigator.share && destination === 'Condividi') await navigator.share({ title: 'Invito RiverSpendGames', text, url: inviteUrl });
      else { await navigator.clipboard.writeText(text); setCopied('Invito copiato per ' + destination + '. Incollalo nella chat.'); }
    } catch { setCopied('Non riesco a copiare automaticamente. Usa il link: ' + inviteUrl); }
  };

  return (
    <>
      <Head><title>Carte multiplayer | RiverSpendGames</title><meta name="description" content="Gioca a Scopa online con un amico su RiverSpendGames. Fiches virtuali senza denaro reale." /></Head><style jsx global>{".rsg-scene{background:radial-gradient(ellipse at 50% 0%,#15516a 0%,#082b39 42%,#04121c 100%)}.rsg-table{background:linear-gradient(145deg,#6b4425,#29180f 58%,#120c09)!important;border:5px solid #c18a37;box-shadow:0 22px 40px #0009,inset 0 3px 8px #f7d58a70;transform:perspective(900px) rotateX(2deg)}.rsg-felt{background:radial-gradient(ellipse at 50% 35%,#18836b 0%,#07543f 58%,#033323 100%)!important;border:2px solid #d6aa59;box-shadow:inset 0 8px 20px #001b16aa}.rsg-card{display:inline-flex;flex-direction:column;align-items:center;justify-content:space-between;width:clamp(48px,8vw,68px);height:clamp(76px,12vw,102px);padding:9px 7px;border:1px solid #d7c8a4;background:linear-gradient(145deg,#fffef7,#e9e1cb 72%,#c9b991);border-radius:9px;box-shadow:0 9px 0 #8e7958,0 13px 18px #00150f99,inset 0 1px #fff;transition:transform .22s ease;transform:perspective(500px) rotateY(-5deg) rotateX(3deg)}.rsg-card:hover{transform:perspective(500px) translateY(-8px) rotateY(-8deg)}.rsg-table-card{animation:rsg-deal .4s ease both}@keyframes rsg-deal{from{opacity:0;transform:translateY(-20px) rotate(-8deg)}to{opacity:1}}"}</style>
      <main className="min-h-screen rsg-scene bg-[#061b25] px-3 py-6 text-white sm:px-6">
        <div className="mx-auto max-w-4xl">
          <a href="/games" className="text-sm font-bold text-cyan-200">← RiverSpendGames</a>
          <header className="mt-4 rounded-3xl border border-amber-300/40 bg-gradient-to-br from-[#124d5e] to-[#071b2c] p-5 shadow-xl sm:p-8">
            <p className="text-xs font-black uppercase tracking-[.2em] text-cyan-200">YOUR SHOP • YOUR FLOW</p>
            <h1 className="mt-2 text-3xl font-black text-amber-300 sm:text-5xl">🃏 Il tavolo delle carte</h1>
            <p className="mt-2 text-sm text-cyan-50">Scopa multiplayer · invita un amico · fiches virtuali</p>
            <div className="mt-4 inline-flex rounded-full border border-emerald-300/50 bg-emerald-300/10 px-3 py-2 text-xs font-bold text-emerald-100">NESSUN DENARO REALE · NESSUN PRELIEVO</div>
          </header>

          {!roomId ? <section className="mt-5 rounded-2xl border border-white/10 bg-slate-900 p-4">
            <label className="block text-sm font-bold">Il tuo nome</label>
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={24} placeholder="Come vuoi apparire al tavolo" className="mt-2 w-full rounded-xl border border-slate-600 bg-slate-800 px-3 py-3 text-white" />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button onClick={() => enterRoom(true, '')} className="rounded-xl bg-amber-300 px-4 py-3 font-black text-slate-950">Crea un tavolo</button>
              <div className="flex gap-2"><input value={roomInput} onChange={(event) => setRoomInput(event.target.value.toUpperCase())} placeholder="Codice invito" className="min-w-0 flex-1 rounded-xl border border-slate-600 bg-slate-800 px-3 text-white"/><button onClick={() => roomInput.trim() && enterRoom(false, roomInput.trim())} className="rounded-xl bg-cyan-700 px-4 py-3 font-bold">Entra</button></div>
            </div>
            <p className="mt-3 text-xs text-slate-400">Per ora il tavolo è aperto tramite link/codice invito. Non serve denaro e non è attivo alcun pagamento.</p>
          </section> : <section className="mt-5 rounded-2xl border border-white/10 bg-slate-900 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Tavolo</p><p className="text-xl font-black">{roomId}</p></div><div className="rounded-xl bg-emerald-300/10 px-3 py-2 text-xs font-bold text-emerald-200">{players.length}/2 giocatori</div></div>
            <p className="mt-2 text-sm text-slate-300">{status}</p>
            <div className="mt-3 flex flex-wrap gap-2"><button onClick={() => shareInvite('Condividi')} className="rounded-lg bg-amber-300 px-3 py-2 text-sm font-black text-slate-950">Invita amico</button><button onClick={() => shareInvite('SpaceSignals')} className="rounded-lg bg-cyan-800 px-3 py-2 text-xs font-bold">Copia per SpaceSignals</button><button onClick={() => shareInvite('ScrollChat')} className="rounded-lg bg-cyan-800 px-3 py-2 text-xs font-bold">Copia per ScrollChat</button><button onClick={() => shareInvite('RSSocialNetwork')} className="rounded-lg bg-cyan-800 px-3 py-2 text-xs font-bold">Copia per RSSocialNetwork</button></div>
            {copied && <p className="mt-2 text-xs text-emerald-300">{copied}</p>}
            {isHost && !game && <button onClick={startGame} disabled={players.length < 2} className="mt-4 w-full rounded-xl bg-emerald-400 px-4 py-3 font-black text-slate-950 disabled:cursor-not-allowed disabled:opacity-40">Avvia Scopa</button>}
            {game && <div className="rsg-table mt-4 rounded-2xl bg-[#0e4b50] p-3 sm:p-5">
              <div className="flex items-center justify-between gap-2 text-sm"><span>{game.players[1]} · {game.piles[1].length} prese</span><span className="font-black text-amber-200">{game.turn === mySeat ? 'TOCCA A TE' : 'TURNO AVVERSARIO'}</span><span>{game.players[0]} · {game.piles[0].length} prese</span></div>
              <p className="my-3 text-center text-xs text-cyan-100">Carte nel mazzo: {game.deck.length} · fiches virtuali iniziali: {INITIAL_CHIPS.toLocaleString('it-IT')} · posta simbolica: {STAKE}</p>
              <div className="rsg-felt my-3 flex min-h-24 flex-wrap items-center justify-center gap-2 rounded-xl bg-[#0a3b3d] p-3">{game.table.map((card) => <span key={card.id} className="rsg-card rsg-table-card rounded-lg px-3 py-3 font-black text-slate-900">{VALUES[card.rank - 1]} {SUITS[card.suit]}</span>)}</div>
              <p className="text-center text-xs text-cyan-100">Le tue carte</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">{game.hands[mySeat]?.map((card, index) => <button key={card.id} onClick={() => setSelectedCard(index)} disabled={game.turn !== mySeat || game.finished} className={'min-w-14 rounded-lg border-2 px-3 py-4 font-black text-slate-900 disabled:opacity-60 ' + (selectedCard === index ? 'border-amber-300 bg-amber-200 -translate-y-1' : 'border-white bg-[#fffdf5]')}>{VALUES[card.rank - 1]}<br/>{SUITS[card.suit]}</button>)}</div>
              <button onClick={playCard} disabled={selectedCard < 0 || game.turn !== mySeat || game.finished} className="mt-3 w-full rounded-xl bg-amber-300 px-4 py-3 font-black text-slate-950 disabled:opacity-40">Gioca la carta selezionata</button>
              <p className="mt-3 text-center text-sm text-cyan-50">{game.message}</p>
              {game.finished && <div className="mt-3 rounded-xl bg-emerald-300/10 p-3 text-center text-sm font-bold text-emerald-100">Partita terminata. Punteggio prese: {game.scores[0]} – {game.scores[1]}. {isHost ? <button onClick={startGame} className="ml-2 rounded-lg bg-amber-300 px-3 py-2 text-slate-950">Nuova partita</button> : 'Attendi il nuovo tavolo dal creatore.'}</div>}
            </div>}
          </section>}
          <section className="mt-5 rounded-2xl border border-amber-300/20 bg-slate-900/80 p-4"><h2 className="font-black text-amber-200">In arrivo</h2><p className="mt-1 text-sm leading-6 text-slate-300">Briscola, Rubamazzetto, Poker e Solitario: aggiungeremo i giochi uno alla volta, mantenendo il tavolo multiplayer e gli inviti tra le app RiverSpend.</p></section>
        </div>
      </main>
    </>
  );
}
