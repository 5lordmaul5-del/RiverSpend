import test from 'node:test';
import assert from 'node:assert/strict';
import { mapRiverDbError } from '../../../lib/riverdb/signals-runtime.mjs';

test('RiverDB API maps missing runtime configuration to a safe 503', () => {
  assert.deepEqual(mapRiverDbError({ code: 'riverdb_not_configured' }), {
    status: 503,
    message: 'RiverDB non è ancora collegato a questo ambiente.'
  });
});

test('RiverDB API does not expose database errors to callers', () => {
  assert.deepEqual(mapRiverDbError({ code: 'ECONNREFUSED', message: 'secret host detail' }), {
    status: 503,
    message: 'RiverDB non è al momento raggiungibile.'
  });
});

test('RiverDB API maps authorization failures without leaking SQL details', () => {
  assert.deepEqual(mapRiverDbError({ code: '42501', detail: 'private database detail' }), {
    status: 403,
    message: 'Non hai accesso a questa conversazione.'
  });
});

import { createSignalsHandler } from './space-signals-handler.mjs';
// Handler-level tests exercise the actual routing and response contract.
const endpointUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const endpointConversationId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const endpointMessageId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
function endpointResponse() { return { headers: {}, statusCode: 200, body: undefined, setHeader(k,v){this.headers[k]=v;}, status(c){this.statusCode=c;return this;}, json(b){this.body=b;return this;} }; }
function endpointSetup(overrides={}) { const calls=[]; const store={ async resolveIdentity(v){calls.push(['identity',v]);return {userId:endpointUserId};}, async isActiveConversationMember(p,id){calls.push(['activeMember',p,id]);return true;}, async getMessageAttachment(p,id){calls.push(['attachment',p,id]);return {id,conversation_id:endpointConversationId,sender_id:endpointUserId,attachment_path:endpointConversationId+'/verified-subject/photo.webp'};}, async listConversations(p,o){calls.push(['list',p,o]);return [{id:endpointConversationId}];}, async listMessages(p,id,o){calls.push(['messages',p,id,o]);return [{id:endpointMessageId}];}, async syncMessages(p,id,o){calls.push(['syncMessages',p,id,o]);return {messages:[{id:endpointMessageId}],serverTime:'2026-12-07T12:00:00.000Z'};}, async sendMessage(p,v){calls.push(['send',p,v]);return {id:endpointMessageId,...v};}, async markMessageRead(p,id){calls.push(['read',p,id]);return {marked:true};}, async editMessage(p,id,body){calls.push(['edit',p,id,body]);return {id,body};}, async deleteMessage(p,id){calls.push(['delete',p,id]);return {id,deleted:true};}, async markConversationRead(p,id){calls.push(['readConversation',p,id]);return {markedCount:2};}, async getUnreadCounts(p){calls.push(['unread',p]);return [{conversation_id:endpointConversationId,unread_count:3}];}, async createDirectConversation(p,id){calls.push(['direct',p,id]);return {id:endpointConversationId,created:true};}, async createGroupConversation(p,v){calls.push(['group',p,v]);return {id:endpointConversationId,created:true};}, async listConversationMembers(p,id){calls.push(['members',p,id]);return [{user_id:endpointUserId}];}, async addConversationMembers(p,id,ids){calls.push(['addMembers',p,id,ids]);return {added:ids.length};}, async removeConversationMember(p,id,member){calls.push(['removeMember',p,id,member]);return {removed:true};}, async setConversationMemberRole(p,id,member,role){calls.push(['role',p,id,member,role]);return {user_id:member,member_role:role};}, async leaveConversation(p,id){calls.push(['leave',p,id]);return {left:true};}, async transferConversationOwnership(p,id,next){calls.push(['ownership',p,id,next]);return {owner_id:next};} }; return {calls, handler:createSignalsHandler({authenticate:async()=>({user:{id:'verified-subject'}}),getStore:async()=>store,mapError:(e)=>({status:e?.code==='42501'?403:503,message:'Servizio non disponibile.'}),...overrides})}; }
test('endpoint: rejects missing auth before accessing the database', async()=>{let opened=false;const {handler}=endpointSetup({authenticate:async()=>({user:null,error:'missing'}),getStore:async()=>{opened=true;}});const res=endpointResponse();await handler({method:'GET',query:{action:'conversations'},headers:{}},res);assert.equal(res.statusCode,401);assert.equal(opened,false);assert.equal(res.headers['Cache-Control'],'no-store');});
test('endpoint: enforces route and HTTP method allowlists', async()=>{const {handler}=endpointSetup();const no=endpointResponse();await handler({method:'GET',query:{action:'admin'},headers:{}},no);assert.equal(no.statusCode,404);const method=endpointResponse();await handler({method:'DELETE',query:{action:'messages'},headers:{}},method);assert.equal(method.statusCode,405);assert.equal(method.headers.Allow,'GET, POST');});
test('endpoint: lists conversations for verified identity', async()=>{const {handler,calls}=endpointSetup();const res=endpointResponse();await handler({method:'GET',query:{action:'conversations',limit:'25'},headers:{}},res);assert.equal(res.statusCode,200);assert.equal(calls[0][1].subject,'verified-subject');assert.equal(calls[1][2].limit,25);});
test('endpoint: rejects invalid page size', async()=>{const {handler,calls}=endpointSetup();const res=endpointResponse();await handler({method:'GET',query:{action:'messages',conversationId:endpointConversationId,limit:'101'},headers:{}},res);assert.equal(res.statusCode,400);assert.equal(calls.length,1);});
test('endpoint: sends with verified principal and ignores spoofed browser identity', async()=>{const {handler,calls}=endpointSetup();const res=endpointResponse();await handler({method:'POST',query:{action:'messages'},headers:{},body:{conversationId:endpointConversationId,body:'hello',userId:'spoofed',authenticated:true}},res);assert.equal(res.statusCode,201);assert.equal(calls[1][1].userId,endpointUserId);assert.equal(calls[1][2].body,'hello');});
test('endpoint: resolves a verified Supabase contact before creating a direct conversation', async()=>{const externalId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';const internalId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';const {handler,calls}=endpointSetup({resolveContact:async({subject,requester})=>{assert.equal(subject,externalId);assert.equal(requester.id,'verified-subject');return internalId;}});const res=endpointResponse();await handler({method:'POST',query:{action:'direct'},headers:{},body:{otherUserId:externalId}},res);assert.equal(res.statusCode,201);assert.deepEqual(calls[1],['direct',{authenticated:true,userId:endpointUserId,subject:'verified-subject'},internalId]);});
test('endpoint: rejects an unknown verified contact without creating a conversation', async()=>{const {handler,calls}=endpointSetup({resolveContact:async()=>null});const res=endpointResponse();await handler({method:'POST',query:{action:'direct'},headers:{},body:{otherUserId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'}},res);assert.equal(res.statusCode,404);assert.equal(calls.length,1);});
test('endpoint: marks read for authenticated principal', async()=>{const {handler,calls}=endpointSetup();const res=endpointResponse();await handler({method:'POST',query:{action:'read'},headers:{},body:{messageId:endpointMessageId}},res);assert.equal(res.statusCode,200);assert.deepEqual(calls[1],['read',{authenticated:true,userId:endpointUserId,subject:'verified-subject'},endpointMessageId]);});
test('endpoint: maps database authorization failure without leaking SQL details', async()=>{const {handler}=endpointSetup({getStore:async()=>({resolveIdentity:async()=>{const e=new Error('private SQL detail');e.code='42501';throw e;}})});const res=endpointResponse();await handler({method:'GET',query:{action:'conversations'},headers:{}},res);assert.equal(res.statusCode,403);assert.doesNotMatch(JSON.stringify(res.body),/private SQL detail/);});

test('endpoint: creates a direct conversation using the verified principal', async()=>{const {handler,calls}=endpointSetup();const res=endpointResponse();await handler({method:'POST',query:{action:'direct'},headers:{},body:{otherUserId:endpointMessageId,userId:'spoofed'}},res);assert.equal(res.statusCode,201);assert.equal(calls[1][0],'direct');assert.equal(calls[1][1].userId,endpointUserId);assert.equal(calls[1][2],endpointMessageId);});
test('endpoint: creates groups and manages membership through authenticated routes', async()=>{const {handler,calls}=endpointSetup();const group=endpointResponse();await handler({method:'POST',query:{action:'groups'},headers:{},body:{name:'Crew',memberIds:[endpointMessageId]}},group);assert.equal(group.statusCode,201);assert.equal(calls[1][0],'group');const add=endpointResponse();await handler({method:'POST',query:{action:'members'},headers:{},body:{conversationId:endpointConversationId,memberIds:[endpointMessageId]}},add);assert.equal(add.statusCode,200);assert.equal(calls.at(-1)[0],'addMembers');});
test('endpoint: exposes role, leave and ownership actions without accepting caller identity', async()=>{const {handler,calls}=endpointSetup();const role=endpointResponse();await handler({method:'PATCH',query:{action:'member'},headers:{},body:{conversationId:endpointConversationId,memberId:endpointMessageId,role:'admin',userId:'spoofed'}},role);assert.equal(role.statusCode,200);assert.equal(calls.at(-1)[1].userId,endpointUserId);const leave=endpointResponse();await handler({method:'POST',query:{action:'leave'},headers:{},body:{conversationId:endpointConversationId}},leave);assert.equal(leave.statusCode,200);const ownership=endpointResponse();await handler({method:'POST',query:{action:'ownership'},headers:{},body:{conversationId:endpointConversationId,newOwnerId:endpointMessageId}},ownership);assert.equal(ownership.statusCode,200);});

test('endpoint: exposes edit, delete, bulk read and unread counts for verified identity', async()=>{
 const {handler,calls}=endpointSetup();
 const edit=endpointResponse(); await handler({method:'PATCH',query:{action:'message'},headers:{},body:{messageId:endpointMessageId,body:'edited',userId:'spoofed'}},edit);
 assert.equal(edit.statusCode,200); assert.equal(calls.at(-1)[1].userId,endpointUserId);
 const del=endpointResponse(); await handler({method:'DELETE',query:{action:'message'},headers:{},body:{messageId:endpointMessageId}},del);
 assert.equal(del.statusCode,200); assert.equal(calls.at(-1)[0],'delete');
 const read=endpointResponse(); await handler({method:'POST',query:{action:'read-conversation'},headers:{},body:{conversationId:endpointConversationId}},read);
 assert.equal(read.statusCode,200); assert.equal(calls.at(-1)[0],'readConversation');
 const unread=endpointResponse(); await handler({method:'GET',query:{action:'unread'},headers:{}},unread);
 assert.equal(unread.statusCode,200); assert.equal(calls.at(-1)[0],'unread');
});


test('endpoint: resolves verified Supabase identities for every group membership mutation', async () => {
 const externalId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const internalId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 const resolver=async({subject})=>subject===externalId?internalId:null;
 const {handler,calls}=endpointSetup({resolveContact:resolver});
 const add=endpointResponse();
 await handler({method:'POST',query:{action:'members'},headers:{},body:{conversationId:endpointConversationId,memberIds:[externalId]}},add);
 assert.equal(add.statusCode,200);
 assert.deepEqual(calls.at(-1),['addMembers',{authenticated:true,userId:endpointUserId,subject:'verified-subject'},endpointConversationId,[internalId]]);
 const remove=endpointResponse();
 await handler({method:'DELETE',query:{action:'member'},headers:{},body:{conversationId:endpointConversationId,memberId:externalId}},remove);
 assert.equal(remove.statusCode,200);
 assert.deepEqual(calls.at(-1),['removeMember',{authenticated:true,userId:endpointUserId,subject:'verified-subject'},endpointConversationId,internalId]);
 const role=endpointResponse();
 await handler({method:'PATCH',query:{action:'member'},headers:{},body:{conversationId:endpointConversationId,memberId:externalId,role:'admin'}},role);
 assert.equal(role.statusCode,200);
 assert.deepEqual(calls.at(-1),['role',{authenticated:true,userId:endpointUserId,subject:'verified-subject'},endpointConversationId,internalId,'admin']);
 const ownership=endpointResponse();
 await handler({method:'POST',query:{action:'ownership'},headers:{},body:{conversationId:endpointConversationId,newOwnerId:externalId}},ownership);
 assert.equal(ownership.statusCode,200);
 assert.deepEqual(calls.at(-1),['ownership',{authenticated:true,userId:endpointUserId,subject:'verified-subject'},endpointConversationId,internalId]);
});

test('endpoint: refuses unknown external group members before mutating RiverDB', async () => {
 const {handler,calls}=endpointSetup({resolveContact:async()=>null});
 const res=endpointResponse();
 await handler({method:'POST',query:{action:'members'},headers:{},body:{conversationId:endpointConversationId,memberIds:['dddddddd-dddd-4ddd-8ddd-dddddddddddd']}},res);
 assert.equal(res.statusCode,404);
 assert.equal(calls.length,1);
});

test('RiverDB API maps missing group members to 404 without exposing database details', () => {
  assert.deepEqual(mapRiverDbError({ code: '23503', detail: 'private constraint detail' }), {
    status: 404,
    message: 'Conversazione o membro non trovato.'
  });
});

test('RiverDB API maps invalid group state transitions to 409 without exposing SQL details', () => {
  assert.deepEqual(mapRiverDbError({ code: '23514', detail: 'private constraint detail' }), {
    status: 409,
    message: 'Operazione non consentita nello stato attuale.'
  });
});

test('endpoint: binds attachment metadata to the verified sender identity', async () => {
 const {handler,calls}=endpointSetup();
 const res=endpointResponse();
 const attachmentPath=endpointConversationId+'/verified-subject/photo.webp';
 await handler({method:'POST',query:{action:'messages'},headers:{},body:{
   conversationId:endpointConversationId,body:'Foto',messageType:'image',
   attachmentPath,attachmentName:'photo.webp',attachmentMime:'image/webp',
   attachmentSize:2048,clientMessageId:endpointMessageId,
   senderId:'spoofed-sender',userId:'spoofed-user'
 }},res);
 assert.equal(res.statusCode,201);
 assert.equal(calls[1][1].subject,'verified-subject');
 assert.equal(calls[1][2].attachmentPath,attachmentPath);
 assert.equal(calls[1][2].attachmentName,'photo.webp');
 assert.equal(calls[1][2].attachmentMime,'image/webp');
 assert.equal(calls[1][2].attachmentSize,2048);
 assert.equal(calls[1][2].senderId,undefined);
});

test('endpoint: forwards missing attachment fields as null and does not trust body identity', async () => {
 const {handler,calls}=endpointSetup();
 const res=endpointResponse();
 await handler({method:'POST',query:{action:'messages'},headers:{},body:{
   conversationId:endpointConversationId,body:'hello',userId:'spoofed'
 }},res);
 assert.equal(res.statusCode,201);
 assert.equal(calls[1][1].subject,'verified-subject');
 assert.equal(calls[1][2].attachmentPath,null);
 assert.equal(calls[1][2].attachmentName,null);
});

function fakeStorageAdmin(calls) {
 return {storage:{from(bucket){return {
  async createSignedUploadUrl(path,options){calls.push(['uploadTicket',bucket,path,options]);return {data:{token:'signed-upload-token',path},error:null};},
  async createSignedUrl(path,ttl){calls.push(['signedUrl',bucket,path,ttl]);return {data:{signedUrl:'https://signed.example/private-media'},error:null};},
  async remove(paths){calls.push(['remove',bucket,paths]);return {data:{},error:null};}
 };}}};
}

test('endpoint: issues a short-lived upload ticket only after active membership validation', async()=>{
 const storageCalls=[];
 const {handler,calls}=endpointSetup({getStorageAdmin:async()=>fakeStorageAdmin(storageCalls)});
 const res=endpointResponse();
 await handler({method:'POST',query:{action:'attachment-upload'},headers:{},body:{
  conversationId:endpointConversationId,messageType:'image',attachmentName:'photo.webp',
  attachmentMime:'image/webp',attachmentSize:2048
 }},res);
 assert.equal(res.statusCode,200);
 assert.equal(res.body.token,'signed-upload-token');
 assert.ok(res.body.path.startsWith(endpointConversationId+'/verified-subject/'));
 assert.equal(calls[1][0],'activeMember');
 assert.equal(storageCalls[0][0],'uploadTicket');
 assert.equal(storageCalls[0][1],'signals-private-media');
});

test('endpoint: does not issue upload ticket to a non-member', async()=>{
 const storageCalls=[];
 const {handler,calls}=endpointSetup({
  getStorageAdmin:async()=>fakeStorageAdmin(storageCalls),
  getStore:async()=>({resolveIdentity:async()=>({userId:endpointUserId}),isActiveConversationMember:async()=>false})
 });
 const res=endpointResponse();
 await handler({method:'POST',query:{action:'attachment-upload'},headers:{},body:{
  conversationId:endpointConversationId,messageType:'image',attachmentName:'photo.webp',
  attachmentMime:'image/webp',attachmentSize:2048
 }},res);
 assert.equal(res.statusCode,403);
 assert.equal(storageCalls.length,0);
});

test('endpoint: signs attachment reads only after member-scoped message lookup', async()=>{
 const storageCalls=[];
 const {handler,calls}=endpointSetup({getStorageAdmin:async()=>fakeStorageAdmin(storageCalls)});
 const res=endpointResponse();
 await handler({method:'POST',query:{action:'attachment-url'},headers:{},body:{messageId:endpointMessageId}},res);
 assert.equal(res.statusCode,200);
 assert.equal(res.body.url,'https://signed.example/private-media');
 assert.deepEqual(calls[1],['attachment',{authenticated:true,userId:endpointUserId,subject:'verified-subject'},endpointMessageId]);
 assert.deepEqual(storageCalls[0],['signedUrl','signals-private-media',endpointConversationId+'/verified-subject/photo.webp',900]);
});

test('endpoint: attachment deletion is limited to the caller folder and active membership', async()=>{
 const storageCalls=[];
 const {handler}=endpointSetup({getStorageAdmin:async()=>fakeStorageAdmin(storageCalls)});
 const res=endpointResponse();
 await handler({method:'POST',query:{action:'attachment-delete'},headers:{},body:{
  conversationId:endpointConversationId,path:endpointConversationId+'/verified-subject/orphan.webp'
 }},res);
 assert.equal(res.statusCode,200);
 assert.deepEqual(storageCalls[0],['remove','signals-private-media',[endpointConversationId+'/verified-subject/orphan.webp']]);
 const denied=endpointResponse();
 await handler({method:'POST',query:{action:'attachment-delete'},headers:{},body:{
  conversationId:endpointConversationId,path:endpointConversationId+'/another-user/orphan.webp'
 }},denied);
 assert.equal(denied.statusCode,400);
 assert.equal(storageCalls.length,1);
});

test('endpoint: validates upload MIME and declared size before storage access', async()=>{
 const storageCalls=[];
 const {handler}=endpointSetup({getStorageAdmin:async()=>fakeStorageAdmin(storageCalls)});
 const res=endpointResponse();
 await handler({method:'POST',query:{action:'attachment-upload'},headers:{},body:{
  conversationId:endpointConversationId,messageType:'image',attachmentName:'photo.webp',
  attachmentMime:'application/octet-stream',attachmentSize:2048
 }},res);
 assert.equal(res.statusCode,400);
 assert.equal(storageCalls.length,0);
});

test('endpoint: deleting a message removes its private object after the database tombstone', async()=>{
 const storageCalls=[];
 const {handler,calls}=endpointSetup({getStorageAdmin:async()=>fakeStorageAdmin(storageCalls)});
 const res=endpointResponse();
 await handler({method:'DELETE',query:{action:'message'},headers:{},body:{messageId:endpointMessageId}},res);
 assert.equal(res.statusCode,200);
 assert.equal(calls.find(x=>x[0]==='delete')?.[0],'delete');
 assert.deepEqual(storageCalls[0],['remove','signals-private-media',[endpointConversationId+'/verified-subject/photo.webp']]);
});

test('endpoint: incremental message sync uses verified identity and forwards the cursor', async()=>{const {handler,calls}=endpointSetup();const res=endpointResponse();await handler({method:'GET',query:{action:'messages',conversationId:endpointConversationId,since:'2026-12-07T11:59:00.000Z',limit:'80'},headers:{}},res);assert.equal(res.statusCode,200);assert.equal(calls[1][0],'syncMessages');assert.equal(calls[1][1].userId,endpointUserId);assert.equal(calls[1][2],endpointConversationId);assert.equal(calls[1][3].since,'2026-12-07T11:59:00.000Z');assert.equal(calls[1][3].limit,80);assert.ok(res.body.serverTime);});
