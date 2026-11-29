import {buildSupremePlan} from "./supreme-orchestrator.mjs";
import {retrieveLocalKnowledge} from "./local-knowledge-retrieval.mjs";

/** Assemble a bounded SUPREME work plan with local lexical evidence context. */
export function prepareSupremeWork(input,{chunks=[],limits={},retrieval={}}={}){
 const plan=buildSupremePlan(input,{limits});
 const evidence=retrieveLocalKnowledge(plan.question,chunks,retrieval);
 return {
  ...plan,
  evidenceContext:evidence,
  evidenceSummary:{count:evidence.length,hasEvidence:evidence.length>0,unverifiedCount:evidence.filter(e=>e.verificationStatus==="unverified").length},
  executionState:"prepared-not-executed",
  nextRequirement:"A runtime/model adapter and worker integration are required before execution."
 };
}
