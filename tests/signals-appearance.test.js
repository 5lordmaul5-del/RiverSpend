'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'pages', 'riverspace-signals.js'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261204170000_signals_profile_appearance_and_avatars.sql'), 'utf8');

test('Signals appearance migration constrains avatar type and beam palette', () => {
  assert.match(migration, /avatar_kind in \('preset','photo'\)/);
  assert.match(migration, /beam_color in \('red','blue','green','yellow','cyan'\)/);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /user_id=auth\.uid\(\)/);
});

test('profile photos are type-checked, size-limited and stored privately', () => {
  assert.match(ui, /\['image\/jpeg','image\/png','image\/webp'\]/);
  assert.match(ui, /avatarFile\.size > 5 \* 1024 \* 1024/);
  assert.match(ui, /storage\.from\('signals-avatars'\)\.upload/);
  assert.match(ui, /createSignedUrl\(item\.avatar_path, 3600\)/);
  assert.match(migration, /values \('signals-avatars','signals-avatars',false,5242880/);
});

test('appearance is saved per authenticated profile and reloaded', () => {
  assert.match(ui, /from\('rs_signals_profile_appearance'\)\.upsert\(payload, \{ onConflict: 'user_id' \}\)/);
  assert.match(ui, /await loadPeople\(user\.id\)/);
});

test('hologram beam is limited to direct chats and follows sender direction and color', () => {
  assert.match(ui, /activeConversation\?\.conversation_type !== 'group' && <div className="signals-beam-stage/);
  assert.match(ui, /const fromSelf = beamSignal\?\.senderId === user\?\.id/);
  assert.match(ui, /const beamColor = fromSelf \? selfColor : peerColor/);
  assert.match(ui, /fromSelf \? 'is-forward' : 'is-reverse'/);
  assert.match(ui, /payload\.eventType === 'INSERT'.*setBeamSignal\(\{ id: payload\.new\.id, senderId: payload\.new\.sender_id \}\)/);
});

test('both beam directions fade after the pulse and respect reduced motion', () => {
  const css = fs.readFileSync(path.join(root, 'styles', 'globals.css'), 'utf8');
  assert.match(css, /@keyframes signals-beam-forward[\s\S]*?100% \{[^}]*opacity: 0/);
  assert.match(css, /@keyframes signals-beam-reverse[\s\S]*?100% \{[^}]*opacity: 0/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*?signals-energy-beam\.is-reverse \{ animation: none !important; \}/);
});


test('profile photo editing is directly visible from the SpaceSignals contact panel', () => {
  assert.match(ui, /Il tuo profilo/);
  assert.match(ui, /Aggiungi o modifica la foto profilo/);
  assert.match(ui, /onClick=\{\(\) => setAvatarDialogOpen\(true\)\}/);
});

test('profile photo picker previews the selected image before saving', () => {
  assert.match(ui, /URL\.createObjectURL\(avatarFile\)/);
  assert.match(ui, /URL\.revokeObjectURL\(preview\)/);
  assert.match(ui, /accept="image\/jpeg,image\/png,image\/webp" className="sr-only"/);
  assert.match(ui, /Anteprima pronta:/);
});


test('profile photos appear in the conversation list as well as the active chat header', () => {
  assert.match(ui, /person\?\.appearance\?\.avatar_kind === 'photo' && person\?\.appearance\?\.avatarUrl/);
  assert.match(ui, /otherProfile\?\.appearance\?\.avatar_kind === "photo"/);
});
