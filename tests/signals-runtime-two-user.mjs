import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(url && anonKey && serviceKey, 'Local Supabase URL and keys are required');

const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const suffix = randomUUID();
const password = 'RiverDev-' + randomUUID() + '-Aa9!';
const users = [];
const clients = [];
async function createTestUser(label) {
  const email = `signals-${label}-${suffix}@example.test`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  const user = created.data.user;
  assert.ok(user?.id, 'Auth admin must create a user');
  users.push(user.id);
  const client = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const signedIn = await client.auth.signInWithPassword({ email, password });
  assert.ifError(signedIn.error);
  assert.equal(signedIn.data.user.id, user.id, 'Each test account must authenticate independently');
  clients.push(client);
  return { user, client };
}

try {
  const a = await createTestUser('alice');
  const b = await createTestUser('bob');
  const outsider = await createTestUser('outsider');

  const created = await a.client.rpc('signals_create_direct', { p_peer_id: b.user.id });
  assert.ifError(created.error);
  const conversationId = created.data;
  assert.ok(conversationId, 'Direct conversation RPC must return an id');

  const sentA = await a.client.from('rs_chat_messages').insert({
    conversation_id: conversationId, sender_id: a.user.id, body: 'RiverDev message A to B', message_type: 'text'
  }).select('id').single();
  assert.ifError(sentA.error);
  assert.ok(sentA.data.id);

  const readB = await b.client.from('rs_chat_messages').select('id,sender_id,body')
    .eq('conversation_id', conversationId).eq('id', sentA.data.id).single();
  assert.ifError(readB.error);
  assert.equal(readB.data.body, 'RiverDev message A to B');
  assert.equal(readB.data.sender_id, a.user.id);

  const sentB = await b.client.from('rs_chat_messages').insert({
    conversation_id: conversationId, sender_id: b.user.id, body: 'RiverDev reply B to A', message_type: 'text'
  }).select('id').single();
  assert.ifError(sentB.error);

  const readA = await a.client.from('rs_chat_messages').select('id,sender_id,body')
    .eq('conversation_id', conversationId).eq('id', sentB.data.id).single();
  assert.ifError(readA.error);
  assert.equal(readA.data.body, 'RiverDev reply B to A');
  assert.equal(readA.data.sender_id, b.user.id);

  const hidden = await outsider.client.from('rs_chat_messages').select('id')
    .eq('conversation_id', conversationId);
  assert.ifError(hidden.error);
  assert.equal(hidden.data.length, 0, 'An unrelated authenticated user must not read the conversation');

  const forged = await a.client.from('rs_chat_messages').insert({
    conversation_id: conversationId, sender_id: b.user.id, body: 'forged sender', message_type: 'text'
  });
  assert.ok(forged.error, 'RLS must reject a sender_id that differs from auth.uid()');

  const freeGroup = await a.client.rpc('signals_create_group', {
    p_name: 'Free plan must be blocked', p_member_ids: [b.user.id]
  });
  assert.ok(freeGroup.error, 'Free user must not create a premium group');
  assert.match(String(freeGroup.error.message), /SIGNALS_LIFETIME_UNLOCK_REQUIRED/);

  console.log('PASS: three independent Auth users created and authenticated');
  console.log('PASS: direct conversation provisioned through authenticated RPC');
  console.log('PASS: message A -> B and reply B -> A persisted and were readable');
  console.log('PASS: unrelated user cannot read the conversation');
  console.log('PASS: forged sender_id rejected by RLS');
  console.log('PASS: Free account cannot create a Premium group');
} finally {
  for (const id of users) {
    const deleted = await admin.auth.admin.deleteUser(id);
    if (deleted.error) console.error('Cleanup warning for disposable test user:', deleted.error.message);
  }
}
