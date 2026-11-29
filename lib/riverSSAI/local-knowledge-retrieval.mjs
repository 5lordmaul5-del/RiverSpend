/**
 * Lightweight offline lexical retrieval over supplied local chunks.
 * This is not semantic search: it ranks keyword overlap and preserves provenance.
 */
const tokens=s=>String(s??"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").match(/[a-z0-9]{2,}/g)||[];
export function retrieveLocalKnowledge(query,chunks,{limit=5,minScore=1}={}){
 const q=tokens(query); if(!q.length) return [];
 if(!Number.isInteger(limit)||limit<1||limit>50) throw new RangeError("limit must be 1..50");
 const unique=[...new Set(q)];
 return (Array.isArray(chunks)?chunks:[]).map((chunk,index)=>{
  const text=String(chunk?.text??chunk?.chunk_text??"");
  const terms=tokens(text);const counts=new Map();for(const t of terms)counts.set(t,(counts.get(t)||0)+1);
  const score=unique.reduce((n,t)=>n+(counts.has(t)?Math.min(counts.get(t),3):0),0);
  return {chunk,score,index};
 }).filter(x=>x.score>=minScore).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit).map(({chunk,score})=>({score,text:String(chunk?.text??chunk?.chunk_text??""),sourceId:chunk?.sourceId??chunk?.source_id??null,title:chunk?.title??null,uri:chunk?.uri??chunk?.canonical_uri??null,license:chunk?.license??null,verificationStatus:chunk?.verificationStatus??chunk?.verification_status??"unverified"}));
}
