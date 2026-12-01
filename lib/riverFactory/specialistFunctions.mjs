import { getTeam } from "./teamRegistry.mjs";
import { evaluateTaskPolicy } from "./policy.mjs";
import { planTask } from "./planner.mjs";

/** Role-specific, deterministic work preparation/validation primitives.
 * Actual code execution or model calls are injected through adapters.
 */
const roleRules = {
 architect: (task) => ({ role:"architect", output:"architecture_plan", checklist:["scope","dependencies","interfaces","risks","acceptance_criteria"], task }),
 builder: (task) => ({ role:"builder", output:"implementation_request", checklist:["files_to_change","implementation","tests"], task }),
 qa: (task,result) => ({ role:"qa", output:"verification", passed:result?.testsPassed===true && result?.acceptancePassed===true, evidence:result?.evidence ?? [], task }),
 fortress: (task) => ({ role:"fortress", output:"security_review", checklist:["authorization","input_validation","secrets","least_privilege","unsafe_actions"], policy:evaluateTaskPolicy(task), task }),
 fix: (task,result) => ({ role:"fix", output:"repair_plan", failure:result?.failure ?? "unspecified", retryable:result?.retryable===true, task }),
 integrator: (task,result) => ({ role:"integrator", output:"integration_check", checks:["interface_compatibility","dependency_consistency","conflict_check"], result, task }),
 ops: (task,result) => ({ role:"ops", output:"operational_readiness", checks:["healthcheck","logs","rollback_plan","monitoring"], result, task })
};
export function prepareTeamWork(teamId,task,result) {
 const team=getTeam(teamId); if(!team) throw new Error("unknown specialist team");
 return roleRules[teamId](task,result);
}
export function runSpecialist(teamId,task,adapters={}) {
 const team=getTeam(teamId); if(!team) throw new Error("unknown specialist team");
 const prepared=prepareTeamWork(teamId,task,adapters.previousResult);
 const handler=adapters.handlers?.[teamId];
 if(!handler) return {team:teamId,status:"prepared",prepared,execution:"adapter_not_connected"};
 return Promise.resolve(handler({team,task,prepared,previousResult:adapters.previousResult})).then(result=>({team:teamId,status:"executed",prepared,result}));
}
export async function runSpecialistPipeline(task,adapters={}) {
 const planned=planTask(task); if(planned.status!=="ready") return {status:planned.status,planned,reason:"approval_required"};
 const order=["architect","fortress","builder","qa","fix","integrator","ops"];
 const results=[];
 let previousResult;
 for(const teamId of order){
  const step=await runSpecialist(teamId,task,{...adapters,previousResult});
  results.push(step); previousResult=step.result ?? step.prepared;
  if(step.status==="prepared" && adapters.requireExecution===true) return {status:"blocked",planned,results,reason:"specialist_adapter_missing"};
 }
 return {status:results.every(x=>x.status==="executed")?"executed":"prepared",planned,results};
}
