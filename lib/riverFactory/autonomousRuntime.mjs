import { planTask } from "./planner.mjs";
import { createPersistentLedger } from "./persistentLedger.mjs";
export async function startAutonomousRuntime({ledgerPath,execute,repair,maxRetries=2}={}) {
 if(!ledgerPath||typeof execute!=="function") throw new Error("persistent ledger path and executor required");
 if(!Number.isInteger(maxRetries)||maxRetries<0) throw new Error("maxRetries must be a non-negative integer");
 const ledger=await createPersistentLedger(ledgerPath);
 return async function run(task) {
  const planned=planTask(task), prior=ledger.get(task.id), completion=prior.find(event=>event.type==="completed");
  if(completion) return {status:"completed",recovered:true,attempt:completion.attempt,result:completion.result};
  if(planned.status!=="ready"){await ledger.append({id:task.id,type:"approval_required",task,policy:planned.policy});return {status:"blocked",reason:"approval_required",planned};}
  if(!prior.length) await ledger.append({id:task.id,type:"task_started",task,planned});
  const attemptsAlreadyRecorded=prior.filter(event=>event.type==="attempt").length; let last;
  for(let attempt=attemptsAlreadyRecorded;attempt<attemptsAlreadyRecorded+maxRetries+1;attempt++){
   await ledger.append({id:task.id,type:"attempt",attempt});
   try {last=await execute({...task,attempt});} catch(error){last={testsPassed:false,acceptancePassed:false,failure:error?.message??String(error),retryable:true};}
   if(last?.testsPassed===true&&last?.acceptancePassed===true){await ledger.append({id:task.id,type:"completed",attempt,result:last});return {status:"completed",attempt,result:last};}
   await ledger.append({id:task.id,type:"failure",attempt,result:last});
   if(attempt<attemptsAlreadyRecorded+maxRetries&&repair){
    try {const repaired=await repair({task,result:last,attempt});await ledger.append({id:task.id,type:"repair",attempt,repaired});if(repaired?.retry===false)break;}
    catch(error){await ledger.append({id:task.id,type:"repair_error",attempt,failure:error?.message??String(error)});}
   }
  }
  await ledger.append({id:task.id,type:"blocked",result:last});return {status:"blocked",result:last,attempts:maxRetries+1};
 };
}
