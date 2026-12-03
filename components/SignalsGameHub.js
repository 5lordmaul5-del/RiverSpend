import { useCallback, useEffect, useState } from 'react';

const CATALOG = [
  { id: 'tris', name: 'Tris', icon: '⭕', kind: 'ready', players: '2 giocatori o River AI', desc: 'Una partita veloce, perfetta mentre si chatta.' },
  { id: 'chess', name: 'Scacchi', icon: '♟️', kind: 'soon', players: '2 o River AI', desc: 'Sfide strategiche e partite da riprendere.' },
  { id: 'checkers', name: 'Dama', icon: '🔴', kind: 'soon', players: '2 o River AI', desc: 'La classica sfida sulla scacchiera.' },
  { id: 'memory', name: 'Memory', icon: '🧠', kind: 'soon', players: '2 o River AI', desc: 'Trova le coppie prima dell’avversario.' },
  { id: 'cards', name: 'Scala 40', icon: '🃏', kind: 'soon', players: '2–4 giocatori', desc: 'Carte, combinazioni e partite in pausa.' },
  { id: 'poker', name: 'Poker ricreativo', icon: '♦️', kind: 'soon', players: '2–6 giocatori', desc: 'Solo fiches di gioco senza valore economico.' },
  { id: 'space-invaders', name: 'Space Invaders Duo', icon: '👾', kind: 'soon', players: 'Cooperativo o sfida', desc: 'Difendete insieme la galassia.' },
  { id: 'arcade-duel', name: 'Arcade Duel', icon: '🕹️', kind: 'soon', players: '2 o River AI', desc: 'Mini-giochi elettronici e sfide lampo.' }
];
const emptyBoard = () => Array(9).fill('');
function winnerOf(board) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a,b,c] of lines) if (board[a] && board[a] === board[b] && board[b] === board[c]) return board[a];
  return board.every(Boolean) ? 'draw' : '';
}
function score(board, player, depth=0) {
  const winner = winnerOf(board);
  if (winner === 'O') return 10-depth;
  if (winner === 'X') return depth-10;
  if (winner === 'draw') return 0;
  const moves = board.map((v,i)=>v ? -1 : i).filter(i=>i>=0);
  const values = moves.map(i => { const next=board.slice(); next[i]=player; return score(next, player==='O'?'X':'O', depth+1); });
  return player==='O' ? Math.max(...values) : Math.min(...values);
}
function aiMove(board) {
  const moves=board.map((v,i)=>v ? -1 : i).filter(i=>i>=0);
  if (!moves.length) return -1;
  let best=moves[0], bestScore=-Infinity;
  for (const i of moves) { const next=board.slice(); next[i]='O'; const value=score(next,'X'); if(value>bestScore){bestScore=value;best=i;} }
  return best;
}

