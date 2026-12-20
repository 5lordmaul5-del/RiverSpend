import { useEffect, useRef, useState } from "react";

export default function SignalsCompass() {
  const [heading,setHeading]=useState(null);
  const [status,setStatus]=useState("idle");
  const [detail,setDetail]=useState("Premi Avvia bussola e consenti l'accesso ai sensori, se richiesto.");
  const smooth=useRef(null);
  useEffect(()=>{
    let active=true;
    const onOrientation=(e)=>{
      let value=null;
      if (typeof e.webkitCompassHeading==="number" && Number.isFinite(e.webkitCompassHeading)) value=e.webkitCompassHeading;
      else if (e.absolute===true && typeof e.alpha==="number" && Number.isFinite(e.alpha)) value=(360-e.alpha+360)%360;
      if(value===null) return;
      const normalized=(value+360)%360;
      const previous=smooth.current;
      if(previous===null) smooth.current=normalized;
      else {
        const delta=((normalized-previous+540)%360)-180;
        smooth.current=(previous+delta*0.22+360)%360;
      }
      if(active){setHeading(Math.round(smooth.current)%360);setStatus("active");setDetail("Sensore attivo. Tieni il telefono lontano da magneti e metallo.");}
    };
    window.addEventListener("deviceorientationabsolute",onOrientation,true);
    window.addEventListener("deviceorientation",onOrientation,true);
    return ()=>{active=false;window.removeEventListener("deviceorientationabsolute",onOrientation,true);window.removeEventListener("deviceorientation",onOrientation,true);};
  },[]);
  async function start(){
    setHeading(null);smooth.current=null;setStatus("waiting");
    try {
      const doe=window.DeviceOrientationEvent;
      if(doe && typeof doe.requestPermission==="function"){
        const permission=await doe.requestPermission();
        if(permission!=="granted"){setStatus("denied");setDetail("Permesso sensori negato. Abilitalo dalle impostazioni del browser.");return;}
      }
      setDetail("In attesa dei sensori magnetici e di orientamento…");
      window.setTimeout(()=>setStatus(current=>current==="waiting"?"unsupported":current),5000);
    } catch {setStatus("denied");setDetail("Il browser non ha autorizzato l'accesso ai sensori.");}
  }
  const direction=heading===null?"—":heading<22.5||heading>=337.5?"Nord":heading<67.5?"Nord-est":heading<112.5?"Est":heading<157.5?"Sud-est":heading<202.5?"Sud":heading<247.5?"Sud-ovest":heading<292.5?"Ovest":"Nord-ovest";
  return <div className="grid gap-5 sm:grid-cols-2 sm:items-center">
    <div className="rounded-2xl border border-amber-300/40 bg-[#101810] p-5 text-center">
      <div className="relative mx-auto grid h-48 w-48 place-items-center rounded-full border-[7px] border-[#d4b34f] bg-[radial-gradient(circle,#e5e7d4_0%,#879477_54%,#263b2a_56%,#17231a_100%)] shadow-[0_0_0_5px_#111827,0_0_24px_#d4b34f66]">
        <span className="absolute top-2 text-sm font-black text-red-700">N</span><span className="absolute right-3 text-sm font-black text-slate-950">E</span><span className="absolute bottom-2 text-sm font-black text-slate-950">S</span><span className="absolute left-3 text-sm font-black text-slate-950">O</span>
        <div className="absolute h-32 w-1 rounded-full bg-slate-900" style={{transform:"rotate("+(heading??0)+"deg)"}}/>
        <div className="absolute h-0 w-0 border-x-[10px] border-x-transparent border-b-[58px] border-b-red-600" style={{transform:"rotate("+(heading??0)+"deg) translateY(-28px)"}}/>
        <div className="z-10 h-4 w-4 rounded-full border-2 border-amber-200 bg-slate-900"/>
      </div>
      <div className="mt-4 text-3xl font-black text-amber-200">{heading===null?"—°":heading+"°"}</div>
      <div className="text-sm font-bold text-emerald-100">{direction}</div>
      <button type="button" onClick={start} className="mt-4 rounded-xl border-2 border-amber-300 bg-[#d4b34f] px-5 py-3 text-sm font-black text-slate-950">{status==="waiting"?"Attendo sensore…":"Avvia / ricalibra bussola"}</button>
      <p role="status" className="mt-3 text-xs leading-relaxed text-emerald-50/80">{detail}</p>
      {status==="unsupported"&&<p className="mt-2 text-xs font-bold text-amber-200">Nessun dato assoluto ricevuto. Questo telefono/browser potrebbe non esporre una bussola magnetica alla pagina.</p>}
    </div>
    <div className="rounded-2xl border border-amber-300/30 bg-[#263b2a] p-4">
      <h4 className="font-bold text-amber-200">Come calibrare correttamente</h4>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-emerald-50/85">
        <li>Attiva posizione e sensori per il browser, se Android lo richiede.</li>
        <li>Allontana il telefono da calamite, custodie magnetiche, auto e oggetti metallici.</li>
        <li>Muovi lentamente il telefono disegnando un otto nell'aria per alcuni secondi.</li>
        <li>Ripeti la prova all'aperto, lontano da interferenze.</li>
        <li>Confronta il Nord con un riferimento affidabile: non usare questa bussola come unico strumento in emergenza.</li>
      </ol>
      <p className="mt-3 rounded-lg bg-black/20 p-3 text-[11px] leading-relaxed text-amber-100">Nota: il browser può fornire orientamento relativo senza Nord magnetico. In quel caso non mostriamo una direzione inventata: serve un sensore compatibile e dati assoluti.</p>
    </div>
  </div>;
}