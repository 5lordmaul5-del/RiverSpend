import { useMemo, useState } from "react";

// Traduttore alfabeti RiverSpend: caratteri Unicode pubblici e font di sistema.
// Nessun font, immagine o testo scaricato da siti terzi. I segni Maya/Aztechi
// sono disegni didattici originali RiverSpend, dichiarati come tali in interfaccia.

const EGYPTIAN = {
  A:["𓄿","Avvoltoio egiziano","ꜣ · a convenzionale","G1"],B:["𓃀","Piede","b","D58"],C:["𓎡","Cesto con manico","k · c duro","V31"],D:["𓂧","Mano","d","D46"],E:["𓇋","Canna fiorita","i · e didattica","M17"],F:["𓆑","Vipera cornuta","f","I9"],G:["𓎼","Supporto per vaso","g","W11"],H:["𓉔","Riparo di canne","h","O4"],I:["𓇋","Canna fiorita","i","M17"],J:["𓆓","Cobra","ḏ · dj","I10"],K:["𓎡","Cesto con manico","k","V31"],L:["𓃭","Leone sdraiato","rw · usato per l straniera","E23"],M:["𓅓","Gufo","m","G17"],N:["𓈖","Acqua","n","N35"],O:["𓅱","Pulcino di quaglia","w · o/u didattica","G43"],P:["𓊪","Sgabello","p","Q3"],Q:["𓈎","Collina sabbiosa","q","N29"],R:["𓂋","Bocca","r","D21"],S:["𓋴","Panno piegato","s","S29"],T:["𓏏","Pane","t","X1"],U:["𓅱","Pulcino di quaglia","w · u didattica","G43"],V:["𓆑","Vipera cornuta","f · v didattica","I9"],W:["𓅱","Pulcino di quaglia","w","G43"],X:["𓎡𓋴","Cesto + panno","k+s","V31+S29"],Y:["𓇌","Due canne","y","M17A"],Z:["𓊃","Chiavistello","z","O34"]
};
const ARABIC = {A:["ا","Alif","a lunga"],B:["ب","Ba","b"],C:["ك","Kaf","k · c duro"],D:["د","Dal","d"],E:["ي","Ya","i/e didattica"],F:["ف","Fa","f"],G:["ج","Jim","g dolce"],H:["ه","Ha","h"],I:["ي","Ya","i"],J:["ج","Jim","j/g"],K:["ك","Kaf","k"],L:["ل","Lam","l"],M:["م","Mim","m"],N:["ن","Nun","n"],O:["و","Waw","u/o didattica"],P:["ب","Ba","p didattica · b"],Q:["ق","Qaf","q"],R:["ر","Ra","r"],S:["س","Sin","s"],T:["ت","Ta","t"],U:["و","Waw","u"],V:["ف","Fa","v didattica · f"],W:["و","Waw","w"],X:["كس","Kaf+Sin","ks"],Y:["ي","Ya","y"],Z:["ز","Zay","z"]};
const HEBREW = {A:["א","Alef","a / colpo di glottide"],B:["ב","Bet","b"],C:["כ","Kaf","k · c duro"],D:["ד","Dalet","d"],E:["ה","He","h/e didattica"],F:["פ","Pe","f/p"],G:["ג","Gimel","g"],H:["ה","He","h"],I:["י","Yod","i/y"],J:["ג׳","Gimel geresh","j/g"],K:["כ","Kaf","k"],L:["ל","Lamed","l"],M:["מ","Mem","m"],N:["נ","Nun","n"],O:["ו","Vav","o/u didattica"],P:["פ","Pe","p"],Q:["ק","Qof","q"],R:["ר","Resh","r"],S:["ס","Samekh","s"],T:["ת","Tav","t"],U:["ו","Vav","u"],V:["ו","Vav","v"],W:["ו","Vav","w/v"],X:["קס","Qof+Samekh","ks"],Y:["י","Yod","y"],Z:["ז","Zayin","z"]};
const ARAMAIC = {A:["𐡀","Alaph","a"],B:["𐡁","Beth","b"],C:["𐡊","Kaph","k · c duro"],D:["𐡃","Dalath","d"],E:["𐡄","He","h/e didattica"],F:["𐡐","Pe","f/p"],G:["𐡂","Gimel","g"],H:["𐡄","He","h"],I:["𐡉","Yodh","i/y"],J:["𐡂","Gimel","j/g didattica"],K:["𐡊","Kaph","k"],L:["𐡋","Lamadh","l"],M:["𐡌","Mem","m"],N:["𐡍","Nun","n"],O:["𐡅","Waw","o/u didattica"],P:["𐡐","Pe","p"],Q:["𐡒","Qoph","q"],R:["𐡓","Resh","r"],S:["𐡎","Semkath","s"],T:["𐡕","Taw","t"],U:["𐡅","Waw","u"],V:["𐡅","Waw","v didattica"],W:["𐡅","Waw","w"],X:["𐡊𐡎","Kaph+Semkath","ks"],Y:["𐡉","Yodh","y"],Z:["𐡆","Zayin","z"]};
const CHINESE_LETTERS = {A:["爱","ài","amore"],B:["八","bā","otto"],C:["西","xī","ovest"],D:["大","dà","grande"],E:["鹅","é","oca"],F:["福","fú","fortuna"],G:["哥","gē","fratello maggiore"],H:["河","hé","fiume"],I:["一","yī","uno"],J:["家","jiā","casa/famiglia"],K:["可","kě","potere"],L:["乐","lè","gioia"],M:["马","mǎ","cavallo"],N:["你","nǐ","tu"],O:["哦","ó","oh"],P:["平","píng","pace/piano"],Q:["七","qī","sette"],R:["人","rén","persona"],S:["水","shuǐ","acqua"],T:["天","tiān","cielo"],U:["五","wǔ","cinque"],V:["微","wēi","piccolo"],W:["我","wǒ","io"],X:["心","xīn","cuore"],Y:["月","yuè","luna"],Z:["中","zhōng","centro"]};
const CHINESE_PHRASES = {"ciao":["你好","nǐ hǎo","ciao"],"grazie":["谢谢","xiè xie","grazie"],"pace":["和平","hé píng","pace"],"fiume":["河","hé","fiume"],"amico":["朋友","péng you","amico"],"maurizio":["毛里齐奥","Máo lǐ qí ào","Maurizio, trascrizione fonetica"],"riverspend":["河流消费","hé liú xiāo fèi","RiverSpend, traduzione letterale didattica"]};
const KANA = {
  hiragana:{a:"あ",i:"い",u:"う",e:"え",o:"お",ka:"か",ki:"き",ku:"く",ke:"け",ko:"こ",sa:"さ",shi:"し",su:"す",se:"せ",so:"そ",ta:"た",chi:"ち",tsu:"つ",te:"て",to:"と",na:"な",ni:"に",nu:"ぬ",ne:"ね",no:"の",ha:"は",hi:"ひ",fu:"ふ",he:"へ",ho:"ほ",ma:"ま",mi:"み",mu:"む",me:"め",mo:"も",ya:"や",yu:"ゆ",yo:"よ",ra:"ら",ri:"り",ru:"る",re:"れ",ro:"ろ",wa:"わ",wo:"を",n:"ん",ga:"が",gi:"ぎ",gu:"ぐ",ge:"げ",go:"ご",za:"ざ",ji:"じ",zu:"ず",ze:"ぜ",zo:"ぞ",da:"だ",de:"で",do:"ど",ba:"ば",bi:"び",bu:"ぶ",be:"べ",bo:"ぼ",pa:"ぱ",pi:"ぴ",pu:"ぷ",pe:"ぺ",po:"ぽ",cha:"ちゃ",chu:"ちゅ",cho:"ちょ",ja:"じゃ",ju:"じゅ",jo:"じょ"},
  katakana:{a:"ア",i:"イ",u:"ウ",e:"エ",o:"オ",ka:"カ",ki:"キ",ku:"ク",ke:"ケ",ko:"コ",sa:"サ",shi:"シ",su:"ス",se:"セ",so:"ソ",ta:"タ",chi:"チ",tsu:"ツ",te:"テ",to:"ト",na:"ナ",ni:"ニ",nu:"ヌ",ne:"ネ",no:"ノ",ha:"ハ",hi:"ヒ",fu:"フ",he:"ヘ",ho:"ホ",ma:"マ",mi:"ミ",mu:"ム",me:"メ",mo:"モ",ya:"ヤ",yu:"ユ",yo:"ヨ",ra:"ラ",ri:"リ",ru:"ル",re:"レ",ro:"ロ",wa:"ワ",wo:"ヲ",n:"ン",ga:"ガ",gi:"ギ",gu:"グ",ge:"ゲ",go:"ゴ",za:"ザ",ji:"ジ",zu:"ズ",ze:"ゼ",zo:"ゾ",da:"ダ",de:"デ",do:"ド",ba:"バ",bi:"ビ",bu:"ブ",be:"ベ",bo:"ボ",pa:"パ",pi:"ピ",pu:"プ",pe:"ペ",po:"ポ",cha:"チャ",chu:"チュ",cho:"チョ",ja:"ジャ",ju:"ジュ",jo:"ジョ"}
};
const MAYA_SIGNS = ["Sole","Luna","Mais","Acqua","Vento","Fuoco","Terra","Giaguaro","Stella","Calendario","Cenote","Piramide","Pioggia","Giada","Cacao","Notte","Alba","Fiume","Montagna","Aquila","Serpente","Tartaruga","Cervo","Fiore","Porta","Tempo"];
const AZTEC_SIGNS = ["Sole","Acqua","Vento","Fuoco","Terra","Casa","Coniglio","Cervo","Fiore","Serpente","Aquila","Giaguaro","Canna","Selce","Pioggia","Scimmia","Erba","Morte","Movimento","Lucertola","Cane","Avvoltoio","Terremoto","Giada","Montagna","Fiume"];

