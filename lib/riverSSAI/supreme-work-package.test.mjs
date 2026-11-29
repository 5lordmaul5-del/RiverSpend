import test from "node:test";
import assert from "node:assert/strict";
import {prepareSupremeWork} from "./supreme-work-package.mjs";
test("combines bounded planning and local evidence retrieval without execution",()=>{const p=prepareSupremeWork("analisi sicurezza RiverCloud",{chunks:[{text:"RiverCloud security review",source_id:12,verification_status:"reviewed"}]});assert.ok(p.steps.length>0);assert.equal(p.evidenceContext.length,1);assert.equal(p.evidenceSummary.count,1);assert.equal(p.executionState,"prepared-not-executed");});
test("works with empty evidence library",()=>{const p=prepareSupremeWork("astronomia",{chunks:[]});assert.equal(p.evidenceSummary.hasEvidence,false);});
