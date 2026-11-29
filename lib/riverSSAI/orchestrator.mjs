/** Orchestration bridge: bounded planner -> durable queue -> memory handoff. */
import { randomUUID } from "node:crypto";
import { planTaskTree } from "./task-tree-planner.mjs";
import { enqueueTask, saveOperationalMemory } from "./operational-memory.mjs";

export async function submitOrchestration(db,{taskType="research",rootIndex=0,depth=1,fanout=2,maxNodes=10,scope="global",brief=""}={}){
  if(typeof brief!=="string"||brief.length>4000)throw new Error("Invalid brief");
  const plan=planTaskTree({rootIndex,taskType,depth,fanout,maxNodes});
  const orchestrationId=randomUUID();
  // Persist in parent-first order; node parents may refer to IDs from earlier entries.
  const idMap=new Map();
  for(const node of plan.nodes){
    const id=randomUUID();idMap.set(node.id,id);
    await enqueueTask(db,{id,parentId:node.parent?idMap.get(node.parent):null,agentId:node.id,taskType,payload:{orchestrationId,scope,brief,level:node.level,agentDescriptorId:node.id},maxAttempts:3});
  }
  await saveOperationalMemory(db,{scope,kind:"orchestration",title:"Orchestration submitted",content:`Orchestration ${orchestrationId}: ${plan.nodes.length} bounded tasks planned for ${taskType}.`,tags:["orchestration","queue"],importance:4});
  return {orchestrationId,plan,queuedCount:plan.nodes.length,status:"queued"};
}
