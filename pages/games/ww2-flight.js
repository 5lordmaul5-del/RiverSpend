import Head from 'next/head';
import { useEffect, useRef, useState } from 'react';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default function WW2Flight() {
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  const [mode, setMode] = useState('title');
  const [hud, setHud] = useState({ hp: 100, score: 0, kills: 0, bombs: 4, speed: 320 });
  const [soundOn, setSoundOn] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const g = gameRef.current = {
      running: false, last: 0, time: 0, x: 0, y: 0, pitch: 0, roll: 0,
      hp: 100, score: 0, kills: 0, bombsLeft: 4, bombs: [], cooldown: 0, fire: false,
      keys: {}, enemies: [], bullets: [], bombs: [], particles: [], clouds: [],
      touchX: 0, touchY: 0, muted: !soundOn, shake: 0
    };
    for (let i=0;i<18;i++) g.clouds.push({x:Math.random()*2-1,y:Math.random()*.55,z:.2+Math.random()*.8,s:.5+Math.random()*1.5});
    let raf=0;
    const resize=()=>{ const dpr=Math.min(window.devicePixelRatio||1,1.7); canvas.width=Math.floor(canvas.clientWidth*dpr); canvas.height=Math.floor(canvas.clientHeight*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); };
    resize(); window.addEventListener('resize',resize);
    const spawn=()=>{ for(let i=0;i<5;i++) g.enemies.push({x:(Math.random()-.5)*1.5,y:(Math.random()-.5)*.45,z:.65+Math.random()*.35,hp:2,phase:Math.random()*6}); };
    const project=(x,y,z)=>{const w=canvas.clientWidth,h=canvas.clientHeight, f=1/(z+.13);return [w/2+(x-g.x*.18)*w*.42*f,h*.53+(y+g.y*.13)*h*.52*f+g.pitch*100*f];};
    const drawPlane=(x,y,scale,enemy=false,tilt=0)=>{
      ctx.save();ctx.translate(x,y);ctx.rotate(tilt);ctx.scale(scale,scale);
      ctx.shadowColor='#0009';ctx.shadowBlur=14;ctx.shadowOffsetY=8;
      ctx.fillStyle=enemy?'#555c62':'#687b55';ctx.strokeStyle=enemy?'#20252a':'#26372b';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(0,-48);ctx.lineTo(9,-10);ctx.lineTo(62,5);ctx.lineTo(65,13);ctx.lineTo(10,9);ctx.lineTo(8,37);ctx.lineTo(22,48);ctx.lineTo(20,54);ctx.lineTo(0,47);ctx.lineTo(-20,54);ctx.lineTo(-22,48);ctx.lineTo(-8,37);ctx.lineTo(-10,9);ctx.lineTo(-65,13);ctx.lineTo(-62,5);ctx.lineTo(-9,-10);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.shadowBlur=0;ctx.fillStyle=enemy?'#a7a9a8':'#d7b24e';ctx.fillRect(-6,-24,12,8);ctx.fillStyle='#9dd8ed';ctx.beginPath();ctx.ellipse(0,-7,7,13,0,0,Math.PI*2);ctx.fill();ctx.restore();
    };
    const draw=()=>{
      const w=canvas.clientWidth,h=canvas.clientHeight;
      ctx.clearRect(0,0,w,h);
      const sky=ctx.createLinearGradient(0,0,0,h*.68);sky.addColorStop(0,'#142d4b');sky.addColorStop(.55,'#8ba9b5');sky.addColorStop(1,'#e1c69b');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
      ctx.save();ctx.translate(-g.x*55,g.pitch*60);
      ctx.fillStyle='#d9c99d';ctx.beginPath();ctx.moveTo(0,h*.59);ctx.lineTo(w*.18,h*.49);ctx.lineTo(w*.34,h*.56);ctx.lineTo(w*.52,h*.46);ctx.lineTo(w*.73,h*.54);ctx.lineTo(w,h*.48);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.fill();
      ctx.fillStyle='#667b62';for(let i=0;i<9;i++){let xx=((i*193-g.x*1200)% (w+250)+w+250)%(w+250)-100;ctx.beginPath();ctx.moveTo(xx,h*.61);ctx.lineTo(xx+100,h*.54);ctx.lineTo(xx+220,h*.61);ctx.lineTo(xx+300,h);ctx.lineTo(xx-80,h);ctx.fill();}
      ctx.strokeStyle='#e7e2c9';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(w*.45,h*.64);ctx.lineTo(w*.53,h);ctx.stroke();ctx.restore();
      g.clouds.forEach(c=>{const x=((c.x* w*.8-g.x*30+w*1.5)%(w*1.5))-w*.25;const y=c.y*h+g.pitch*20;ctx.fillStyle='rgba(245,248,247,.35)';ctx.beginPath();ctx.ellipse(x,y,38*c.s,13*c.s,0,0,Math.PI*2);ctx.fill();});
      g.enemies.forEach(e=>{const p=project(e.x,e.y,e.z);const s=clamp(1.7/(e.z+.2),.55,1.7);drawPlane(p[0],p[1],s,true,Math.sin(g.time+e.phase)*.12);});
      g.bullets.forEach(b=>{const p=project(b.x,b.y,b.z);ctx.fillStyle='#ffe49a';ctx.shadowColor='#ff9d39';ctx.shadowBlur=12;ctx.fillRect(p[0]-2,p[1]-7,4,14);ctx.shadowBlur=0;});
      g.bombs.forEach(b=>{const p=project(b.x,b.y,b.z);ctx.fillStyle='#30372c';ctx.beginPath();ctx.ellipse(p[0],p[1],5,11,0,0,Math.PI*2);ctx.fill();});
      g.particles.forEach(p=>{const q=project(p.x,p.y,p.z);ctx.globalAlpha=clamp(p.life,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(q[0],q[1],p.size*(1-p.life*.4),0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;});
      drawPlane(w/2,h*.75,1.18,false,g.roll);
      // cockpit framing and instrument strip
      const shade=ctx.createLinearGradient(0,h*.72,0,h);shade.addColorStop(0,'#111a1d00');shade.addColorStop(1,'#080d12dd');ctx.fillStyle=shade;ctx.fillRect(0,h*.68,w,h*.32);
      ctx.strokeStyle='#b88a43';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(w*.28,h);ctx.lineTo(w*.42,h*.79);ctx.lineTo(w*.58,h*.79);ctx.lineTo(w*.72,h);ctx.stroke();
      ctx.fillStyle='#101b20cc';ctx.fillRect(w/2-85,h-42,170,28);ctx.fillStyle='#e6d4a3';ctx.font='bold 11px monospace';ctx.textAlign='center';ctx.fillText('ALT  1200 M   •   IAS  320',w/2,h-23);
      // reticle
      ctx.strokeStyle='#f6e5ad';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(w/2,h*.48,17,0,Math.PI*2);ctx.moveTo(w/2-27,h*.48);ctx.lineTo(w/2-9,h*.48);ctx.moveTo(w/2+9,h*.48);ctx.lineTo(w/2+27,h*.48);ctx.moveTo(w/2,h*.48-27);ctx.lineTo(w/2,h*.48-9);ctx.moveTo(w/2,h*.48+9);ctx.lineTo(w/2,h*.48+27);ctx.stroke();
    };
    const tick=(now)=>{
      raf=requestAnimationFrame(tick);if(!g.running){draw();return;}
      const dt=Math.min(.035,(now-g.last)/1000||.016);g.last=now;g.time+=dt;
      let turn=(g.keys.ArrowLeft||g.keys.KeyA?-1:0)+(g.keys.ArrowRight||g.keys.KeyD?1:0)+g.touchX;
      let climb=(g.keys.ArrowUp||g.keys.KeyW?-1:0)+(g.keys.ArrowDown||g.keys.KeyS?1:0)+g.touchY;
      g.x=clamp(g.x+turn*dt*1.3,-1.5,1.5);g.y=clamp(g.y+climb*dt,-.7,.7);g.roll+=(turn*.45-g.roll)*dt*4;
      g.cooldown-=dt;
      if((g.fire||g.keys.Space)&&g.cooldown<=0){g.bullets.push({x:g.x,y:g.y,z:.35,v:1.6});g.cooldown=.13;}
      g.bullets.forEach(b=>b.z+=dt*b.v);
      g.bombs.forEach(b=>{b.z+=dt*1.1;b.y+=dt*.5;});
      g.enemies.forEach(e=>{e.z-=dt*.045;e.x+=Math.sin(g.time+e.phase)*dt*.04;});
      for(let i=g.bullets.length-1;i>=0;i--){const b=g.bullets[i];const hit=g.enemies.find(e=>Math.abs(e.x-b.x)<.14&&Math.abs(e.y-b.y)<.13&&Math.abs(e.z-b.z)<.1);if(hit){hit.hp--;g.bullets.splice(i,1);if(hit.hp<=0){g.score+=250;g.kills++;g.particles.push({x:hit.x,y:hit.y,z:hit.z,life:1,size:24,color:'#ff9b38'});g.enemies.splice(g.enemies.indexOf(hit),1);}}else if(b.z>1.3)g.bullets.splice(i,1);}
      for(let i=g.bombs.length-1;i>=0;i--){const b=g.bombs[i];if(b.z>1.25){g.particles.push({x:b.x,y:b.y,z:b.z,life:1,size:32,color:'#ff6a25'});g.score+=100;g.bombs.splice(i,1);g.shake=.25;}}
      g.particles.forEach(p=>p.life-=dt*1.4);g.particles=g.particles.filter(p=>p.life>0);
      g.enemies=g.enemies.filter(e=>e.z>.18);if(g.enemies.length<4)spawn();
      g.shake=Math.max(0,g.shake-dt);if(Math.floor(g.time*4)!==Math.floor((g.time-dt)*4))setHud({hp:g.hp,score:g.score,kills:g.kills,bombs:g.bombsLeft,speed:Math.round(270+Math.abs(turn)*45)});
      draw();
    };
    raf=requestAnimationFrame(tick);
    const keyDown=e=>{g.keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();};
    const keyUp=e=>{g.keys[e.code]=false;};
    window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);
    return()=>{cancelAnimationFrame(raf);window.removeEventListener('resize',resize);window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);};
  }, [soundOn]);

  const start=()=>{const g=gameRef.current;g.running=true;g.last=performance.now();g.hp=100;g.score=0;g.kills=0;g.bombsLeft=4;g.enemies=[];g.bullets=[];g.bombs=[];setHud({hp:100,score:0,kills:0,bombs:4,speed:320});setMode('playing');};
  const fire=()=>{if(gameRef.current)gameRef.current.fire=true;};
  const stopFire=()=>{if(gameRef.current)gameRef.current.fire=false;};
  const bomb=()=>{const g=gameRef.current;if(g&&g.running&&g.bombsLeft>0){g.bombsLeft--;g.bombs.push({x:g.x,y:g.y,z:.38});setHud(v=>({...v,bombs:g.bombsLeft}));}};
  const pause=()=>{const g=gameRef.current;if(g){g.running=!g.running;setMode(g.running?'playing':'paused');g.last=performance.now();}};
  const touchStart=(axis,value)=>{const g=gameRef.current;if(g)g[axis]=value;};
  return <><Head><title>WW2 Flight | RiverSpendGames</title><meta name="description" content="WW2 Flight: simulatore arcade di combattimento aereo ambientato nella Seconda guerra mondiale." /></Head>
    <main className="ww2-page min-h-screen px-3 py-4 text-amber-50 sm:px-6">
      <div className="mx-auto max-w-6xl"><a href="/games" className="text-sm font-bold text-amber-200">← RiverSpendGames</a>
        <header className="flex flex-wrap items-end justify-between gap-3 py-4"><div><p className="text-[10px] font-black tracking-[.32em] text-amber-300">RIVERSPEND GAMES PRESENTS</p><h1 className="ww2-title text-4xl font-black sm:text-6xl">WW2 FLIGHT</h1><p className="mt-1 text-sm text-slate-300">Aerial Combat · 1944 · Arcade Flight Simulator</p></div><div className="rounded-xl border border-amber-300/30 bg-black/30 px-4 py-2 text-xs text-amber-100">MISSION 01 · EUROPEAN FRONT</div></header>
        <section className="ww2-frame relative overflow-hidden rounded-2xl"><canvas ref={canvasRef} className="block h-[58vh] min-h-[360px] max-h-[680px] w-full touch-none sm:h-[68vh]" aria-label="Campo di volo WW2 Flight"/>
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2 text-[10px] font-bold sm:left-5 sm:top-5"><span className="ww2-hud">HP {hud.hp}%</span><span className="ww2-hud">SCORE {hud.score}</span><span className="ww2-hud">TARGETS {hud.kills}</span><span className="ww2-hud">BOMBS {hud.bombs}</span></div>
          {mode!=='playing'&&<div className="absolute inset-0 grid place-items-center bg-slate-950/55 p-5 text-center backdrop-blur-[2px]"><div className="max-w-md"><div className="text-5xl">✈</div><h2 className="mt-3 text-3xl font-black text-amber-200">{mode==='title'?'SCRAMBLE!':mode==='paused'?'MISSION PAUSED':'READY TO FLY'}</h2><p className="mt-2 text-sm text-slate-200">Prendi quota, centra i bersagli e difendi il settore. Esperienza arcade ispirata all'aviazione della Seconda guerra mondiale.</p><button onClick={mode==='paused'?pause:start} className="mt-5 rounded-xl border border-amber-100 bg-gradient-to-b from-amber-300 to-amber-600 px-8 py-3 font-black tracking-widest text-slate-950 shadow-xl">{mode==='paused'?'RIPRENDI':'DECOLLA'}</button></div></div>}
          <div className="absolute bottom-3 right-3 flex gap-2"><button onClick={pause} className="ww2-btn">{mode==='paused'?'▶':'Ⅱ'} PAUSA</button><button onClick={()=>setSoundOn(v=>!v)} className="ww2-btn">{soundOn?'AUDIO ON':'AUDIO OFF'}</button></div>
        </section>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]"><div className="ww2-panel rounded-xl p-3"><p className="text-[10px] font-black tracking-widest text-amber-300">COMANDI DI VOLO</p><p className="mt-1 text-xs leading-6 text-slate-200">A/D o ← → vira · W/S o ↑ ↓ cabra e picchia · SPAZIO / FIRE mitraglia · B / BOMBA sgancia ordigno</p></div><div className="flex flex-wrap items-center justify-center gap-2"><button className="ww2-btn" onPointerDown={()=>touchStart('touchX',-1)} onPointerUp={()=>touchStart('touchX',0)} onPointerLeave={()=>touchStart('touchX',0)}>◀ VIRA</button><button className="ww2-btn" onPointerDown={()=>touchStart('touchX',1)} onPointerUp={()=>touchStart('touchX',0)} onPointerLeave={()=>touchStart('touchX',0)}>VIRA ▶</button><button className="ww2-btn" onPointerDown={fire} onPointerUp={stopFire} onPointerLeave={stopFire}>FIRE</button><button className="ww2-btn ww2-bomb" onClick={bomb}>BOMBA</button></div></div>
        <p className="mt-3 text-center text-[10px] text-slate-500">Prototipo arcade in sviluppo · nessun pagamento · ottimizzato per controlli touch e tastiera.</p>
      </div>
    </main>
    <style jsx global>{`.ww2-page{background:radial-gradient(ellipse at 50% 0%,#233b50,#0a1420 65%,#05090e)}.ww2-title{letter-spacing:.08em;color:#eacb7b;text-shadow:0 3px 0 #69451e,0 8px 24px #000}.ww2-frame{border:3px solid #96703b;background:#172a37;box-shadow:0 24px 60px #000b,inset 0 0 0 1px #f7d58a55}.ww2-hud{border:1px solid #e6c77a66;background:#07121dcc;padding:7px 9px;border-radius:6px;color:#f7e7b5;letter-spacing:.08em}.ww2-panel{background:linear-gradient(145deg,#172b3b,#0b1722);border:1px solid #b78a4c55}.ww2-btn{border:1px solid #d5ad68;background:linear-gradient(#263b49,#111e29);border-radius:9px;padding:10px 13px;font-size:10px;font-weight:900;letter-spacing:.06em;color:#f5d994;touch-action:none}.ww2-btn:active{transform:translateY(2px);filter:brightness(1.25)}.ww2-bomb{background:linear-gradient(#b95b25,#6c2b17);color:#fff1d0}@media(prefers-reduced-motion:reduce){.ww2-btn{transition:none}}`}</style>
  </>;
}
