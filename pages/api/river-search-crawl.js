// Controlled crawler: only explicitly allow-listed public hosts can be fetched.
import { createHash } from "crypto";
const MAX_PAGES=20,MAX_BYTES=800000,TIMEOUT=10000;
function reply(res,status,body){res.setHeader("Cache-Control","no-store");return res.status(status).json(body);}
function safeUrl(raw,allowed){
 let u;try{u=new URL(raw);}catch{return null;}
 if(u.protocol!=="https:"||u.username||u.password)return null;
 const host=u.hostname.toLowerCase();
 if(!allowed.has(host)||host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||/^\d{1,3}(\.\d{1,3}){3}$/.test(host))return null;
 u.hash="";return u;
}
function decodeHtml(s){return s.replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">");}
function extract(html){
 const clean=html.replace(/<!--[\s\S]*?-->/g," ").replace(/<(script|style|noscript|svg|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi," ");
 const title=decodeHtml((clean.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim()).slice(0,240);
 const meta=clean.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["'][^>]*>/i)||clean.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["'][^>]*>/i);
 const description=decodeHtml(meta?.[1]||"").slice(0,700);
 const content=decodeHtml(clean.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim()).slice(0,30000);
 return {title,description,content};
}
export default async function handler(req,res){
 if(req.method!=="POST"){res.setHeader("Allow","POST");return reply(res,405,{error:"Metodo non consentito."});}
 const secret=process.env.RIVER_CRAWL_SECRET;
 if(!secret||req.headers.authorization!=="Bearer "+secret)return reply(res,401,{error:"Crawler non autorizzato."});
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!key)return reply(res,503,{error:"Database RiveЯ non configurato."});
 const allowed=new Set(String(process.env.RIVER_CRAWL_ALLOWED_HOSTS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean));
 if(!allowed.size)return reply(res,503,{error:"Nessun dominio autorizzato per la scansione."});
 const seeds=Array.isArray(req.body?.urls)?req.body.urls.slice(0,MAX_PAGES):[];
 if(!seeds.length)return reply(res,400,{error:"Indicare URL iniziali autorizzati."});
 const saved=[],skipped=[];
 for(const raw of seeds){
  const u=safeUrl(String(raw),allowed);if(!u){skipped.push(String(raw).slice(0,200));continue;}
  try{
   const response=await fetch(u,{headers:{"User-Agent":"RiveYBot/0.1 (+https://riverspend.com/rivery-crawler)","Accept":"text/html,application/xhtml+xml"},redirect:"manual",signal:AbortSignal.timeout(TIMEOUT)});
   if(!response.ok||!/text\/html|application\/xhtml\+xml/i.test(response.headers.get("content-type")||"")){skipped.push(u.href);continue;}
   const declared=Number(response.headers.get("content-length")||0);if(declared>MAX_BYTES){skipped.push(u.href);continue;}
   const html=(await response.text()).slice(0,MAX_BYTES),doc=extract(html);
   if(!doc.title&&!doc.content){skipped.push(u.href);continue;}
   const row={url:u.href,canonical_url:u.href,domain:u.hostname,title:doc.title||u.hostname,description:doc.description,content:doc.content,language:"it",http_status:response.status,content_hash:createHash("sha256").update(doc.title+"\n"+doc.description+"\n"+doc.content).digest("hex"),crawled_at:new Date().toISOString()};
   const up=await fetch(base.replace(/\/$/,"")+"/rest/v1/rivery_web_documents?on_conflict=url",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(row),signal:AbortSignal.timeout(TIMEOUT)});
   if(!up.ok){console.error("RiveЯ index write failed",up.status);skipped.push(u.href);continue;}saved.push(u.href);
  }catch(e){console.error("RiveЯ crawl failed",e?.message);skipped.push(u.href);}
 }
 return reply(res,200,{indexed:saved.length,skipped:skipped.length,urls:saved,skippedUrls:skipped,engine:"RiveЯ owned crawler/index"});
}