// RiveЯ searches only its own crawled index. No third-party search provider.
function json(res,status,body){res.setHeader("Cache-Control","no-store");return res.status(status).json(body);}
export default async function handler(req,res){
 if(req.method!=="GET"){res.setHeader("Allow","GET");return json(res,405,{error:"Metodo non consentito."});}
 const query=String(req.query.q||"").trim().slice(0,180);
 if(query.length<2)return json(res,400,{error:"Inserisci almeno due caratteri."});
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!key)return json(res,503,{error:"Indice RiveЯ non configurato: database non collegato.",code:"RIVERY_INDEX_NOT_CONFIGURED"});
 try{
  const response=await fetch(base.replace(/\/$/,"")+"/rest/v1/rpc/rivery_search_documents",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({search_query:query,result_limit:10}),signal:AbortSignal.timeout(10000),cache:"no-store"});
  const rows=await response.json().catch(()=>[]);
  if(!response.ok){console.error("RiveЯ index query failed",response.status);return json(res,502,{error:"L'indice RiveЯ non è ancora pronto. Verificare la migrazione del database."});}
  const results=(Array.isArray(rows)?rows:[]).map(r=>({title:r.title,url:r.url,description:r.description,domain:r.domain,crawledAt:r.crawled_at}));
  return json(res,200,{query,results,count:results.length,provider:"RiveЯ Index"});
 }catch(e){console.error("RiveЯ search error",e?.message);return json(res,504,{error:"Indice temporaneamente non raggiungibile."});}
}