export const TRANSLATOR_SYSTEMS = {
  egyptian:{id:"egyptian",label:"Egiziano vero",icon:"𓂀",dir:"ltr",lang:"it-IT",note:"Geroglifici unilitterali reali Unicode, traslitterazione didattica dei suoni italiani. L'egiziano antico non era un alfabeto A-Z e non scriveva le vocali come noi."},
  maya:{id:"maya",label:"Maya didattico",icon:"🌀",dir:"ltr",lang:"it-IT",note:"La scrittura Maya era logosillabica, non un alfabeto. Qui segni didattici originali RiverSpend per sillabe italiane, non glifi storici autentici."},
  aztec:{id:"aztec",label:"Azteco didattico",icon:"☀️",dir:"ltr",lang:"it-IT",note:"La scrittura azteca/nahuatl usava pittogrammi, logogrammi e rebus, non un alfabeto. Qui segni didattici originali RiverSpend."},
  chinese:{id:"chinese",label:"Cinese",icon:"中",dir:"ltr",lang:"zh-CN",note:"Caratteri cinesi semplificati reali con pinyin. Le frasi comuni sono tradotte; i nomi sono trascrizioni fonetiche didattiche."},
  hiragana:{id:"hiragana",label:"Giapponese hiragana",icon:"あ",dir:"ltr",lang:"ja-JP",note:"Hiragana reale Unicode: trascrizione fonetica sillabica dell'italiano."},
  katakana:{id:"katakana",label:"Giapponese katakana",icon:"ア",dir:"ltr",lang:"ja-JP",note:"Katakana reale Unicode, usato in Giappone anche per nomi e parole straniere."},
  arabic:{id:"arabic",label:"Arabo",icon:"ع",dir:"rtl",lang:"ar-SA",note:"Lettere arabe reali Unicode, lettura da destra a sinistra. Traslitterazione didattica dei suoni italiani."},
  aramaic:{id:"aramaic",label:"Aramaico imperiale",icon:"𐡀",dir:"rtl",lang:"it-IT",note:"Lettere aramaiche imperiali reali Unicode, lettura da destra a sinistra. Se il telefono non ha il font, vedi nome e pronuncia sotto ogni segno."},
  hebrew:{id:"hebrew",label:"Ebraico",icon:"א",dir:"rtl",lang:"he-IL",note:"Lettere ebraiche reali Unicode, lettura da destra a sinistra. Traslitterazione didattica dei suoni italiani."}
};

