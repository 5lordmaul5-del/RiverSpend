/**
 * RiverSSAI SUPREME: bounded top-level orchestration contract.
 * Pure deterministic routing/planning; no external actions or model calls.
 */
import { routeUltronQuery } from "./ultron-domain-registry.mjs";
const DEFAULTS=Object.freeze({maxSpecialists:4,maxSteps:8,maxDepth:2,maxChars:12000});
const ROLE_CAPABILITIES=Object.freeze({
 Nova:["coordination","synthesis","verification"],
 MegaUltron:["engineering","mathematics","general-science","design-analysis"],
 PowerTron:["defensive-cybersecurity","incident-analysis","authorized-lab-security"],
 SpaceTron:["space-science","civil-aerospace","astronomy"],
});
const norm=s=>String(s??"").trim();
export function buildSupremePlan(input,{limits={}}={}){
 const question=norm(input); if(!question) throw new TypeError("question must be non-empty");
 const bounds={...DEFAULTS,...limits};
 for(const k of Object.keys(DEFAULTS)) if(!Number.isInteger(bounds[k])||bounds[k]<1||bounds[k]>DEFAULTS[k]*4) throw new RangeError("invalid bound: "+k);
 const boundedQuestion=question.slice(0,bounds.maxChars);
 const routed=routeUltronQuery(boundedQuestion);
 const selected=[...new Set([...routed.specialists,"Nova"])].slice(0,bounds.maxSpecialists);
 const roles=selected.map(name=>({name,capabilities:ROLE_CAPABILITIES[name]??["research"],constraints:name==="PowerTron"?["defensive-only","authorization-required"]:name==="SpaceTron"?["civilian-and-scientific-scope"]:["bounded-analysis"]}));
 const steps=[
 {id:"intake",owner:"Nova",task:"Identify objective, constraints and success criteria."},
 {id:"route",owner:"Nova",task:"Select specialist domains and bounded work packages."},
 ...roles.filter(r=>r.name!=="Nova").map((r,i)=>({id:"specialist-"+(i+1),owner:r.name,task:"Produce bounded analysis, assumptions, evidence needs and verification steps."})),
 {id:"review",owner:"Nova",task:"Check contradictions, safety boundaries, uncertainty and evidence quality."},
 {id:"synthesis",owner:"Nova",task:"Produce consolidated answer and actionable next steps."}
 ].slice(0,bounds.maxSteps);
 return {system:"RiverSSAI SUPREME",version:"0.1.1",question:boundedQuestion,questionTruncated:boundedQuestion.length<question.length,plan:{maxSteps:bounds.maxSteps,maxDepth:bounds.maxDepth,maxSpecialists:bounds.maxSpecialists,maxChars:bounds.maxChars},specialists:roles,steps,sourceRequired:routed.sourceRequired,guardrails:["no unauthorized system access","no real-world external actions","no credential handling or financial transactions","defensive cybersecurity only","dual-use review for engineering/aerospace","human approval for irreversible operations"],deliverable:["answer","evidence-or-basis","assumptions","calculations","uncertainty","verification","next-steps"]};
}
export function supremeStatus(){
 return {name:"RiverSSAI SUPREME",version:"0.1.1",state:"planning-contract",executionEnabled:false,capabilities:Object.keys(ROLE_CAPABILITIES),limits:DEFAULTS};
}
