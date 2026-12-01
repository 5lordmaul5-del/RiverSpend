import { mkdir, readFile, open, chmod } from "node:fs/promises";
import { dirname } from "node:path";
export async function createPersistentLedger(filePath) {
 await mkdir(dirname(filePath), { recursive: true }); let records=[];
 try { records=(await readFile(filePath,"utf8")).split("\n").filter(Boolean).map(line=>JSON.parse(line)); } catch(error) { if(error.code!=="ENOENT") throw error; }
 return { records, async append(record) {
  if(!record||typeof record!=="object"||!record.id||!record.type) throw new Error("ledger record requires id and type");
  const entry={...record,timestamp:record.timestamp??new Date().toISOString()}, line=JSON.stringify(entry)+"\n";
  const handle=await open(filePath,"a",0o600); try { await chmod(filePath,0o600); await handle.write(line); await handle.sync(); } finally { await handle.close(); }
  records.push(entry); return entry;
 }, get(id){return records.filter(record=>record.id===id);} };
}
