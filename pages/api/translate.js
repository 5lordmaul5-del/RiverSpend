const NAMES={it:'Italian',en:'English',es:'Spanish',fr:'French',de:'German',pt:'Portuguese',ja:'Japanese',ko:'Korean',zh:'Chinese (Simplified)',ar:'Arabic',hi:'Hindi',ru:'Russian',uk:'Ukrainian',pl:'Polish',nl:'Dutch',sv:'Swedish',da:'Danish',no:'Norwegian',fi:'Finnish',cs:'Czech',sk:'Slovak',hu:'Hungarian',ro:'Romanian',bg:'Bulgarian',el:'Greek',tr:'Turkish',he:'Hebrew',fa:'Persian',ur:'Urdu',id:'Indonesian',ms:'Malay',vi:'Vietnamese',th:'Thai',tl:'Filipino',sw:'Swahili',ca:'Catalan',hr:'Croatian',sr:'Serbian',sl:'Slovenian',lt:'Lithuanian',lv:'Latvian',et:'Estonian'};
const ALLOWED_ORIGINS=new Set(['https://www.riverspend.com','https://riverspend.com','https://signals.riverspend.com','https://scrollchat.riverspend.com']);
export default async function handler(req,res){
  const origin=String(req.headers.origin||'');
  if(ALLOWED_ORIGINS.has(origin)){
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','content-type');
    res.setHeader('Vary','Origin');
  }
  if(req.method==='OPTIONS')return res.status(204).end();
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const text=String(req.body?.text||'').trim().slice(0,2000);
  const source=String(req.body?.source||'auto').slice(0,5);
  const target=String(req.body?.target||'it').slice(0,5);
  if(!text||!NAMES[target])return res.status(400).json({error:'Testo o lingua non validi'});
  const key=process.env.GROQ_API_KEY;
  if(!key)return res.status(503).json({error:'Traduttore non configurato su questo dominio'});
  try{
    const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',
      headers:{'content-type':'application/json',authorization:'Bearer '+key},
      body:JSON.stringify({model:process.env.RIVER_AI_MODEL||'openai/gpt-oss-20b',temperature:0.1,max_tokens:900,messages:[
        {role:'system',content:'You are the RiverSpend translator. Translate faithfully, preserve names, emoji and line breaks. Return only the translation, no explanation.'},
        {role:'user',content:'Translate from '+(NAMES[source]||'the detected language')+' to '+NAMES[target]+':\n\n'+text}]})});
    const d=await r.json().catch(()=>({}));
    const translation=d?.choices?.[0]?.message?.content?.trim();
    if(!r.ok||!translation)return res.status(502).json({error:'Traduzione non riuscita, riprova'});
    return res.status(200).json({translation,source,target});
  }catch{return res.status(502).json({error:'Traduzione non riuscita, riprova'});}
}
