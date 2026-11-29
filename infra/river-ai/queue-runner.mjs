/** RiverSSAI queue runner: bounded polling process for the persistent task queue.
 * It executes tasks only through a local OpenAI-compatible model endpoint.
 */
import pg from "pg";
import { runOneTask } from "../../lib/riverSSAI/worker.mjs";
import fs from "node:fs";
const {Pool}=pg;
const DB=process.env.DATABASE_URL;
if(!DB) throw new Error("DATABASE_URL is required");
const MODEL_URL=process.env.RIVER_AI_LOCAL_URL||"http://127.0.0.1:11434/v1/chat/completions";
const MODEL=process.env.RIVER_AI_LOCAL_MODEL||"qwen2.5-1.5b";
const pollMs=Math.min(10000,Math.max(500,Number(process.env.RIVER_AI_QUEUE_POLL_MS)||1500));
const timeoutMs=Math.min(180000,Math.max(1000,Number(process.env.RIVER_AI_MODEL_TIMEOUT_MS)||60000));
const pool=new Pool({connectionString:DB,max:2,connectionTimeoutMillis:5000});
let stopped=false;
async function model({prompt}){
 const response=await fetch(MODEL_URL,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({model:MODEL,messages:[{role:"system",content:"Sei uno specialista RiverSSAI. Nessun tool, nessuna azione esterna. Rispondi in italiano, conciso, verificabile."},{role:"user",content:prompt}],temperature:0.25,max_tokens:1200}),signal:AbortSignal.timeout(timeoutMs)});
 if(!response.ok)throw new Error("local-model-http-"+response.status);
 const data=await response.json();const out=data?.choices?.[0]?.message?.content;
 if(typeof out!=="string"||!out.trim())throw new Error("empty-model-response");
 return out.trim();
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 console.log("RiverSSAI queue runner active; model endpoint:",new URL(MODEL_URL).origin,"model:",MODEL);
 while(!stopped){
  try{
   const result=await runOneTask(pool,{model,timeoutMs});
   if(result.status==="idle") await wait(pollMs);
   else console.log("Task result:",result.status,result.taskId||"");
  }catch(e){console.error("Runner cycle error:",String(e.message||e));await wait(Math.min(15000,pollMs*4));}
 }
}
function stop(signal){stopped=true;console.log("Shutdown",signal);}
process.on("SIGINT",()=>stop("SIGINT"));process.on("SIGTERM",()=>stop("SIGTERM"));
try{await main();}finally{await pool.end();}
