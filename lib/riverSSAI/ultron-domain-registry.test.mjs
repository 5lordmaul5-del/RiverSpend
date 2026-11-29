import test from "node:test";
import assert from "node:assert/strict";
import {routeUltronQuery,makeUltronResponseContract,DOMAIN_REGISTRY} from "./ultron-domain-registry.mjs";
test("routes defensive cyber queries to PowerTron",()=>{const r=routeUltronQuery("analizza un attacco ransomware e proteggi il sistema");assert.ok(r.specialists.includes("PowerTron"));assert.equal(r.sourceRequired,true);});
test("space and engineering query routes to SpaceTron and MegaUltron",()=>{const r=routeUltronQuery("progettazione robotica e satellite nello spazio");assert.ok(r.specialists.includes("MegaUltron"));assert.ok(r.specialists.includes("SpaceTron"));});
test("financial fraud prevention is analysis not intrusion",()=>{const r=routeUltronQuery("analisi sicurezza bancaria e prevenzione frodi");assert.ok(r.routes.some(x=>x.id==="finance"));assert.ok(r.routes.some(x=>x.id==="cyber-defense"));});
test("contract has limits and verification sections",()=>{const c=makeUltronResponseContract({question:"calcolo matematico"});assert.ok(c.requiredOutput.includes("verification_steps"));assert.ok(c.rules.some(x=>x.includes("unauthorized")));});
test("registry has a general fallback",()=>{assert.equal(routeUltronQuery("xyz").routes[0].id,"general");assert.ok(DOMAIN_REGISTRY.length>=7);});
