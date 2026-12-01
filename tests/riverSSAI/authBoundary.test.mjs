import test from "node:test";
import assert from "node:assert/strict";
import { authorizeToolRequest, authorizedToolRequest } from "../../lib/riverSSAI/authBoundary.mjs";

function client({user=null, authError=null, tier=null, ownerError=null}={}) {
  const calls=[];
  const c={
    auth:{getUser:async token=>{calls.push(["getUser",token]);return {data:{user},error:authError}}},
    from(table){calls.push(["from",table]);return {
      select(cols){calls.push(["select",cols]);return this},
      eq(key,val){calls.push(["eq",key,val]);return this},
      maybeSingle:async()=>({data:tier?{tier}:null,error:ownerError})
    }}
  };
  return {c,calls};
}
test("case 1: missing token returns 401 without auth call",async()=>{
 const {c,calls}=client();const r=await authorizeToolRequest(c,"");
 assert.equal(r.status,401);assert.equal(calls.length,0);
});
test("case 2: invalid token returns 401 and never checks owner",async()=>{
 const {c,calls}=client({authError:{message:"bad token"}});
 const r=await authorizeToolRequest(c,"invalid");
 assert.equal(r.status,401);assert.equal(calls.some(x=>x[0]==="from"),false);
});
test("case 3: authenticated non-owner returns 403",async()=>{
 const {c,calls}=client({user:{id:"user-2"},tier:"free"});
 const r=await authorizeToolRequest(c,"valid-nonowner");
 assert.equal(r.status,403);assert.equal(calls.some(x=>x[0]==="from"),true);
});
test("case 4: owner reaches read-only text_preview tool",async()=>{
 const {c,calls}=client({user:{id:"owner-1"},tier:"nova_ultra_power_mega"});
 const r=await authorizedToolRequest(c,"valid-owner",{toolInvocation:{name:"text_preview",args:{text:"test E2E"}}});
 assert.equal(r.status,200);assert.match(r.body.toolResult.data.preview,/test E2E/);
 assert.equal(calls.some(x=>x[0]==="from"),true);
});
test("owner access query errors fail closed",async()=>{
 const {c}=client({user:{id:"owner-1"},tier:"nova_ultra_power_mega",ownerError:{message:"db error"}});
 const r=await authorizeToolRequest(c,"valid-owner");assert.equal(r.status,403);
});
