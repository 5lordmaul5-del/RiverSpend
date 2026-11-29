/**
 * Bounded task fan-out for RiverSSAI virtual agent descriptors.
 * Scheduling only: no external side effects or model calls.
 */
import { createReplicaBatch, descriptorFor } from "./billion-agent-catalog.mjs";

export const MAX_TASKS_PER_PLAN = 30;
const allowed = new Set(["research","build","review","test","summarize","risk-check"]);

export function planTaskTree({ rootIndex=0, taskType="research", depth=1, fanout=3, maxNodes=30 }={}) {
  if (!allowed.has(taskType)) throw new Error("Unsupported task type");
  for (const [v,n] of [[depth,"depth"],[fanout,"fanout"],[maxNodes,"maxNodes"]]) {
    if (!Number.isSafeInteger(v)||v<1) throw new Error("Invalid "+n);
  }
  if (maxNodes>MAX_TASKS_PER_PLAN || depth>5 || fanout>MAX_TASKS_PER_PLAN) throw new Error("Plan exceeds hard limits");
  const nodes=[], queue=[{index:rootIndex,level:0,parent:null}];
  while(queue.length && nodes.length<maxNodes){
    const current=queue.shift(), agent=descriptorFor(current.index);
    nodes.push({id:agent.id,parent:current.parent,level:current.level,taskType,status:"planned"});
    if(current.level<depth && nodes.length<maxNodes){
      const count=Math.min(fanout,maxNodes-nodes.length);
      const children=createReplicaBatch({parentIndex:current.index,count,batchLimit:MAX_TASKS_PER_PLAN});
      for(const child of children)queue.push({index:child.index,level:current.level+1,parent:agent.id});
    }
  }
  return {root:descriptorFor(rootIndex).id,taskType,nodes,limits:{depth,fanout,maxNodes},status:"plan-only"};
}
