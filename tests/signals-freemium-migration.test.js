'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('migration persists a per-account Signals lifetime unlock and fixed EUR price', () => {
  const file = path.join(__dirname, '..', 'supabase', 'migrations', '20261201130000_signals_lifetime_one_euro_unlock.sql');
  const sql = fs.readFileSync(file, 'utf8');
  assert.match(sql, /price_cents integer not null default 200 check \(price_cents = 200\)/);
  assert.match(sql, /currency text not null default 'EUR' check \(currency = 'EUR'\)/);
  assert.match(sql, /signals_lifetime_unlocks_one_active_per_user/);
  assert.match(sql, /signals_has_lifetime_unlock/);
});

test('migration enforces premium rules in database policies, not only in the user interface', () => {
  const file = path.join(__dirname, '..', 'supabase', 'migrations', '20261201130000_signals_lifetime_one_euro_unlock.sql');
  const sql = fs.readFileSync(file, 'utf8');
  assert.match(sql, /rs_chat_messages_insert_sender[\s\S]*message_type in \('text','image','video'\)/);
  assert.match(sql, /signals_create_group[\s\S]*SIGNALS_LIFETIME_UNLOCK_REQUIRED/);
  assert.match(sql, /Signals members can upload conversation media[\s\S]*metadata->>'mimetype'/);
  assert.match(sql, /Signals status media upload own[\s\S]*signals_has_lifetime_unlock/);
  assert.match(sql, /metadata->>'size'[\s\S]*10485760/);
  assert.match(sql, /metadata->>'size'[\s\S]*52428800/);
  assert.match(sql, /Participants can set their own Enigma consent[\s\S]*signals_has_lifetime_unlock/);
});

test('migration restricts entitlement reads to the authenticated owner and grants no browser writes', () => {
  const file = path.join(__dirname, '..', 'supabase', 'migrations', '20261201130000_signals_lifetime_one_euro_unlock.sql');
  const sql = fs.readFileSync(file, 'utf8');
  assert.match(sql, /revoke all on public\.signals_lifetime_unlocks from anon, authenticated/i);
  assert.match(sql, /grant select on public\.signals_lifetime_unlocks to authenticated/i);
  assert.match(sql, /using \(user_id = auth\.uid\(\) and status = 'active'\)/i);
});

test('membership helper functions cannot be used to probe another account', () => {
  const file = path.join(__dirname, '..', 'supabase', 'migrations', '20261201130000_signals_lifetime_one_euro_unlock.sql');
  const sql = fs.readFileSync(file, 'utf8');
  assert.equal((sql.match(/p_user_id = auth\.uid\(\)/g) || []).length, 3);
  assert.match(sql, /revoke all on function public\.signals_is_active_member\(uuid, uuid\) from public, anon/i);
  assert.match(sql, /revoke all on function public\.signals_is_active_member_text\(text, uuid\) from public, anon/i);
});


test('client free-tier send path checks media size, type and upload failure state', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  assert.match(ui, /file\.size > 10 \* 1024 \* 1024/);
  assert.match(ui, /file\.size > 50 \* 1024 \* 1024/);
  assert.match(ui, /isFreeSignalsMessage\([\s\S]*conversationType:[\s\S]*messageType/);
  assert.match(ui, /upload_status: 'uploading'/);
  assert.match(ui, /upload_status: 'sent'/);
  assert.match(ui, /Testo e allegato restano nel composer/);
});

test('lifetime purchase capture is disabled during private test mode', () => {
  const api = fs.readFileSync(path.join(__dirname, '..', 'pages', 'api', 'signals', 'upgrade', 'paypal', 'capture-order.js'), 'utf8');
  assert.match(api, /req\.method !== 'POST'/);
  assert.match(api, /status\(410\)/);
  assert.match(api, /pagamenti SpaceSignals è disattivata durante il collaudo/);
  assert.doesNotMatch(api, /paypal|capture|signals-lifetime-capture-/i);
});

test('send path uploads before message persistence, cleans failed uploads and preserves composer on error', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const start = ui.indexOf('async function sendMessage(e)');
  const end = ui.indexOf('async function removeFailedAttachmentMessage(message)', start);
  const send = ui.slice(start, end);
  assert.ok(send.indexOf(".storage.from('signals-private-media').upload") < send.indexOf(".from('rs_chat_messages').insert"));
  assert.match(send, /\.storage\.from\('signals-private-media'\)\.remove\(\[uploadedPath\]\)/);
  assert.match(send, /setDraft\(''\); setAttachment\(null\)/);
  assert.match(send, /Testo e allegato restano nel composer/);
});