export function normalizeTranslatorText(value){
  return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9 .,!?'-]/g," ").replace(/\s+/g," ").trim().slice(0,280);
}
function letterTokens(map,text){
  return Array.from(text.toUpperCase()).map(ch=>{
    if(ch===" ") return {source:" ",glyph:" ",name:"Spazio",pronunciation:"",meaning:""};
    const row=map[ch];
    if(row) return {source:ch,glyph:row[0],name:row[1],pronunciation:row[2],meaning:row[3]||row[1]};
    return {source:ch,glyph:ch,name:"Segno",pronunciation:ch,meaning:ch};
  });
}
function kanaTokens(system,text){
  const map=KANA[system]; const out=[]; let s=text.toLowerCase().replace(/cia/g,"cha").replace(/cio/g,"cho").replace(/ciu/g,"chu").replace(/gia/g,"ja").replace(/gio/g,"jo").replace(/giu/g,"ju").replace(/che/g,"ke").replace(/chi/g,"ki").replace(/ghe/g,"ge").replace(/ghi/g,"gi").replace(/z(?=[aeiou])/g,"j").replace(/scia/g,"sha").replace(/scio/g,"sho").replace(/sciu/g,"shu");
  const syllables=Object.keys(map).sort((a,b)=>b.length-a.length);
  for(let i=0;i<s.length;){
    if(s[i]===" "){out.push({source:" ",glyph:" ",name:"Spazio",pronunciation:"",meaning:""});i++;continue;}
    const hit=syllables.find(x=>s.startsWith(x,i));
    if(hit){out.push({source:hit,glyph:map[hit],name:system==="hiragana"?"Hiragana":"Katakana",pronunciation:hit,meaning:"sillaba "+hit});i+=hit.length;}
    else if(/[bcdfgklmnprstvz]/.test(s[i])&&s[i+1]===s[i]){out.push({source:s[i],glyph:system==="hiragana"?"っ":"ッ",name:"Consonante doppia",pronunciation:"pausa breve",meaning:"raddoppio"});i++;}
    else if(s[i]==="l"||s[i]==="r"){const x="r"+(s[i+1]&&"aeiou".includes(s[i+1])?s[i+1]:"u");out.push({source:x,glyph:map[x],name:system==="hiragana"?"Hiragana":"Katakana",pronunciation:x,meaning:"sillaba "+x});i+=x.length;}
    else {out.push({source:s[i],glyph:s[i],name:"Segno",pronunciation:s[i],meaning:s[i]});i++;}
  }
  return out;
}
function chineseTokens(text){
  const words=text.toLowerCase().split(" "); const out=[];
  words.forEach((word,wi)=>{
    if(wi) out.push({source:" ",glyph:" ",name:"Spazio",pronunciation:"",meaning:""});
    if(CHINESE_PHRASES[word]){const r=CHINESE_PHRASES[word];out.push({source:word,glyph:r[0],name:"Parola cinese",pronunciation:r[1],meaning:r[2]});return;}
    Array.from(word.toUpperCase()).forEach(ch=>{const r=CHINESE_LETTERS[ch];out.push(r?{source:ch,glyph:r[0],name:"Carattere cinese",pronunciation:r[1],meaning:r[2]}:{source:ch,glyph:ch,name:"Segno",pronunciation:ch,meaning:ch});});
  });
  return out;
}
function didacticTokens(system,text){
  const signs=system==="maya"?MAYA_SIGNS:AZTEC_SIGNS;
  return Array.from(text.toUpperCase()).map(ch=>{
    if(ch===" ") return {source:" ",glyph:" ",name:"Spazio",pronunciation:"",meaning:"",didactic:system};
    const idx=ch.charCodeAt(0)-65;
    if(idx>=0&&idx<26) return {source:ch,glyph:signs[idx],name:signs[idx],pronunciation:ch.toLowerCase(),meaning:"segno didattico "+signs[idx],didactic:system,seed:idx};
    return {source:ch,glyph:ch,name:"Segno",pronunciation:ch,meaning:ch,didactic:system,seed:ch.charCodeAt(0)%26};
  });
}
export function translateAlphabetText(value,systemId="egyptian"){
  const text=normalizeTranslatorText(value); const system=TRANSLATOR_SYSTEMS[systemId]||TRANSLATOR_SYSTEMS.egyptian;
  let tokens=[];
  if(system.id==="egyptian") tokens=letterTokens(EGYPTIAN,text);
  else if(system.id==="arabic") tokens=letterTokens(ARABIC,text);
  else if(system.id==="hebrew") tokens=letterTokens(HEBREW,text);
  else if(system.id==="aramaic") tokens=letterTokens(ARAMAIC,text);
  else if(system.id==="chinese") tokens=chineseTokens(text);
  else if(system.id==="hiragana"||system.id==="katakana") tokens=kanaTokens(system.id,text);
  else tokens=didacticTokens(system.id,text);
  return {text,system,tokens,glyphs:tokens.map(t=>t.didactic&&t.source!==" "?"["+t.glyph+"]":t.glyph).join(system.dir==="rtl"?"":""),pronunciation:tokens.map(t=>t.pronunciation).filter(Boolean).join(" ")};
}
export function encodeTranslatorMessage(value,systemId="egyptian"){
  const result=translateAlphabetText(value,systemId);
  return result.system.icon+" Traduttore Alfabeti RiverSpend · "+result.system.label+"\n"+result.glyphs+"\n⟦"+result.text+"⟧\nTocca Traduci per leggerlo in italiano.";
}
export function isTranslatorMessage(body,metadata){
  return metadata?.kind==="alphabet_translator" || /Traduttore Alfabeti RiverSpend ·/.test(String(body||""));
}
export function decodeTranslatorMessage(body,metadata){
  const text=String(body||""); const match=text.match(/⟦([^⟧]*)⟧/);
  const systemId=metadata?.system && TRANSLATOR_SYSTEMS[metadata.system] ? metadata.system : (Object.values(TRANSLATOR_SYSTEMS).find(s=>text.includes("· "+s.label))?.id||"egyptian");
  return {plain:match?match[1]:"",systemId};
}
function DidacticGlyph({token,size=44}){
  const seed=token.seed||0; const maya=token.didactic==="maya";
  return <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={token.name} style={{display:"block"}}>
    {maya?<circle cx="32" cy="32" r="28" fill="#ecfccb" stroke="#365314" strokeWidth="3"/>:<path d="M32 4 58 32 32 60 6 32Z" fill="#fef3c7" stroke="#92400e" strokeWidth="3"/>}
    <g stroke={maya?"#365314":"#7c2d12"} strokeWidth="2.6" fill="none" strokeLinecap="round">
      <circle cx="32" cy="29" r={8+(seed%5)} fill={maya?"#fbbf24":"#f59e0b"}/>
      <path d={"M14 "+(44+(seed%4))+" Q32 "+(34+(seed%7))+" 50 "+(44+(seed%4))}/>
      {seed%2===0&&<path d="M20 18l6 6M44 18l-6 6"/>}
      {seed%3===0&&<path d="M32 10v8M32 46v8"/>}
    </g>
    {Array.from({length:1+(seed%4)}).map((_,i)=><circle key={i} cx={22+i*7} cy="55" r="2" fill={maya?"#059669":"#b91c1c"}/>)}
  </svg>;
}
export function TranslatorPreview({text,systemId="egyptian",size=40}){
  const result=translateAlphabetText(text,systemId);
  if(!result.text) return <p className="text-xs opacity-70">Scrivi in italiano: simboli, significato e pronuncia appariranno qui.</p>;
  return <div dir={result.system.dir} className="flex flex-wrap items-start gap-2" aria-label={result.system.label+": "+result.text}>
    {result.tokens.map((token,i)=>token.source===" "?<span key={i} className="w-4"/>:<span key={i} className="min-w-12 rounded-xl bg-white/80 px-1.5 py-1 text-center shadow-sm" title={token.source+" · "+token.name+" · "+token.pronunciation}>
      {token.didactic?<span className="flex justify-center"><DidacticGlyph token={token} size={size}/></span>:<span className="block leading-none" style={{fontSize:size,fontFamily:"'Noto Sans Egyptian Hieroglyphs','Segoe UI Historic','Noto Sans',sans-serif"}}>{token.glyph}</span>}
      <span className="mt-1 block text-[9px] font-black text-slate-800">{token.source} · {token.pronunciation}</span>
      <span className="block max-w-20 truncate text-[8px] text-slate-600">{token.name}</span>
    </span>)}
  </div>;
}
export function TranslatorMessage({body,metadata}){
  const [translated,setTranslated]=useState(false);
  const decoded=decodeTranslatorMessage(body,metadata); const system=TRANSLATOR_SYSTEMS[decoded.systemId];
  return <div className="rounded-2xl border border-amber-300/50 bg-[#fff7ed] p-3 text-slate-950">
    <div className="mb-2 text-[10px] font-black tracking-widest text-amber-800">{system.icon} TRADUTTORE ALFABETI · {system.label.toUpperCase()}</div>
    <TranslatorPreview text={decoded.plain} systemId={decoded.systemId} size={34}/>
    {translated&&<p className="mt-3 rounded-xl bg-white p-3 text-sm font-bold">{decoded.plain||"Testo non leggibile"}</p>}
    <button type="button" onClick={()=>setTranslated(v=>!v)} className="mt-3 rounded-full bg-amber-400 px-4 py-2 text-xs font-black text-slate-950">{translated?"Nascondi traduzione":"Traduci"}</button>
    <div className="mt-2 text-[10px] font-semibold text-slate-600">{system.note}</div>
  </div>;
}
export default function RiverAlphabetTranslator({onSendTranslator,canSend=false,compact=false}){
  const [systemId,setSystemId]=useState("egyptian");
  const [text,setText]=useState("Ciao Maurizio");
  const [notice,setNotice]=useState("");
  const result=useMemo(()=>translateAlphabetText(text,systemId),[text,systemId]);
  const copy=async()=>{try{await navigator.clipboard.writeText(encodeTranslatorMessage(result.text,systemId));setNotice("Traduzione copiata con simboli e testo italiano.");}catch{setNotice("Copia non riuscita su questo browser.");}};
  const speak=()=>{try{const u=new SpeechSynthesisUtterance(result.system.id==="chinese"||result.system.id.includes("kana")||result.system.id==="hiragana"?result.glyphs:result.text);u.lang=result.system.lang;window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}catch{setNotice("Pronuncia vocale non disponibile su questo telefono.");}};
  return <div className="space-y-4">
    <div className="rounded-2xl border border-amber-300/50 bg-[radial-gradient(circle_at_top,#78350f,#111827_68%)] p-4 text-amber-50">
      <div className="text-4xl">𓂀 中 あ ع א 𐡀</div>
      <h4 className="mt-2 text-lg font-black">Traduttore Alfabeti e Lingue RiverSpend</h4>
      <p className="mt-1 text-xs leading-relaxed text-amber-50/80">Scrivi in italiano, scegli il sistema e vedi simboli veri, significato e pronuncia. Gli alfabeti inventati SpaceSignals restano separati e etichettati.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="tablist" aria-label="Scegli sistema di scrittura">
        {Object.values(TRANSLATOR_SYSTEMS).map(item=><button key={item.id} type="button" role="tab" aria-selected={systemId===item.id} onClick={()=>{setSystemId(item.id);setNotice("");}} className={"rounded-xl border px-2 py-2.5 text-sm font-black "+(systemId===item.id?"border-amber-100 bg-amber-300 text-slate-950":"border-amber-200/40 bg-black/30 text-amber-50")}>{item.icon} {item.label}</button>)}
      </div>
      <p className="mt-3 rounded-xl bg-black/30 p-3 text-[11px] leading-relaxed text-amber-50/85">{result.system.note}</p>
    </div>
    <div className="rounded-2xl border border-amber-300/40 bg-[#fff7ed] p-4 text-slate-950">
      <label className="text-xs font-black tracking-widest text-amber-800">ITALIANO → {result.system.label.toUpperCase()}</label>
      <textarea value={text} onChange={e=>setText(e.target.value)} rows={compact?2:3} maxLength={280} placeholder="Scrivi in italiano, esempio: ciao Maurizio" className="mt-2 w-full rounded-xl border border-amber-300 bg-white p-3 text-sm text-slate-950"/>
      <div className="mt-3 rounded-xl bg-amber-100/70 p-3"><TranslatorPreview text={result.text} systemId={systemId}/></div>
      <p className="mt-3 text-sm"><b>Simboli:</b> <span dir={result.system.dir} className="break-words text-xl">{result.glyphs}</span></p>
      <p className="mt-1 text-sm"><b>Pronuncia:</b> {result.pronunciation||"—"}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!result.text} onClick={copy} className="rounded-xl border border-amber-700 px-4 py-2.5 text-sm font-black text-amber-900 disabled:opacity-40">Copia traduzione</button>
        <button type="button" disabled={!result.text} onClick={speak} className="rounded-xl border border-sky-700 px-4 py-2.5 text-sm font-black text-sky-900 disabled:opacity-40">🔊 Ascolta pronuncia</button>
        {onSendTranslator&&<button type="button" disabled={!result.text||!canSend} onClick={()=>onSendTranslator(result.text,systemId)} className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-black text-slate-950 disabled:opacity-40">{result.system.icon} Invia in chat</button>}
      </div>
      {onSendTranslator&&!canSend&&<p className="mt-2 text-[11px] font-bold text-amber-800">Apri prima una chat SpaceSignals per inviare. Puoi comunque tradurre e copiare per ScrollChat e SocialNetwork.</p>}
      {notice&&<p role="status" className="mt-2 text-xs font-bold text-emerald-800">{notice}</p>}
      <p className="mt-3 text-[10px] leading-relaxed text-slate-600">Fonti e licenze: caratteri Unicode pubblici e font di sistema del telefono; nessun asset scaricato. Egiziano: segni unilitterali e codici Gardiner. Maya/Azteco: disegni didattici originali RiverSpend, non scrittura storica autentica.</p>
    </div>
  </div>;
}