export default function SignalsGameHub({ open, onClose, conversationId, userId, peerId, peerName, supabase }) {
  const [games,setGames]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [aiBoard,setAiBoard]=useState(null);
  const [collapsed,setCollapsed]=useState(false);

  const loadGames=useCallback(async()=>{
    if(!conversationId||!userId)return;
    const {data,error:e}=await supabase.from('rs_signals_game_sessions')
      .select('id,conversation_id,game_key,created_by,opponent_id,mode,status,state,created_at,updated_at')
      .eq('conversation_id',conversationId).order('updated_at',{ascending:false}).limit(20);
    if(e){setError(e.message);return;}
    setGames(data||[]);
  },[conversationId,userId,supabase]);

  useEffect(()=>{
    if(!open||!conversationId)return;
    loadGames();
    const channel=supabase.channel('signals-games-'+conversationId)
      .on('postgres_changes',{event:'*',schema:'public',table:'rs_signals_game_sessions',filter:'conversation_id=eq.'+conversationId},loadGames)
      .subscribe();
    return ()=>{supabase.removeChannel(channel);};
  },[open,conversationId,loadGames,supabase]);

  const invite=async(gameKey)=>{
    if(!conversationId||!userId||!peerId||busy)return;
    setBusy(true);setError('');setNotice('');
    const {error:e}=await supabase.from('rs_signals_game_sessions').insert({
      conversation_id:conversationId,game_key:gameKey,created_by:userId,opponent_id:peerId,
      mode:'duel',status:'invited',state:{board:gameKey==='tris'?emptyBoard():[],turn:userId}
    });
    if(e)setError('Invito non inviato: '+e.message);
    else setNotice('Invito inviato! La chat resta disponibile mentre aspetti la risposta.');
    setBusy(false);loadGames();
  };

  const respond=async(game,action)=>{
    setBusy(true);setError('');setNotice('');
    const {error:e}=await supabase.rpc('signals_game_respond',{p_game_id:game.id,p_action:action});
    if(e)setError(e.message);else setNotice(action==='accept'?'Partita accettata. Buon divertimento!':action==='decline'?'Invito rifiutato.':'Partita aggiornata.');
    setBusy(false);loadGames();
  };

  const move=async(game,cell)=>{
    if(busy||game.status!=='active'||game.mode!=='duel')return;
    setBusy(true);setError('');
    const {error:e}=await supabase.rpc('signals_game_ttt_move',{p_game_id:game.id,p_cell:cell});
    if(e)setError(e.message);
    setBusy(false);loadGames();
  };

  const startAI=()=>{setAiBoard(emptyBoard());setError('');setNotice('Sfida River AI iniziata. Tu giochi con X.');};
  const playAI=(cell)=>{
    if(!aiBoard||aiBoard[cell]||winnerOf(aiBoard))return;
    const next=aiBoard.slice();next[cell]='X';
    if(winnerOf(next)){setAiBoard(next);return;}
    const reply=aiMove(next);if(reply>=0)next[reply]='O';
    setAiBoard(next);
  };
  const aiResult=aiBoard?winnerOf(aiBoard):'';
  const visibleGames=games.filter(g=>['invited','active','paused','finished'].includes(g.status));

  if(!open)return null;
  return <section className="fixed bottom-20 right-2 z-[180] flex max-h-[72dvh] w-[min(94vw,620px)] flex-col overflow-hidden rounded-3xl border border-teal-200 bg-[#f3fbfc] shadow-2xl" aria-label="River Games">
      <header className="flex items-center justify-between bg-[#073b4c] px-4 py-3 text-white">
        <div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-cyan-200">RiverSpaceSignals</p><h2 className="text-lg font-black">🎮 River Games</h2><p className="text-[11px] text-cyan-100">Gioca senza chiudere la chat</p></div>
        <div className="flex gap-2"><button type="button" onClick={()=>setCollapsed(v=>!v)} className="rounded-full bg-white/15 px-3 py-2 text-sm" aria-label={collapsed?"Espandi River Games":"Riduci River Games"}>{collapsed?'↗':'－'}</button><button type="button" onClick={onClose} className="rounded-full bg-white/15 px-3 py-2 text-xl" aria-label="Nascondi River Games">×</button></div>
      </header>
      {collapsed?<button type="button" onClick={()=>setCollapsed(false)} className="p-3 text-sm font-semibold text-teal-900">Partita in standby visivo · tocca per riaprire</button>:<div className="overflow-y-auto p-4">
        {error&&<p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice&&<p role="status" className="mb-3 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
        {aiBoard&&<div className="mb-4 rounded-2xl border border-violet-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between"><div><h3 className="font-bold text-slate-900">⭕ Tris contro River AI</h3><p className="text-xs text-slate-500">{aiResult==='X'?'Hai vinto!':aiResult==='O'?'River AI ha vinto.':aiResult==='draw'?'Pareggio.':'Tocca a te · giochi con X'}</p></div><button type="button" onClick={()=>setAiBoard(null)} className="text-sm text-slate-500 underline">Chiudi</button></div>
          <div className="mx-auto grid max-w-[270px] grid-cols-3 gap-2">{aiBoard.map((v,i)=><button key={i} type="button" onClick={()=>playAI(i)} disabled={!!v||!!aiResult} className="aspect-square rounded-xl border border-violet-200 bg-violet-50 text-4xl font-black text-violet-800 disabled:opacity-70">{v}</button>)}</div>
          {!!aiResult&&<button type="button" onClick={startAI} className="mt-3 w-full rounded-xl bg-violet-700 px-4 py-2 font-bold text-white">Nuova partita</button>}
        </div>}
        <div className="mb-4 flex items-center justify-between gap-2"><div><h3 className="font-bold text-slate-900">Giochi disponibili</h3><p className="text-xs text-slate-500">Scegli un gioco e invita {peerName||'la persona in chat'}.</p></div><button type="button" onClick={startAI} className="shrink-0 rounded-xl bg-violet-700 px-3 py-2 text-xs font-bold text-white">🤖 Gioca con River AI</button></div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CATALOG.map(game=><article key={game.id} className="rounded-2xl border border-slate-200 bg-white p-3">
            <div className="flex items-start gap-3"><span className="text-3xl">{game.icon}</span><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h4 className="font-bold text-slate-900">{game.name}</h4>{game.kind==='ready'?<span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Pronto</span>:<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">In sviluppo</span>}</div><p className="mt-1 text-xs text-slate-500">{game.desc}</p><p className="mt-1 text-[10px] text-slate-400">{game.players}</p></div></div>
            {game.kind==='ready'?<button type="button" disabled={busy||!peerId} onClick={()=>invite(game.id)} className="mt-3 w-full rounded-xl bg-[#087e8b] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">✉️ Invita in chat</button>:<p className="mt-3 text-[11px] text-slate-400">Il tavolo sarà attivato in un prossimo aggiornamento.</p>}
          </article>)}
        </div>
        <div className="mt-5"><h3 className="mb-2 font-bold text-slate-900">Le tue partite in questa chat</h3>
          {!visibleGames.length?<p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">Nessun invito o tavolo aperto. La chat rimane libera.</p>:<div className="space-y-2">{visibleGames.map(game=><article key={game.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
            <div><p className="font-semibold text-slate-900">{CATALOG.find(g=>g.id===game.game_key)?.name||game.game_key}</p><p className="text-xs text-slate-500">{game.status==='invited'?(game.created_by===userId?'Invito in attesa di risposta':'Ti hanno invitato a giocare'):game.status==='paused'?'In pausa · puoi riprendere quando vuoi':game.status==='finished'?'Partita terminata':'Partita attiva'}</p></div>
            <div className="flex flex-wrap gap-2">
              {game.status==='invited'&&game.opponent_id===userId&&<><button type="button" disabled={busy} onClick={()=>respond(game,'accept')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Accetta</button><button type="button" disabled={busy} onClick={()=>respond(game,'decline')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">Rifiuta</button></>}
              {game.status==='active'&&game.game_key==='tris'&&<button type="button" onClick={()=>document.getElementById('river-game-board-'+game.id)?.scrollIntoView({behavior:'smooth',block:'center'})} className="rounded-lg bg-[#087e8b] px-3 py-2 text-xs font-bold text-white">Apri tavolo</button>}
              {game.status==='active'&&<button type="button" disabled={busy} onClick={()=>respond(game,'pause')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">Standby</button>}
              {game.status==='paused'&&<button type="button" disabled={busy} onClick={()=>respond(game,'resume')} className="rounded-lg bg-[#087e8b] px-3 py-2 text-xs font-bold text-white">Riprendi</button>}
            </div>
          </article>)}</div>}
        </div>
        {games.filter(g=>['active','finished'].includes(g.status)&&g.game_key==='tris').map(game=><section id={'river-game-board-'+game.id} key={'board-'+game.id} className="mt-4 rounded-2xl border border-teal-200 bg-white p-4">
          <div className="mb-3"><h3 className="font-bold">⭕ Tris · partita in chat</h3><p className="text-xs text-slate-500">{game.state?.winner?'Partita terminata':game.state?.turn===userId?'Tocca a te':'In attesa della mossa avversaria'}</p></div>
          <div className="mx-auto grid max-w-[240px] grid-cols-3 gap-2">{(game.state?.board||emptyBoard()).map((v,i)=><button key={i} type="button" disabled={busy||game.status!=='active'||game.state?.turn!==userId||!!v||!!game.state?.winner} onClick={()=>move(game,i)} className="aspect-square rounded-xl border border-teal-200 bg-teal-50 text-4xl font-black text-teal-900 disabled:opacity-70">{v}</button>)}</div>
          {game.state?.winner&&<p className="mt-2 text-center text-sm font-bold text-teal-800">{game.state.winner==='draw'?'Pareggio':game.state.winner===userId?'Hai vinto!':'Ha vinto l’altra persona.'}</p>}
        </section>)}
        <p className="mt-5 rounded-xl bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">River Games è pensato per il divertimento. Poker e giochi di carte saranno solo ricreativi: niente puntate, denaro reale o premi convertibili in denaro.</p>
      </div>}
    </section>;
}
