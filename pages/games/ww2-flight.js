import Head from 'next/head';
import { useEffect, useRef, useState } from 'react';

const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.152.2/build/three.min.js';
function getThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  if (window.__ww2Three) return window.__ww2Three;
  window.__ww2Three = new Promise((resolve,reject) => {
    const s=document.createElement('script'); s.src=THREE_CDN; s.async=true;
    s.onload=()=>window.THREE?resolve(window.THREE):reject(new Error('Three.js non disponibile'));
    s.onerror=()=>reject(new Error('Caricamento motore 3D non riuscito'));
    document.head.appendChild(s);
  });
  return window.__ww2Three;
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export default function WW2Flight(){
 const [mode,setMode]=useState('title'), [audio,setAudio]=useState(false), [error,setError]=useState(''), [ready,setReady]=useState(false);
 const mount=useRef(null), game=useRef(null), audioRef=useRef(audio);
 audioRef.current=audio;
 const [hud,setHud]=useState({hp:100,score:0,kills:0,bombs:4,speed:320});
 useEffect(()=>{
  let dead=false,dispose=()=>{};
  getThree().then(T=>{
   if(dead||!mount.current)return;
   const el=mount.current,scene=new T.Scene();scene.background=new T.Color(0x87a9bd);scene.fog=new T.Fog(0x9bb7c3,110,520);
   const camera=new T.PerspectiveCamera(58,1,.1,900);camera.position.set(0,5,14);
   const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
   renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
   el.replaceChildren(renderer.domElement);renderer.domElement.style.cssText='width:100%;height:100%;display:block;touch-action:none';
   scene.add(new T.HemisphereLight(0xd8edff,0x514b38,2));
   const sun=new T.DirectionalLight(0xffdfb0,3);sun.position.set(-80,120,50);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
   const material=(c,r=.7,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
   function texture(draw){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');draw(x);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;}
   const land=texture(x=>{x.fillStyle='#777b58';x.fillRect(0,0,512,512);for(let i=0;i<3200;i++){x.globalAlpha=.12+Math.random()*.25;x.fillStyle=i%2?'#4c6547':'#b0a078';x.fillRect(Math.random()*512,Math.random()*512,3+Math.random()*18,2+Math.random()*8);}x.globalAlpha=1;});
   land.repeat.set(18,18);
   const ground=new T.Mesh(new T.PlaneGeometry(1000,1000),new T.MeshStandardMaterial({map:land,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-30;ground.receiveShadow=true;scene.add(ground);
   const cloudMat=material(0xf4f5f2,1);cloudMat.transparent=true;cloudMat.opacity=.78;const clouds=[];
   for(let i=0;i<30;i++){const c=new T.Group();for(let j=0;j<5;j++){const p=new T.Mesh(new T.SphereGeometry(3+Math.random()*5,10,8),cloudMat);p.position.set((Math.random()-.5)*12,Math.random()*2,(Math.random()-.5)*8);p.scale.y=.5;c.add(p);}c.position.set((Math.random()-.5)*240,20+Math.random()*48,-50-Math.random()*350);scene.add(c);clouds.push(c);}
   function plane(enemy=false){const g=new T.Group(),paint=material(enemy?0x687078:0x536b42,.58,.2),steel=material(0x9c9b8c,.32,.7);
    const body=new T.Mesh(new T.CylinderGeometry(.7,.9,11,18),paint);body.rotation.x=Math.PI/2;body.castShadow=true;g.add(body);
    const wing=new T.Mesh(new T.BoxGeometry(18,.3,2.8),paint);wing.position.z=.2;wing.castShadow=true;g.add(wing);
    const tail=new T.Mesh(new T.BoxGeometry(7,.2,1.3),paint);tail.position.z=4.2;g.add(tail);
    const fin=new T.Mesh(new T.BoxGeometry(.2,2,1.8),paint);fin.position.set(0,1,4.4);g.add(fin);
    const canopy=new T.Mesh(new T.SphereGeometry(1,16,12,0,Math.PI*2,0,Math.PI/2),new T.MeshPhysicalMaterial({color:0x78b8d1,metalness:.25,roughness:.12,transparent:true,opacity:.72,clearcoat:1}));canopy.scale.set(.8,.8,1.7);canopy.position.set(0,.8,-1.3);g.add(canopy);
    const prop=new T.Group();prop.position.z=-5.7;prop.add(new T.Mesh(new T.SphereGeometry(.3,10,8),steel));for(let i=0;i<3;i++){const b=new T.Mesh(new T.BoxGeometry(.18,3,.12),steel);b.position.y=1.5;b.rotation.z=i*Math.PI*2/3;prop.add(b);}g.add(prop);g.userData.prop=prop;
    for(let i=0;i<16;i++){const rivet=new T.Mesh(new T.SphereGeometry(.045,6,5),steel);rivet.position.set(i%2?9:-9,.18,(i%8-4)*.3);g.add(rivet);}
    if(enemy){g.rotation.y=Math.PI;g.scale.setScalar(.65);}return g;
   }
   const player=plane();player.position.set(0,2,3);scene.add(player);
   const cockpit=new T.Group(),dark=material(0x172326,.4,.65),gold=material(0xb28b4d,.35,.7);
   const dash=new T.Mesh(new T.BoxGeometry(12,1.25,2.2),dark);dash.position.set(0,-3.3,1);cockpit.add(dash);
   const arch=new T.Mesh(new T.TorusGeometry(5.8,.22,8,48,Math.PI),gold);arch.position.set(0,-2.8,-1);arch.rotation.z=Math.PI;cockpit.add(arch);
   for(let i=0;i<5;i++){const dial=new T.Mesh(new T.CylinderGeometry(.42,.42,.12,24),dark);dial.rotation.x=Math.PI/2;dial.position.set(-4+i*2,-3.2,-.12);cockpit.add(dial);}
   camera.add(cockpit);scene.add(camera);
   const enemies=[],shots=[],bombs=[],debris=[];let active=false,last=0,clock=0,score=0,kills=0,hp=100,left=4,cool=0,fire=false,keys={},tx=0,ty=0,roll=0,raf=0,acc=0,ctx=null,engine=null,engineGain=null;
   function sound(f,d,v=.04,type='square'){if(!audioRef.current||!ctx)return;const o=ctx.createOscillator(),a=ctx.createGain();o.type=type;o.frequency.value=f;a.gain.setValueAtTime(v,ctx.currentTime);a.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+d);o.connect(a).connect(ctx.destination);o.start();o.stop(ctx.currentTime+d);}
   function startSound(){if(!audioRef.current)return;try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();ctx.resume();if(!engine){engine=ctx.createOscillator();engineGain=ctx.createGain();engine.type='sawtooth';engine.frequency.value=68;engineGain.gain.value=.016;engine.connect(engineGain).connect(ctx.destination);engine.start();}else if(engineGain){engineGain.gain.setTargetAtTime(.016,ctx.currentTime,.04);}}catch{}}
   function spawn(){for(let i=0;i<3;i++){const p=plane(true);p.position.set((Math.random()-.5)*85,Math.random()*22+3,-110-Math.random()*180);scene.add(p);enemies.push({mesh:p,hp:3,phase:Math.random()*6});}}
   function burst(pos){for(let i=0;i<18;i++){const m=new T.Mesh(new T.SphereGeometry(.2+Math.random()*.45,6,5),material(i%2?0xff9b37:0x49392c));m.position.copy(pos);scene.add(m);debris.push({mesh:m,v:new T.Vector3((Math.random()-.5)*18,Math.random()*14,(Math.random()-.5)*18),life:1});}}
   function resize(){const w=el.clientWidth||800,h=el.clientHeight||500;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}resize();window.addEventListener('resize',resize);
   function loop(now){raf=requestAnimationFrame(loop);const dt=Math.min(.04,(now-last)/1000||.016);last=now;
    if(active){clock+=dt;cool-=dt;const turn=(keys.ArrowLeft||keys.KeyA?-1:0)+(keys.ArrowRight||keys.KeyD?1:0)+tx,climb=(keys.ArrowUp||keys.KeyW?1:0)+(keys.ArrowDown||keys.KeyS?-1:0)+ty;
     player.position.x=clamp(player.position.x+turn*dt*28,-36,36);player.position.y=clamp(player.position.y+climb*dt*18,-7,26);roll+=(turn*.42-roll)*dt*3.5;player.rotation.z=-roll;player.rotation.x=climb*.12;player.userData.prop.rotation.z+=dt*42;
     camera.position.x+=(player.position.x*.16-camera.position.x)*dt*2;camera.position.y+=(5+player.position.y*.08-camera.position.y)*dt*2;camera.lookAt(player.position.x*.15,player.position.y*.15,-45);
     clouds.forEach(c=>{c.position.z+=dt*15;if(c.position.z>25)c.position.z=-360;});
     if((fire||keys.Space)&&cool<=0){const s=new T.Mesh(new T.SphereGeometry(.16,8,6),material(0xffdf83,.3));s.position.set(player.position.x,player.position.y,-5);scene.add(s);shots.push(s);cool=.12;sound(170,.07,.025);}
     shots.forEach(s=>s.position.z-=dt*190);bombs.forEach(b=>{b.position.y-=dt*16;b.position.z-=dt*125;b.rotation.x+=dt*5;});
     enemies.forEach(e=>{e.mesh.position.z+=dt*23;e.mesh.position.x+=Math.sin(clock+e.phase)*dt*5;e.mesh.userData.prop.rotation.z+=dt*28;});
     for(let i=shots.length-1;i>=0;i--){const s=shots[i],hit=enemies.find(e=>e.mesh.position.distanceTo(s.position)<5);if(hit){hit.hp--;scene.remove(s);shots.splice(i,1);if(hit.hp<=0){burst(hit.mesh.position);scene.remove(hit.mesh);enemies.splice(enemies.indexOf(hit),1);score+=250;kills++;sound(95,.25,.06,'sawtooth');}}else if(s.position.z< -330){scene.remove(s);shots.splice(i,1);}}
     
     for(let i=debris.length-1;i>=0;i--){const d=debris[i];d.mesh.position.addScaledVector(d.v,dt);d.v.y-=dt*12;d.life-=dt*1.25;d.mesh.scale.setScalar(Math.max(.01,d.life));if(d.life<=0){scene.remove(d.mesh);debris.splice(i,1);}}
     for(let i=enemies.length-1;i>=0;i--){const e=enemies[i];if(e.mesh.position.z>22){scene.remove(e.mesh);enemies.splice(i,1);hp=Math.max(0,hp-12);sound(72,.22,.05,'sawtooth');}else if(e.mesh.position.distanceTo(player.position)<7){burst(e.mesh.position);scene.remove(e.mesh);enemies.splice(i,1);hp=Math.max(0,hp-18);}}
     for(let i=bombs.length-1;i>=0;i--){const b=bombs[i];if(b.position.y< -28||b.position.z< -360){burst(b.position);for(let j=enemies.length-1;j>=0;j--){if(enemies[j].mesh.position.distanceTo(b.position)<34){burst(enemies[j].mesh.position);scene.remove(enemies[j].mesh);enemies.splice(j,1);score+=250;kills++;}}scene.remove(b);bombs.splice(i,1);score+=100;sound(55,.55,.08,'sawtooth');}}
     if(hp<=0){active=false;setMode('over');}
     if(enemies.length<5&&hp>0)spawn();acc+=dt;if(acc>.25){acc=0;setHud({hp,score,kills,bombs:left,speed:Math.round(320+Math.abs(turn)*65)});}
    }renderer.render(scene,camera);
   }spawn();raf=requestAnimationFrame(loop);
   const down=e=>{keys[e.code]=true;if(e.code==='KeyB')game.current?.bomb();if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();},up=e=>keys[e.code]=false;window.addEventListener('keydown',down);window.addEventListener('keyup',up);
   game.current={start(){active=true;hp=100;score=0;kills=0;left=4;enemies.forEach(e=>scene.remove(e.mesh));enemies.length=0;shots.forEach(s=>scene.remove(s));shots.length=0;bombs.forEach(b=>scene.remove(b));bombs.length=0;debris.forEach(d=>scene.remove(d.mesh));debris.length=0;player.position.set(0,2,3);spawn();startSound();if(audioRef.current&&window.speechSynthesis){const u=new SpeechSynthesisUtterance('RiverSpend');u.lang='en-US';u.rate=.85;window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}setHud({hp:100,score:0,kills:0,bombs:4,speed:320});},pause(){active=!active;return active;},fire(v){fire=v;},bomb(){if(!active||!left)return;left--;const b=new T.Mesh(new T.SphereGeometry(.6,10,8),material(0x29302c,.5,.3));b.position.set(player.position.x,player.position.y,-5);scene.add(b);bombs.push(b);setHud(v=>({...v,bombs:left}));sound(70,.22,.07,'triangle');},touchX(v){tx=v;},touchY(v){ty=v;},audioOn(){if(audioRef.current)startSound();else if(engineGain&&ctx)engineGain.gain.setTargetAtTime(0,ctx.currentTime,.04);}};setReady(true);
   dispose=()=>{cancelAnimationFrame(raf);window.removeEventListener('resize',resize);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);if(ctx)ctx.close();renderer.dispose();el.replaceChildren();};
  }).catch(e=>{if(!dead)setError(e.message||'Errore motore 3D');});
  return()=>{dead=true;dispose();};
 },[]);
 useEffect(()=>{game.current?.audioOn();},[audio]);\n const start=()=>{if(!game.current)return;game.current.start();setMode('playing');},pause=()=>{if(mode!=='playing'&&mode!=='paused')return;const v=game.current?.pause();if(typeof v==='boolean')setMode(v?'playing':'paused');},control=(n,v)=>game.current?.[n](v);
 return <><Head><title>WW2 Flight | RiverSpend Games</title><meta name="description" content="WW2 Flight: combattimento aereo 3D RiverSpend." /></Head>
 <main className="ww2-page min-h-screen px-3 py-4 text-amber-50 sm:px-6"><div className="mx-auto max-w-6xl"><a href="/games" className="text-sm font-bold text-amber-200">← RiverSpend Games</a>
 <header className="flex flex-wrap items-end justify-between gap-3 py-4"><div><p className="text-[10px] font-black tracking-[.32em] text-amber-300">RIVERSPEND GAMES PRESENTS</p><h1 className="ww2-title text-4xl font-black sm:text-6xl">WW2 FLIGHT</h1><p className="mt-1 text-sm text-slate-300">3D AERIAL COMBAT · EUROPE 1944</p></div><div className="rounded-xl border border-amber-300/30 bg-black/30 px-4 py-2 text-xs text-amber-100">MISSION 01 · EUROPEAN FRONT</div></header>
 <section className="ww2-frame relative overflow-hidden rounded-2xl"><div ref={mount} className="h-[58vh] min-h-[360px] max-h-[680px] w-full sm:h-[68vh]"/><div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-2 text-[10px] font-bold"><span className="ww2-hud">HP {hud.hp}%</span><span className="ww2-hud">SCORE {hud.score}</span><span className="ww2-hud">TARGETS {hud.kills}</span><span className="ww2-hud">BOMBS {hud.bombs}</span><span className="ww2-hud">IAS {hud.speed}</span></div>
 {mode!=='playing'&&<div className="absolute inset-0 grid place-items-center bg-slate-950/55 p-5 text-center backdrop-blur-[2px]"><div className="max-w-md"><div className="text-5xl">✈</div><h2 className="mt-3 text-3xl font-black text-amber-200">{mode==='title'?'SCRAMBLE!':mode==='over'?'MISSION FAILED':'MISSION PAUSED'}</h2><p className="mt-2 text-sm text-slate-200">Aereo 3D dettagliato, texture procedurali, cockpit e combattimento arcade. Audio RiverSpend opzionale.</p><button disabled={!ready&&mode!=='paused'} onClick={mode==='paused'?pause:start} className="mt-5 rounded-xl border border-amber-100 bg-gradient-to-b from-amber-300 to-amber-600 px-8 py-3 font-black tracking-widest text-slate-950 disabled:cursor-wait disabled:opacity-50">{mode==='paused'?'RIPRENDI':mode==='over'?'RIPROVA':ready?'DECOLLA':'CARICAMENTO 3D…'}</button>{error&&<p className="mt-3 text-sm text-rose-300">{error}</p>}</div></div>}
 <div className="absolute bottom-3 right-3 flex gap-2">{(mode==='playing'||mode==='paused')&&<button onClick={pause} className="ww2-btn">{mode==='paused'?'▶':'Ⅱ'} PAUSA</button>}<button onClick={()=>setAudio(v=>!v)} className="ww2-btn">{audio?'AUDIO ON':'AUDIO OFF'}</button></div></section>
 <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]"><div className="ww2-panel rounded-xl p-3"><p className="text-[10px] font-black tracking-widest text-amber-300">COMANDI DI VOLO</p><p className="mt-1 text-xs leading-6 text-slate-200">A/D o ← → vira · W/S o ↑ ↓ cabra e picchia · SPAZIO / FIRE mitraglia · B / BOMBA sgancia</p></div><div className="flex flex-wrap items-center justify-center gap-2"><button className="ww2-btn" onPointerDown={()=>control('touchX',-1)} onPointerUp={()=>control('touchX',0)} onPointerLeave={()=>control('touchX',0)}>◀ VIRA</button><button className="ww2-btn" onPointerDown={()=>control('touchX',1)} onPointerUp={()=>control('touchX',0)} onPointerLeave={()=>control('touchX',0)}>VIRA ▶</button><button className="ww2-btn" onPointerDown={()=>control('touchY',1)} onPointerUp={()=>control('touchY',0)} onPointerLeave={()=>control('touchY',0)}>SU</button><button className="ww2-btn" onPointerDown={()=>control('touchY',-1)} onPointerUp={()=>control('touchY',0)} onPointerLeave={()=>control('touchY',0)}>GIÙ</button><button className="ww2-btn" onPointerDown={()=>control('fire',true)} onPointerUp={()=>control('fire',false)} onPointerLeave={()=>control('fire',false)}>FIRE</button><button className="ww2-btn ww2-bomb" onClick={()=>control('bomb')}>BOMBA</button></div></div><p className="mt-3 text-center text-[10px] text-slate-500">Build di sviluppo · WebGL 3D · audio opzionale · nessun pagamento.</p></div></main>
 <style jsx global>{".ww2-page{background:radial-gradient(ellipse at 50% 0%,#233b50,#0a1420 65%,#05090e)}.ww2-title{letter-spacing:.08em;color:#eacb7b;text-shadow:0 3px 0 #69451e,0 8px 24px #000}.ww2-frame{border:3px solid #96703b;background:#172a37;box-shadow:0 24px 60px #000b,inset 0 0 0 1px #f7d58a55}.ww2-hud{border:1px solid #e6c77a66;background:#07121dcc;padding:7px 9px;border-radius:6px;color:#f7e7b5;letter-spacing:.08em}.ww2-panel{background:linear-gradient(145deg,#172b3b,#0b1722);border:1px solid #b78a4c55}.ww2-btn{border:1px solid #d5ad68;background:linear-gradient(#263b49,#111e29);border-radius:9px;padding:10px 13px;font-size:10px;font-weight:900;letter-spacing:.06em;color:#f5d994;touch-action:none}.ww2-btn:active{transform:translateY(2px);filter:brightness(1.25)}.ww2-bomb{background:linear-gradient(#b95b25,#6c2b17);color:#fff1d0}"}</style>
 </>;
}