test('direct chat creation guards duplicate taps and opens server-confirmed chat before sidebar refresh', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const start = ui.indexOf('async function startChat(person)');
  const end = ui.indexOf('async function loadGroupMembers(', start);
  const fn = ui.slice(start, end);
  assert.match(fn, /person\.id === user\.id \|\| busy/);
  assert.match(fn, /supabase\.rpc\('signals_create_direct'/);
  assert.ok(fn.indexOf('setActive(conversationId)') < fn.indexOf('await loadConversations(user.id)'));
  assert.match(fn, /Chat creata e aperta; elenco chat da aggiornare/);
});


test('message history loads the newest window in chronological order and ignores stale refreshes', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const start = ui.indexOf('const loadMessages = useCallback');
  const end = ui.indexOf('\n  useEffect(() => {\n    function beforeInstall', start);
  const loader = ui.slice(start, end);
  assert.match(loader, /order\('created_at', \{ ascending: false \}\)/);
  assert.match(loader, /order\('id', \{ ascending: false \}\)/);
  assert.match(loader, /\.limit\(300\)/);
  assert.match(loader, /\[\.\.\.\(data \|\| \[\]\)\]\.reverse\(\)/);
  assert.match(loader, /messageLoadSequenceRef/);
  assert.match(loader, /requestId !== messageLoadSequenceRef\.current/);
});

test('active conversation is rehydrated after realtime subscription reconnects', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const start = ui.indexOf("const channel = supabase.channel('signals-messages-' + active)");
  const end = ui.indexOf("supabase.removeChannel(consentChannel)", start);
  const realtime = ui.slice(start, end);
  assert.match(realtime, /status === 'SUBSCRIBED'/);
  assert.match(realtime, /loadMessages\(active\)/);
  assert.match(realtime, /status === 'CHANNEL_ERROR' \|\| status === 'TIMED_OUT'/);
});


test('message retry reuses a stable ID only for the same composer payload', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const start = ui.indexOf('async function sendMessage(e)');
  const end = ui.indexOf('async function removeFailedAttachmentMessage(message)', start);
  const send = ui.slice(start, end);
  assert.match(ui, /pendingMessageIdRef = useRef\(null\)/);
  assert.match(ui, /pendingMessageFingerprintRef = useRef\(null\)/);
  assert.match(send, /JSON\.stringify\(\[body, file\?\.name \|\| null, file\?\.size \|\| null, file\?\.lastModified \|\| null, file\?\.type \|\| null\]\)/);
  assert.match(send, /pendingMessageIdRef\.current = createCallId\(\)/);
  assert.match(send, /pendingMessageIdRef\.current = null/);
  assert.match(send, /maybeSingle\(\)/);
  assert.match(send, /Esito del salvataggio non verificabile/);
  assert.match(send, /existingMessage\.attachment_path !== uploadedPath/);
});

test('a confirmed message is never orphaned by a later chat refresh failure', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const start = ui.indexOf('async function sendMessage(e)');
  const end = ui.indexOf('async function removeFailedAttachmentMessage(message)', start);
  const send = ui.slice(start, end);
  assert.match(send, /let messagePersisted = false/);
  assert.match(send, /messagePersisted = true/);
  assert.match(send, /if \(!messagePersisted && uploadedPath/);
  assert.match(send, /Messaggio inviato e salvato\. Aggiornamento della chat in corso/);
  assert.match(send, /if \(messagePersisted\) \{[\s\S]*Messaggio inviato e salvato/);
});


test('Signals login sends a one-tap magic link and does not ask users to copy an OTP', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'pages', 'riverspace-signals.js'), 'utf8');
  const start = ui.indexOf('async function sendLogin(e)');
  const end = ui.indexOf('async function verifySmsLogin(e)', start);
  const login = ui.slice(start, end);
  assert.match(login, /signInWithOtp/);
  assert.match(login, /emailRedirectTo: redirectUrl\.toString\(\)/);
  assert.match(login, /auth_return/);
  assert.doesNotMatch(login, /verifyOtp|emailOtp|otpSent/);
  assert.match(ui, /Invia link di accesso/);
  assert.doesNotMatch(login, /Codice di attivazione|Inserisci il codice email/);
  assert.doesNotMatch(login, /verifyOtp|emailOtp|otpSent|Codice di attivazione/);
});
