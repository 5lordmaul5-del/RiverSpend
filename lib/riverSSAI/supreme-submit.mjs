/** Submit a bounded SUPREME task to the durable queue (no execution here). */
import { randomUUID } from "node:crypto";
import { enqueueTask } from "./operational-memory.mjs";
export async function enqueueSupremeTask(db,{brief,scope="global",chunks=[],limits={},retrieval={},taskType="research",maxAttempts=3}={}){
 if(typeof brief!=="string"||!brief.trim()||brief.length>12000)throw new Error("SUPREME brief must be 1..12000 characters");
 if(!["research","build","review","test","summarize","risk-check"].includes(taskType))throw new Error("Unsupported task type");
 if(!Array.isArray(chunks)||chunks.length>100)throw new Error("Invalid evidence chunks");
 const id=randomUUID();
 await enqueueTask(db,{id,taskType,agentId:"Nova-SUPREME",payload:{supreme:true,brief:brief.trim(),scope,chunks,limits,retrieval},maxAttempts});
 return {taskId:id,status:"queued",mode:"supreme",execution:"pending-runner"};
}
