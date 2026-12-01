import { planTask } from "./planner.mjs"; import { createWorkItem } from "./workLedger.mjs"; import { createPersistentLedger } from "./persistentLedger.mjs";
export async function startAutonomousRuntime({ledgerPath,execute,repair,maxRetries=2}={}){
 if(!ledgerPath||!execute) throw new Error("persistent ledger path and executor required");
 if(!Number.isInteger(maxRetries)||maxRetries<0) throw new Error("maxRetries must be non-negative integer");
 const ledger=await createPersistentLedger(ledgerPath);
 return async function run(task){
  const planned=planTask(task); if(planned.status!=="ready") return {status:"blocked",reason:"approval_required",planned};
  const item=createWorkItem({id:task.id,title:task.title,acceptanceCriteria:task.acceptanceCriteria??[],risk:task.risk??"low"});
  await ledger.append({id:item.id,type:"task_started",task,planned});
  let last,workingTask={...task};
  for(let attempt=0;attempt<=maxRetries;attempt++){
   await ledger.append({id:item.id,type:"attempt",attempt});
   try { last=await execute({...workingTask,attempt,repairContext:workingTask.repairContext});
    if(last?.testsPassed===true&&last?.acceptancePassed===true){await ledger.append({id:item.id,type:"completed",attempt,result:last});return {status:"completed",attempt,result:last};}
    await ledger.append({id:item.id,type:"failure",attempt,result:last});
    if(attempt<maxRetries&&repair){const repaired=await repair({task:workingTask,result:last,attempt});await ledger.append({id:item.id,type:"repair",attempt,repaired});
     if(repaired?.retry===false)break;
     if(repaired?.updatedTask && typeof repaired.updatedTask==="object"){workingTask={...workingTask,...repaired.updatedTask};}
     else if(repaired?.repairContext!==undefined){workingTask={...workingTask,repairContext:repaired.repairContext};}
     else if(repaired?.retry===true){workingTask={...workingTask,repairContext:repaired};}
    }
   }catch(error){last={failure:error.message,retryable:true};await ledger.append({id:item.id,type:"failure",attempt,result:last});}
  }
  await ledger.append({id:item.id,type:"blocked",result:last}); return {status:"blocked",result:last,attempts:maxRetries+1};
 };
}
