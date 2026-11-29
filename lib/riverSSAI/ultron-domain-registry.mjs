/**
 * Deterministic domain routing for Nova / MegaUltron / PowerTron / SpaceTron.
 * This is a routing catalogue, not an autonomous agent or access-control bypass.
 */
export const DOMAIN_REGISTRY = Object.freeze([
 {id:"cyber-defense",aliases:["cybersecurity","hacker","hackers","attack","attacco","attacchi","malware","phishing","ransomware","firewall","intrusion"],specialist:"PowerTron",safety:"defensive",sourceRequired:true,capabilities:["threat-triage","secure-design","incident-response","authorized-lab-testing","risk-assessment"],limits:["no-unauthorized-access","no-malware-deployment","no-credential-theft"]},
 {id:"engineering",aliases:["engineering","progettare","design","schema","esploso","mechanical","meccanica","electronics","elettronica","robot","robotics","robotica"],specialist:"MegaUltron",safety:"dual-use-review",sourceRequired:false,capabilities:["concept-design","schematics","simulation-planning","calculations","failure-analysis"],limits:["safety-review-required","no-harmful-weaponization"]},
 {id:"space-science",aliases:["space","spazio","astronomy","astronomia","planet","pianeta","orbital","orbitale","satellite"],specialist:"SpaceTron",safety:"science-civilian",sourceRequired:true,capabilities:["astronomy","planetary-science","orbital-basics","space-systems-civilian"],limits:["no-targeting-or-weaponization"]},
 {id:"finance",aliases:["finance","finanza","bank","banca","banking","investment","investimento","economy","economia"],specialist:"MegaUltron",safety:"financial-analysis",sourceRequired:true,capabilities:["financial-literacy","risk-analysis","fraud-prevention","modeling"],limits:["no-bank-intrusion","no-fraud"]},
 {id:"math-science",aliases:["math","matematica","calculus","calcolo","physics","fisica","chemistry","chimica","statistics","statistica"],specialist:"MegaUltron",safety:"research",sourceRequired:false,capabilities:["symbolic-planning","numerical-analysis","proof-assistance","simulation"]},
 {id:"history-geography",aliases:["history","storia","geography","geografia","culture","cultural"],specialist:"Nova",safety:"research",sourceRequired:true,capabilities:["historical-context","geospatial-literacy","source-comparison"]},
 {id:"aerospace",aliases:["aerospace","aerospaziale","aviation","aviazione","aircraft","aereo"],specialist:"SpaceTron",safety:"dual-use-review",sourceRequired:false,capabilities:["civil-aerospace-design","systems-analysis","maintenance-and-safety"],limits:["no-weaponization"]},
 {id:"general",aliases:[],specialist:"Nova",safety:"general",sourceRequired:false,capabilities:["research","planning","synthesis"]}
]);
const norm=s=>String(s??"").toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").trim();
export function routeUltronQuery(query){
 const q=norm(query); if(!q) return {query:"",routes:[DOMAIN_REGISTRY.at(-1)],specialists:["Nova"],sourceRequired:false};
 const matched=DOMAIN_REGISTRY.filter(d=>d.id!=="general"&&d.aliases.some(a=>q.includes(norm(a))));
 const routes=matched.length?matched:[DOMAIN_REGISTRY.at(-1)];
 return {query:String(query),routes,specialists:[...new Set(routes.map(r=>r.specialist))],sourceRequired:routes.some(r=>r.sourceRequired), safety:routes.map(r=>r.safety)};
}
export function makeUltronResponseContract({question,route=routeUltronQuery(question)}={}){
 return {system:"Nova coordinates specialist routing; MegaUltron handles multidisciplinary engineering; PowerTron focuses on defensive cybersecurity; SpaceTron on civilian aerospace and space science.",question:String(question??""),routes:route.routes.map(r=>({domain:r.id,specialist:r.specialist,capabilities:r.capabilities,limits:r.limits??[]})),requiredOutput:["answer","sources_or_basis","assumptions","calculations_if_any","uncertainty","safety_review","verification_steps"],rules:["separate facts from estimates and proposals","cite sources for consequential or current claims","no unauthorized access or real-world action","bounded task and resource limits","human approval for irreversible or external actions"]};
}
