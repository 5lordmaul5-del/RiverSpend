/** Nova bounded orchestration cycle: submit a plan and process a capped number of queued tasks.
 * Model callback injected; this module performs no external actions on its own.
 */
import { submitOrchestration } from "./orchestrator.mjs";
import { runOneTask } from "./worker.mjs";
const ALLOWED=new Set(["research","build","review","test","summarize","risk-check"]);
export async function runNovaCycle(db,{taskType="research",rootIndex=0,depth=1,fanout=2,maxNodes=5,maxTasksToRun=5,scope="global",brief="",model,workerTimeoutMs=60000}={}){
  if(!ALLOWED.has(taskType))throw new Error("Unsupported task type");
  if(!Number.isInteger(maxTasksToRun)||maxTasksToRun<1||maxTasksToRun>30)throw new Error("Invalid execution cap");
  if(typeof model!=="function")throw new Error("Model callback required");
  const submitted=await submitOrchestration(db,{taskType,rootIndex,depth,fanout,maxNodes,scope,brief});
  const outcomes=[];
  for(let i=0;i<maxTasksToRun;i++){
    const result=await runOneTask(db,{model,timeoutMs:workerTimeoutMs});
    if(result.status==="idle")break;
    outcomes.push(result);
  }
  return {orchestrationId:submitted.orchestrationId,planned:submitted.queuedCount,processed:outcomes.length,outcomes,status:outcomes.some(x=>x.status==="failed")?"partial":"cycle-finished"};
}
