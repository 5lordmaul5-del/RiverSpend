import { useEffect, useState } from 'react';
import { RS_LANGUAGES, RS_ACTIVE_LANGUAGES, rsT, rsInitialLanguage, rsSetLanguage, rsUseAutomaticLanguage, rsIsManualLanguage } from '../lib/riverspend-i18n';
export function useRsLanguage(){
  const [language,setLanguage]=useState('it');
  useEffect(()=>{const initial=rsInitialLanguage();setLanguage(initial);document.documentElement.lang=initial;
    const sync=(e)=>setLanguage(e.detail?.language||rsInitialLanguage());
    window.addEventListener('riverspend:language-change',sync);return()=>window.removeEventListener('riverspend:language-change',sync);},[]);
  return [language,(v)=>{setLanguage(v);rsSetLanguage(v,true);}];
}
export function RiverSpendLanguageSelector({compact=false}){
  const [language,change]=useRsLanguage();const [manual,setManual]=useState(false);
  useEffect(()=>{setManual(rsIsManualLanguage());},[language]);
  return <select aria-label={rsT(language,'language')} title={rsT(language,'languageNote')} value={manual?language:'auto'}
    onChange={(e)=>{if(e.target.value==='auto'){change(rsUseAutomaticLanguage());setManual(false);}else{change(e.target.value);setManual(true);}}}
    style={{maxWidth:compact?118:180,borderRadius:999,border:'1px solid rgba(85,230,255,.65)',background:'#071a2d',color:'#dff8ff',padding:'7px 8px',fontSize:12,fontWeight:800}}>
    <option value="auto">🌍 {rsT(language,'automatic')}</option>
    {RS_LANGUAGES.map(([code,label])=><option key={code} value={code}>{label}{RS_ACTIVE_LANGUAGES.includes(code)?'':' · '+rsT(language,'comingSoon')}</option>)}
  </select>;
}
export function TranslateOnTap({text,language}){
  const [source,setSource]=useState('auto');const [target,setTarget]=useState(language||'it');
  const [result,setResult]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  useEffect(()=>{setTarget(language||'it');},[language]);
  if(!String(text||'').trim())return null;
  async function run(){setBusy(true);setError('');
    try{const r=await fetch('/api/translate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:String(text).slice(0,2000),source,target})});
      const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Traduzione non disponibile');setResult(d.translation||'');}
    catch(e){setError(e.message||'Traduzione non disponibile');}finally{setBusy(false);}}
  const sel={borderRadius:8,border:'1px solid #bae6fd',padding:'4px 6px',fontSize:12,background:'#fff',color:'#0c4a6e'};
  return <div style={{marginTop:8,fontSize:12}}>
    <div style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center'}}>
      <span>{rsT(language,'translateFrom')}</span>
      <select aria-label={rsT(language,'translateFrom')} value={source} onChange={e=>setSource(e.target.value)} style={sel}><option value="auto">Auto</option>{RS_ACTIVE_LANGUAGES.map(c=><option key={c} value={c}>{c.toUpperCase()}</option>)}</select>
      <span>{rsT(language,'translateTo')}</span>
      <select aria-label={rsT(language,'translateTo')} value={target} onChange={e=>setTarget(e.target.value)} style={sel}>{RS_ACTIVE_LANGUAGES.map(c=><option key={c} value={c}>{c.toUpperCase()}</option>)}</select>
      <button type="button" onClick={run} disabled={busy} style={{borderRadius:999,border:'1px solid #0284c7',background:'#e0f2fe',color:'#075985',padding:'5px 10px',fontWeight:800}}>{busy?rsT(language,'translating'):'🌍 '+rsT(language,'translate')}</button>
    </div>
    <p style={{margin:'4px 0 0',opacity:.75}}>{rsT(language,'translationConsent')}</p>
    {result&&<p style={{margin:'6px 0 0',padding:8,borderRadius:10,background:'rgba(224,242,254,.75)',color:'#0c4a6e',whiteSpace:'pre-wrap'}}>{result}</p>}
    {error&&<p style={{margin:'6px 0 0',color:'#be123c'}}>{error}</p>}
  </div>;
}
