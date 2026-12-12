import test from 'node:test';
import assert from 'node:assert/strict';
import { createRiverDbSignalsStore } from './space-signals-store.mjs';

const USER='11111111-1111-4111-8111-111111111111';
const CONV='22222222-2222-4222-8222-222222222222';
const MSG='33333333-3333-4333-8333-333333333333';
const CLIENT='44444444-4444-4444-8444-444444444444';
const principal={authenticated:true,userId:USER};
function poolFor(handler) {
 const calls=[];
 return {calls, async query(sql,values=[]){calls.push({sql,values});return handler(sql,values);}, async connect(){return {query:async(sql,values=[])=>{calls.push({sql,values});return handler(sql,values);},release(){}};}};
}

test('message send is idempotent for a sender-scoped client message id',async()=>{
 const pool=poolFor(async sql=>sql.includes('INSERT INTO signals.messages')?{rows:[{id:MSG,conversation_id:CONV,sender_id:USER}]}:{rows:[]});
 const store=createRiverDbSignalsStore({pool});
 const result=await store.sendMessage(principal,{conversationId:CONV,body:'hello',clientMessageId:CLIENT});
 assert.equal(result.duplicate,false);
 assert.deepEqual(pool.calls[0].values,[CONV,USER,'hello','text',null,null,null,null,'{}',CLIENT]);
 assert.match(pool.calls[0].sql,/ON CONFLICT \(sender_id, client_message_id\)/);
 assert.match(pool.calls[0].sql,/left_at IS NULL/);
});

test('retry returns the original message instead of creating a duplicate',async()=>{
 let insert=true;
 const pool=poolFor(async sql=>{
  if(sql.includes('INSERT INTO signals.messages')) { if(insert){insert=false;return {rows:[{id:MSG,conversation_id:CONV}]};} return {rows:[]};}
  if(sql.includes('SELECT id, conversation_id')) return {rows:[{id:MSG,conversation_id:CONV}]};
  return {rows:[]};
 });
 const store=createRiverDbSignalsStore({pool});
 await store.sendMessage(principal,{conversationId:CONV,body:'hello',clientMessageId:CLIENT});
 const retry=await store.sendMessage(principal,{conversationId:CONV,body:'hello',clientMessageId:CLIENT});
 assert.equal(retry.id,MSG); assert.equal(retry.duplicate,true);
});

test('message edit is restricted to sender, active member and undeleted text',async()=>{
 const pool=poolFor(async sql=>sql.includes('UPDATE signals.messages msg')?{rows:[{id:MSG,body:'updated'}]}:{rows:[]});
 const store=createRiverDbSignalsStore({pool});
 const result=await store.editMessage(principal,MSG,' updated ');
 assert.equal(result.body,'updated');
 assert.match(pool.calls[0].sql,/msg\.sender_id = \$2/);
 assert.match(pool.calls[0].sql,/msg\.deleted_at IS NULL/);
 assert.match(pool.calls[0].sql,/cm\.left_at IS NULL/);
});

test('message delete is a soft tombstone and clears attachment references',async()=>{
 const pool=poolFor(async sql=>sql.includes('UPDATE signals.messages msg')?{rows:[{id:MSG,deleted_at:'now'}]}:{rows:[]});
 const store=createRiverDbSignalsStore({pool});
 await store.deleteMessage(principal,MSG);
 assert.match(pool.calls[0].sql,/deleted_at = now\(\)/);
 assert.match(pool.calls[0].sql,/attachment_path = NULL/);
 assert.match(pool.calls[0].sql,/metadata = '\{\}'::jsonb/);
 assert.doesNotMatch(pool.calls[0].sql,/DELETE FROM signals\.messages/);
});

test('conversation read marks all incoming messages and unread query is principal-scoped',async()=>{
 const pool=poolFor(async sql=>sql.includes('INSERT INTO signals.message_reads')?{rows:[{message_id:MSG},{message_id:CLIENT}]}:sql.includes('SELECT msg.conversation_id')?{rows:[{conversation_id:CONV,unread_count:2}]}:{rows:[]});
 const store=createRiverDbSignalsStore({pool});
 const marked=await store.markConversationRead(principal,CONV);
 assert.equal(marked.markedCount,2);
 assert.deepEqual(pool.calls[0].values,[CONV,USER]);
 const unread=await store.getUnreadCounts(principal);
 assert.equal(unread[0].unread_count,2);
 assert.deepEqual(pool.calls[1].values,[USER]);
});
