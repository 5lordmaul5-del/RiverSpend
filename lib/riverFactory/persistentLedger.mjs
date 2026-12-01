import { mkdir, readFile, appendFile } from "node:fs/promises"; import { dirname } from "node:path";
export async function createPersistentLedger(filePath){
 await mkdir(dirname(filePath),{recursive:true}); let records=[];
 try { records=(await readFile(filePath,"utf8")).split("\n").filter(Boolean).map(x=>JSON.parse(x)); } catch(e){ if(e.code!=="ENOENT") throw e; }
 return { records, async append(record){ const entry={...record, timestamp:record.timestamp??new Date().toISOString()}; await appendFile(filePath,JSON.stringify(entry)+"\n",{encoding:"utf8",mode:0o600}); records.push(entry); return entry; }, get(id){return records.filter(x=>x.id===id);} };
}
