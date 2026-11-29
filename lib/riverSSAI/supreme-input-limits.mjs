/** Strict payload shaping for SUPREME API input; stays within the HTTP body budget. */
export const MAX_SUPREME_CHUNKS=12;
export const MAX_SUPREME_CHUNK_TEXT=1200;
export const MAX_SUPREME_EVIDENCE_TOTAL=12000;
export function normalizeSupremeChunks(input){
 if(!Array.isArray(input))return [];
 const result=[];let total=0;
 for(const item of input.slice(0,MAX_SUPREME_CHUNKS)){
  let text,title,source;
  if(typeof item==="string"){text=item;title="";source="";}
  else if(item&&typeof item==="object"&&!Array.isArray(item)){text=String(item.text||item.content||"");title=String(item.title||"");source=String(item.source||"");}
  else continue;
  text=text.slice(0,MAX_SUPREME_CHUNK_TEXT);
  const remaining=MAX_SUPREME_EVIDENCE_TOTAL-total;
  if(remaining<=0)break;
  text=text.slice(0,remaining);total+=text.length;
  if(text.trim())result.push({title:title.slice(0,300),text,source:source.slice(0,500)});
 }
 return result;
}
