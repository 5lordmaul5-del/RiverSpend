'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const page = read('pages/scrollchat.js');
const migration = read('supabase/migrations/20261204193000_scrollchat_media_feed.sql');

test('ScrollChat requires the shared SpaceSignals account before publishing', () => {
  assert.ok(page.includes('async function getScrollChatSession()'));
  assert.ok(page.includes('supabase.auth.getSession()'));
  assert.ok(page.includes('Accedi prima a SpaceSignals con il link email'));
  assert.doesNotMatch(page, /supabase\.auth\.signInAnonymously\s*\(/);
  assert.ok(page.includes('session = await getScrollChatSession()'));
  assert.ok(page.includes(".from('rs_scrollchat_posts').insert"));
});

test('ScrollChat never creates a second guest identity when the shared session is absent', () => {
  assert.ok(page.includes('ScrollChat and SpaceSignals share one persisted Supabase identity'));
  assert.ok(page.includes('No guest fallback'));
  assert.ok(page.includes('syncUser(null)'));
  assert.ok(page.includes('Accedi con SpaceSignals'));
});

test('ScrollChat restores and tracks the shared SpaceSignals auth session independently of feed availability', () => {
  const authEffect = page.indexOf('supabase.auth.onAuthStateChange');
  const feedEffect = page.indexOf('useEffect(() => { loadFeed(); }, [loadFeed]);');
  assert.ok(authEffect >= 0);
  assert.ok(page.includes('authEventReceived'));
  assert.ok(page.includes('listener?.subscription?.unsubscribe()'));
  assert.ok(authEffect < feedEffect);
  assert.ok(page.includes("event === 'SIGNED_IN' || event === 'SIGNED_OUT'"));
});

test('ScrollChat clears account-specific UI state when a different user signs in or out', () => {
  assert.ok(page.includes('const authUserIdRef = useRef(null)'));
  assert.ok(page.includes('const clearAccountScopedState = useCallback'));
  assert.ok(page.includes('if (authUserIdRef.current !== nextUserId)'));
  assert.ok(page.includes('authUserIdRef.current = nextUserId'));
  for (const reset of [
    'setProfile({ handle: \'\', display_name: \'\', bio: \'\', avatar_url: \'\' })',
    'setFollowedIds([])',
    'setLikedIds([])',
    'setCommentDrafts({})',
    'setShowSponsPanel(false)',
    'setSelectedFile(null)',
    'setCaption(\'\')'
  ]) {
    assert.ok(page.includes(reset), 'Missing account-state reset: ' + reset);
  }
});

test('ScrollChat validates media types and upload size', () => {
  assert.ok(page.includes('const ALLOWED_TYPES = new Set'));
  assert.ok(page.includes('MAX_IMAGE_BYTES = 15 * 1024 * 1024'));
  assert.ok(page.includes('MAX_VIDEO_BYTES = 1 * 1024 * 1024 * 1024'));
  assert.ok(page.includes('ALLOWED_TYPES.has(file.type)'));
});

test('ScrollChat cleans up uploaded media when post creation fails', () => {
  assert.ok(page.includes("supabase.storage.from('scrollchat-media').remove(removable)"));
});

test('Feed migration binds post records and storage paths to their owner', () => {
  assert.ok(migration.includes('auth.uid() = user_id'));
  assert.ok(migration.includes("split_part(media_path, '/', 1) = user_id::text"));
  assert.ok(migration.includes("storage.foldername(name))[1] = auth.uid()::text"));
});

test('Feed migration allows public reads and owner-scoped writes', () => {
  assert.ok(migration.includes('for select'));
  assert.ok(migration.includes("bucket_id = 'scrollchat-media'"));
  assert.ok(migration.includes('file_size_limit'));
});

test('Stories upload into the signed-in user story folder', () => {
  assert.ok(page.includes("user.id + '/stories/'"));
  assert.ok(page.includes(".from('rs_scrollchat_stories').insert"));
  assert.ok(page.includes('await loadStories()'));
});

test('Stories are hidden after their database-enforced 24-hour expiry', () => {
  const storyMigration = read('supabase/migrations/20261204200000_scrollchat_stories_24h.sql');
  assert.ok(page.includes(".gt('expires_at', new Date().toISOString())"));
  assert.ok(storyMigration.includes("new.expires_at := new.created_at + interval '24 hours'"));
  assert.ok(storyMigration.includes('expires_at > now()'));
  assert.ok(storyMigration.includes("split_part(media_path, '/', 2) = 'stories'"));
  assert.ok(storyMigration.includes("'scrollchat-stories', 'scrollchat-stories', false"));
  assert.ok(storyMigration.includes("s.expires_at > now()"));
  assert.ok(page.includes("supabase.storage.from('scrollchat-stories')"));
  assert.ok(page.includes('createSignedUrl(story.media_path, 60)'));
});

test('Followed feed and story publishing have distinct UI states', () => {
  assert.ok(page.includes("tab === 'storie' ? 'Pubblica la Storia' : appendToPostId ? 'Aggiungi al Reel' : 'Pubblica nel feed'"));
  assert.ok(page.includes("tab === 'seguiti' ? <section"));
  assert.ok(page.includes('Il tuo feed Seguiti'));
  assert.ok(page.includes('followedIds.includes(post.user_id)'));
});

test('Community migration defines profiles, follows, likes and comments with owner checks', () => {
  const community = read('supabase/migrations/20261205200000_scrollchat_community_layer.sql');
  for (const table of ['profiles', 'follows', 'likes', 'comments']) {
    assert.ok(community.includes('rs_scrollchat_' + table));
  }
  assert.ok(community.includes('auth.uid() = follower_id'));
  assert.ok(community.includes('auth.uid() = user_id'));
  assert.ok(community.includes('char_length(body) between 1 and 500'));
});

test('ScrollChat database writes are owner-bound and cannot be reassigned by clients', () => {
  const posts = read('supabase/migrations/20261204193000_scrollchat_media_feed.sql');
  const stories = read('supabase/migrations/20261204200000_scrollchat_stories_24h.sql');
  const community = read('supabase/migrations/20261205200000_scrollchat_community_layer.sql');

  for (const migration of [posts, stories, community]) {
    assert.ok(migration.includes('enable row level security'));
  }
  assert.ok(posts.includes('with check (auth.uid() = user_id)'));
  assert.ok(posts.includes('using (auth.uid() = user_id)'));
  assert.ok(posts.includes('split_part(media_path, \'/\', 1) = user_id::text'));
  assert.ok(posts.includes('(storage.foldername(name))[1] = auth.uid()::text'));
  const postPolicies = posts.split(';').filter((statement) => statement.toLowerCase().includes('create policy') && statement.includes('public.rs_scrollchat_posts'));
  assert.ok(!postPolicies.some((policy) => policy.toLowerCase().includes('for update')));
  const postGrants = posts.split(';').filter((statement) => statement.toLowerCase().includes('grant') && statement.includes('public.rs_scrollchat_posts'));
  assert.ok(!postGrants.some((grant) => grant.toLowerCase().includes('update')));

  assert.ok(stories.includes('with check (auth.uid() = user_id)'));
  assert.ok(stories.includes('using (auth.uid() = user_id)'));
  assert.ok(stories.includes("split_part(media_path, '/', 2) = 'stories'"));
  assert.ok(stories.includes("(storage.foldername(name))[2] = 'stories'"));
  assert.ok(stories.includes("bucket_id = 'scrollchat-stories'"));
  assert.ok(stories.includes('s.expires_at > now()'));
  const storyPolicies = stories.split(';').filter((statement) => statement.toLowerCase().includes('create policy') && statement.includes('public.rs_scrollchat_stories'));
  assert.ok(!storyPolicies.some((policy) => policy.toLowerCase().includes('for update')));
  const storyGrants = stories.split(';').filter((statement) => statement.toLowerCase().includes('grant') && statement.includes('public.rs_scrollchat_stories'));
  assert.ok(!storyGrants.some((grant) => grant.toLowerCase().includes('update')));

  for (const [table, owner] of [
    ['profiles', 'user_id'],
    ['follows', 'follower_id'],
    ['likes', 'user_id'],
    ['comments', 'user_id']
  ]) {
    assert.ok(community.includes('auth.uid() = ' + owner), table + ' writes must be owner-bound');
  }
  assert.ok(community.includes('auth.uid() = user_id);'));
  assert.ok(community.includes('using (auth.uid() = user_id)'));
  const communityPolicies = community.split(';').filter((statement) => statement.toLowerCase().includes('create policy') && /public\.rs_scrollchat_(follows|likes|comments)/i.test(statement));
  assert.ok(!communityPolicies.some((policy) => policy.toLowerCase().includes('for update')));
});

test('Private messages subscribe to authenticated Supabase Realtime changes and clean up the channel', () => {
  assert.ok(page.includes("channel('scrollchat-private-messages:' + currentUser.id + ':' + Date.now())"));
  assert.ok(page.includes("setDirectMessagesConnection('connecting')"));
  assert.ok(page.includes("setDirectMessagesConnection('connected')"));
  assert.ok(page.includes("setDirectMessagesConnection('reconnecting')"));
  assert.ok(page.includes("status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED'"));
  assert.ok(page.includes('retryDelay = Math.min(retryDelay * 2, 30000)'));
  assert.ok(page.includes("event: '*',"));
  assert.ok(page.includes("table: 'rs_scrollchat_messages'"));
  assert.ok(page.includes("payload.eventType === 'DELETE'"));
  assert.ok(page.includes('setDirectMessages((previous) =>'));
  assert.ok(page.includes('supabase.removeChannel(channel)'));
});

test('ScrollChat UI exposes profile editing, follow, likes and comments', () => {
  for (const feature of [
    'async function saveProfile()',
    'async function toggleFollow(userId)',
    'async function toggleLike(postId)',
    'async function addComment(postId)',
    'renderPostCard'
  ]) {
    assert.ok(page.includes(feature), 'Missing UI feature: ' + feature);
  }
  assert.ok(page.includes('followedIds.includes(post.user_id)'));
});

test('Expired story cleanup is bounded, server-only and removes storage before rows', () => {
  const cleanup = read('supabase/functions/scrollchat-story-cleanup/index.ts');
  assert.ok(cleanup.includes('const BATCH_SIZE = 100'));
  assert.ok(cleanup.includes('Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")'));
  assert.ok(cleanup.includes('.lte("expires_at", now)'));
  assert.ok(cleanup.includes('.limit(BATCH_SIZE)'));
  assert.ok(cleanup.includes('admin.storage.from(BUCKET).remove(paths)'));
  assert.ok(cleanup.indexOf('remove(paths)') < cleanup.indexOf('.from("rs_scrollchat_stories")\n    .delete'));
  assert.ok(cleanup.includes('if (storageError)'));
  assert.ok(cleanup.includes('retryable: true'));
  assert.ok(cleanup.includes('req.method !== "POST"'));
});

test('Expired story cleanup explicitly requires a verified JWT', () => {
  const config = read('supabase/config.toml');
  assert.ok(config.includes('[functions.scrollchat-story-cleanup]'));
  assert.ok(config.includes('verify_jwt = true'));
});

test('Scheduled Story cleanup calls the protected Supabase Edge Function', () => {
  const workflow = read('.github/workflows/scrollchat-story-cleanup.yml');
  assert.ok(workflow.includes('cron: "*/15 * * * *"'));
  assert.ok(workflow.includes('workflow_dispatch:'));
  assert.ok(workflow.includes('/functions/v1/scrollchat-story-cleanup'));
  assert.ok(workflow.includes('secrets.SUPABASE_URL'));
  assert.ok(workflow.includes('secrets.SUPABASE_SERVICE_ROLE_KEY'));
  assert.ok(workflow.includes('Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY'));
  assert.ok(workflow.includes('curl --fail-with-body'));
  assert.ok(!workflow.includes('echo "$SUPABASE_SERVICE_ROLE_KEY"'));
});

test('Storage deletion failure returns before any database row deletion', () => {
  const cleanup = read('supabase/functions/scrollchat-story-cleanup/index.ts');
  const storageFailure = cleanup.indexOf('if (storageError)');
  const storageFailureReturn = cleanup.indexOf('return Response.json({ error: "Could not delete expired story media", retryable: true }, { status: 502 });');
  const databaseDelete = cleanup.indexOf('.from("rs_scrollchat_stories")\n    .delete');
  assert.ok(storageFailure >= 0);
  assert.ok(storageFailureReturn > storageFailure);
  assert.ok(databaseDelete > storageFailureReturn);
});

test('Database deletion failure is reported as retryable after Storage cleanup', () => {
  const cleanup = read('supabase/functions/scrollchat-story-cleanup/index.ts');
  const storageRemoval = cleanup.indexOf('admin.storage.from(BUCKET).remove(paths)');
  const databaseDelete = cleanup.indexOf('.from("rs_scrollchat_stories")\n    .delete');
  const databaseFailure = cleanup.indexOf('if (deleteError)');
  assert.ok(storageRemoval >= 0 && databaseDelete > storageRemoval);
  assert.ok(databaseFailure > databaseDelete);
  assert.ok(cleanup.includes('Media removed but story records need retry'));
  assert.ok(cleanup.includes('retryable: true'));
  assert.ok(cleanup.includes('.in("id", ids)'));
  assert.ok(cleanup.includes('.lte("expires_at", now)'));
});

test('Story cleanup processes bounded batches and signals another cycle when full', () => {
  const cleanup = read('supabase/functions/scrollchat-story-cleanup/index.ts');
  const schedule = read('.github/workflows/scrollchat-story-cleanup.yml');
  assert.ok(cleanup.includes('const BATCH_SIZE = 100'));
  assert.ok(cleanup.includes('.limit(BATCH_SIZE)'));
  assert.ok(cleanup.includes('remainingMayExist: expired.length === BATCH_SIZE'));
  assert.ok(cleanup.includes('deleted: 0, remainingMayExist: false'));
  assert.ok(schedule.includes('cron: "*/15 * * * *"'));
});

test('ScrollChat validates public profile handle and text lengths before saving', () => {
  assert.ok(page.includes("/^[a-zA-Z0-9_]{3,24}$/.test(handle)"));
  assert.ok(page.includes('displayName.length > 40'));
  assert.ok(page.includes('profile.bio.trim().length > 160'));
  assert.ok(page.includes('Il nome utente deve contenere da 3 a 24 caratteri'));
});

test('ScrollChat loads profile names for comment authors as well as post owners', () => {
  assert.ok(page.includes('const commentUserIds = (commentRows || []).map((comment) => comment.user_id)'));
  assert.ok(page.includes('const profileUserIds = [...new Set([...postUserIds, ...commentUserIds])]'));
  assert.ok(page.includes("profiles[comment.user_id]?.display_name || 'Membro'"));
});

test('ScrollChat Stories display the publishing profile name and handle', () => {
  assert.ok(page.includes('const storyUserIds = [...new Set(storyRows.map((story) => story.user_id))]'));
  assert.ok(page.includes("profiles[story.user_id]?.display_name || 'Membro ScrollChat'"));
  assert.ok(page.includes("profiles[story.user_id]?.handle ? '@' + profiles[story.user_id].handle"));
});

test('ScrollChat lets only the story owner delete their Story media and record', () => {
  assert.ok(page.includes('async function deleteStory(story)'));
  assert.ok(page.includes('story.user_id !== currentUser.id'));
  assert.ok(page.includes(".from('scrollchat-stories').remove([story.media_path])"));
  assert.ok(page.includes(".delete().eq('id', story.id).eq('user_id', currentUser.id)"));
  assert.ok(page.includes("currentUser?.id === story.user_id && <button"));
  assert.ok(page.includes('Elimina la tua Storia'));
});

test('ScrollChat profile validation does not leave the save button stuck loading', () => {
  const start = page.indexOf('async function saveProfile()');
  const end = page.indexOf('async function toggleFollow', start);
  const saveProfile = page.slice(start, end);
  assert.ok(saveProfile.indexOf("setMessage('');") < saveProfile.indexOf("if (!/^[a-zA-Z0-9_]{3,24}$/.test(handle))"));
  assert.ok(saveProfile.indexOf('setSavingProfile(true);') > saveProfile.indexOf('if (!displayName || displayName.length > 40'));
});

test('ScrollChat profile save always releases loading state after request failures', () => {
  const start = page.indexOf('async function saveProfile()');
  const end = page.indexOf('async function toggleFollow', start);
  const saveProfile = page.slice(start, end);
  assert.ok(saveProfile.includes('try {'));
  assert.ok(saveProfile.includes('catch (error)'));
  assert.ok(saveProfile.includes('finally {'));
  assert.ok(saveProfile.includes('setSavingProfile(false);'));
  assert.ok(saveProfile.includes('Connessione non disponibile: profilo non salvato. Riprova.'));
});

test('ScrollChat exposes the RS Spons influencer entry only in the signed-in profile area', () => {
  assert.ok(page.includes("const [showSponsPanel, setShowSponsPanel] = useState(false)"));
  assert.ok(page.includes('Fai crescere il tuo profilo · RS Spons'));
  assert.ok(page.includes('aria-expanded={showSponsPanel}'));
  assert.ok(page.includes('La tua promozione'));
  assert.ok(page.includes('Riepilogo dimostrativo: non è stato effettuato alcun pagamento e la promozione non è ancora attiva.'));
  const profileStart = page.indexOf('Il tuo profilo ScrollChat');
  assert.ok(page.slice(0, profileStart).includes("activeSection === 'profilo'"));
  const profileEnd = page.indexOf('{menuOpen &&', profileStart);
  assert.ok(profileStart >= 0 && profileEnd > profileStart);
  assert.ok(page.slice(profileStart, profileEnd).includes('Fai crescere il tuo profilo · RS Spons'));
});

test('RS Spons campaign draft uses only the signed-in user posts and records budget and duration locally', () => {
  assert.ok(page.includes("const [sponsPostId, setSponsPostId] = useState('')"));
  assert.ok(page.includes("const [sponsBudget, setSponsBudget] = useState('5')"));
  assert.ok(page.includes("const [sponsDays, setSponsDays] = useState('3')"));
  assert.ok(page.includes("posts.filter((post) => post.user_id === currentUser.id)"));
  assert.ok(page.includes('Continua · Riepilogo promozione'));
  assert.ok(page.includes('Riepilogo dimostrativo: non è stato effettuato alcun pagamento e la promozione non è ancora attiva.'));
  assert.ok(page.includes('value="5">5 €</option><option value="15">15 €</option><option value="30">30 €</option>'));
});

test('RS Spons draft summary identifies the selected owned post and every campaign setting', () => {
  assert.ok(page.includes('const selectedSponsPost = posts.find((post) => post.id === sponsPostId && post.user_id === currentUser?.id)'));
  assert.ok(page.includes('disabled={!selectedSponsPost}'));
  assert.ok(page.includes('La tua promozione'));
  assert.ok(page.includes("selectedSponsPost.media_type === 'video' ? 'Video' : 'Foto'"));
  assert.ok(page.includes("selectedSponsPost.caption?.trim() || 'Senza didascalia'"));
  assert.ok(page.includes('<strong>Budget:</strong>'));
  assert.ok(page.includes('<strong>Durata:</strong>'));
  assert.ok(page.includes('<strong>Pubblico:</strong>'));
  assert.ok(page.includes('Riepilogo dimostrativo: non è stato effettuato alcun pagamento e la promozione non è ancora attiva.'));
});

test('RS Spons draft can be cancelled and its settings reset', () => {
  assert.ok(page.includes('Annulla bozza'));
  const cancel = page.slice(page.indexOf('Annulla bozza') - 450, page.indexOf('Annulla bozza') + 50);
  assert.ok(cancel.includes('setSponsDraftReady(false)'));
  assert.ok(cancel.includes("setSponsPostId('')"));
  assert.ok(cancel.includes("setSponsBudget('5')"));
  assert.ok(cancel.includes("setSponsDays('3')"));
  assert.ok(cancel.includes("setSponsAudience('automatico')"));
});

test('RS Spons draft can return to editing while preserving its choices', () => {
  assert.ok(page.includes('Modifica bozza'));
  const edit = page.slice(page.indexOf('Modifica bozza') - 250, page.indexOf('Modifica bozza') + 50);
  assert.ok(edit.includes('setSponsDraftReady(false)'));
  assert.ok(!edit.includes('setSponsPostId'));
  assert.ok(!edit.includes('setSponsBudget'));
  assert.ok(!edit.includes('setSponsDays'));
  assert.ok(!edit.includes('setSponsAudience'));
});

test('RS Spons draft displays a preview of the selected photo or video', () => {
  assert.ok(page.includes('selectedSponsPost.media_type === \'video\''));
  assert.ok(page.includes('src={selectedSponsPost.mediaUrl}'));
  assert.ok(page.includes('aria-label="Anteprima del video da promuovere"'));
  assert.ok(page.includes('alt="Anteprima della foto da promuovere"'));
  assert.ok(page.includes('preload="metadata"'));
});

test('RS Spons campaign draft lets the creator choose an audience segment', () => {
  assert.ok(page.includes("const [sponsAudience, setSponsAudience] = useState('automatico')"));
  assert.ok(page.includes('Pubblico'));
  assert.ok(page.includes('Consigliato da River AI (automatico)'));
  assert.ok(page.includes('<option value="moda">Moda e lifestyle</option>'));
  assert.ok(page.includes('<option value="tecnologia">Tecnologia e innovazione</option>'));
  assert.ok(page.includes('<option value="gaming">Gaming e intrattenimento</option>'));
  assert.ok(page.includes("setSponsDraftReady(false)"));
  assert.ok(page.includes('<strong>Pubblico:</strong> {SPONS_AUDIENCE_LABELS[sponsAudience] || SPONS_AUDIENCE_LABELS.automatico}'));
  for (const label of ['Consigliato da River AI', 'Moda e lifestyle', 'Tecnologia e innovazione', 'Gaming e intrattenimento', 'Sport e benessere', 'Arte e creatività', 'Cucina e food', 'Viaggi e tempo libero']) assert.ok(page.includes(label));;
});

test('ScrollChat feed loading always releases its loading state after request failures', () => {
  const start = page.indexOf('const loadFeed = useCallback(async () => {');
  const end = page.indexOf('const loadStories = useCallback', start);
  const loadFeed = page.slice(start, end);
  assert.ok(loadFeed.includes('try {'));
  assert.ok(loadFeed.includes('catch (error)'));
  assert.ok(loadFeed.includes('finally {'));
  assert.ok(loadFeed.includes('setLoading(false);'));
  assert.ok(loadFeed.includes('Connessione non disponibile: impossibile caricare il feed. Riprova.'));
});


test('ScrollChat private messaging UI uses authenticated owner-scoped database operations', () => {
  const page = read('pages/scrollchat.js');
  const migration = read('supabase/migrations/20261206120000_scrollchat_private_messages.sql');
  assert.ok(page.includes('async function loadDirectMessages()'));
  assert.ok(page.includes('async function sendDirectMessage()'));
  assert.ok(page.includes("from('rs_scrollchat_messages')"));
  assert.ok(page.includes("ilike('handle', handle)"));
  assert.ok(migration.includes('auth.uid() = sender_id or auth.uid() = recipient_id'));
  assert.ok(migration.includes('auth.uid() = sender_id and sender_id <> recipient_id'));
  assert.ok(migration.includes('char_length(body) between 1 and 2000'));
});


test('ScrollChat moderation actions and notification inbox have owner-scoped database policies', () => {
  const page = read('pages/scrollchat.js');
  const migration = read('supabase/migrations/20261206130000_scrollchat_notifications_safety.sql');
  assert.ok(page.includes('async function loadNotifications()'));
  assert.ok(page.includes('async function reportPost(post)'));
  assert.ok(page.includes('async function blockProfile(userId)'));
  assert.ok(page.includes("from('rs_scrollchat_notifications')"));
  assert.ok(page.includes("from('rs_scrollchat_reports').insert"));
  assert.ok(page.includes("from('rs_scrollchat_blocks').insert"));
  assert.ok(migration.includes('auth.uid() = blocker_id'));
  assert.ok(migration.includes('auth.uid() = reporter_id'));
  assert.ok(migration.includes('auth.uid() = user_id'));
  assert.ok(migration.includes('rs_scrollchat_notify_follow'));
  assert.ok(migration.includes('rs_scrollchat_notify_like'));
  assert.ok(migration.includes('rs_scrollchat_notify_comment'));
});


test('ScrollChat Live room preparation is owner-scoped and clearly separate from active broadcasting', () => {
  const page = read('pages/scrollchat.js');
  const migration = read('supabase/migrations/20261206140000_scrollchat_live_rooms.sql');
  assert.ok(page.includes('async function loadLiveRooms()'));
  assert.ok(page.includes('async function prepareLiveRoom()'));
  assert.ok(page.includes('async function closeLiveRoom(room)'));
  assert.ok(page.includes("from('rs_scrollchat_live_rooms').insert"));
  assert.ok(page.includes('La trasmissione video sarà attivata'));
  assert.ok(migration.includes('auth.uid() = host_id'));
  assert.ok(migration.includes("status = 'scheduled'"));
  assert.ok(migration.includes("status = 'closed'"));
  assert.ok(migration.includes('room metadata only'));
});


test('ScrollChat LiveKit issues authenticated host/viewer tokens and keeps secrets server-side', () => {
  const tokenApi = read('pages/api/scrollchat/live-token.js');
  const lifecycleApi = read('pages/api/scrollchat/live-state.js');
  const studio = read('components/ScrollChatLiveStudio.js');
  const page = read('pages/scrollchat.js');
  assert.ok(tokenApi.includes('LIVEKIT_API_KEY'));
  assert.ok(tokenApi.includes('LIVEKIT_API_SECRET'));
  assert.ok(tokenApi.includes('createSignalsAdminClient'));
  assert.ok(tokenApi.includes("canPublish: role === 'host'"));
  assert.ok(tokenApi.includes("canSubscribe: true"));
  assert.ok(tokenApi.includes("room.host_id !== user.id"));
  assert.ok(tokenApi.includes("createHmac('sha256'"));
  assert.ok(lifecycleApi.includes("room.host_id !== user.id"));
  assert.ok(lifecycleApi.includes("status: 'live'"));
  assert.ok(studio.includes('livekit-client.umd.min.js'));
  assert.ok(studio.includes('/api/scrollchat/live-token'));
  assert.ok(studio.includes('/api/scrollchat/live-state'));
  assert.ok(studio.includes('createLocalAudioTrack'));
  assert.ok(studio.includes('createLocalVideoTrack'));
  assert.ok(studio.includes('Non riesco ad accedere né al microfono né alla videocamera'));
  assert.ok(studio.includes('Diretta avviata solo con '));
  assert.ok(studio.includes('TrackSubscribed'));
  assert.ok(page.includes('<ScrollChatLiveStudio'));
  assert.ok(page.includes("room.status === 'live'"));
});


test('ScrollChat Live cleanup uses a persistent host-live ref and deduplicates disconnect', () => {
  const studio = read('components/ScrollChatLiveStudio.js');
  assert.ok(studio.includes('const hostLiveRef = useRef(false)'));
  assert.ok(studio.includes('if (role === \'host\') hostLiveRef.current = true'));
  assert.ok(studio.includes('if (hostLiveRef.current && role === \'host\')'));
  assert.ok(studio.includes('hostLiveRef.current = false'));
  assert.ok(studio.includes('disconnectInFlightRef.current'));
  assert.ok(studio.includes('useEffect(() => () => { void disconnect(); }, [])'));
  assert.ok(!studio.includes('if (connected && role === \'host\')'));
});


test('ScrollChat Live host requests microphone and camera independently and continues with either one', () => {
  const studio = read('components/ScrollChatLiveStudio.js');
  const audioRequest = studio.indexOf('const audioTrack = await sdk.createLocalAudioTrack()');
  const videoRequest = studio.indexOf('const videoTrack = await sdk.createLocalVideoTrack()');
  const noMediaGuard = studio.indexOf('if (!availableTracks.length)');
  const publish = studio.indexOf('room.localParticipant.publishTrack(track)');
  assert.ok(audioRequest >= 0 && videoRequest > audioRequest);
  assert.ok(noMediaGuard > videoRequest);
  assert.ok(publish > noMediaGuard);
  assert.ok(studio.includes("role=\"status\" className=\"mt-2 rounded-lg bg-amber-500/10"));
});


test('ScrollChat Live room updates participant presence on join and leave', () => {
  const studio = read('components/ScrollChatLiveStudio.js');
  assert.ok(studio.includes('function refreshParticipants(room)'));
  assert.ok(studio.includes('room.remoteParticipants?.forEach'));
  assert.ok(studio.includes('sdk.RoomEvent.ParticipantConnected'));
  assert.ok(studio.includes('sdk.RoomEvent.ParticipantDisconnected'));
  assert.ok(studio.includes('refreshParticipants(room);'));
  assert.ok(studio.includes('Partecipanti'));
  assert.ok(studio.includes('aria-label="Elenco partecipanti"'));
  assert.ok(studio.includes('setParticipants([])'));
});


test('SpaceSignals RiverMeet group calls use authenticated group membership and LiveKit', () => {
  const api = read('pages/api/signals/group-meeting-token.js');
  const studio = read('components/SignalsGroupMeeting.js');
  const signals = read('pages/riverspace-signals.js');
  assert.ok(api.includes("eq('conversation_type', 'group')"));
  assert.ok(api.includes(".eq('user_id', user.id).is('left_at', null)"));
  assert.ok(api.includes("canPublish: true, canSubscribe: true"));
  assert.ok(api.includes("signals-group-"));
  assert.ok(studio.includes('/api/signals/group-meeting-token'));
  assert.ok(studio.includes('createLocalAudioTrack()'));
  assert.ok(studio.includes("createLocalVideoTrack({ facingMode: 'user' })"));
  assert.ok(studio.includes('createLocalScreenTracks({ audio: false })'));
  assert.ok(studio.includes('getDisplayMedia'));
  assert.ok(studio.includes('unpublishTrack(track)'));
  assert.ok(studio.includes('Condividi schermo'));
  assert.ok(studio.includes('Interrompi schermo'));
  assert.ok(studio.includes('mediaStreamTrack.onended'));
  assert.ok(studio.includes('createLocalAudioTrack()'));
  assert.ok(studio.includes("createLocalVideoTrack({ facingMode: 'user' })"));
  assert.ok(studio.includes('if (!tracks.length)'));
  assert.ok(studio.includes('Meeting avviato con '));
  assert.ok(studio.includes("role=\"status\""));

  assert.ok(studio.includes('ParticipantConnected'));
  assert.ok(studio.includes('ParticipantDisconnected'));
  assert.ok(signals.includes("import SignalsGroupMeeting from '../components/SignalsGroupMeeting'"));
  assert.ok(signals.includes('RiverMeet · videochiamate di gruppo'));
  assert.ok(signals.includes('<SignalsGroupMeeting'));
});


test('RiverMeet moderation is restricted to active group owners and admins', () => {
  const tokenApi = read('pages/api/signals/group-meeting-token.js');
  const moderationApi = read('pages/api/signals/group-meeting-moderation.js');
  const studio = read('components/SignalsGroupMeeting.js');
  assert.ok(tokenApi.includes("select('conversation_id,member_role')"));
  assert.ok(tokenApi.includes("['owner', 'admin'].includes(membership.member_role)"));
  assert.ok(moderationApi.includes("select('member_role')"));
  assert.ok(moderationApi.includes(".is('left_at', null)"));
  assert.ok(moderationApi.includes("!['owner', 'admin'].includes(membership.member_role)"));
  assert.ok(moderationApi.includes('video: { roomAdmin: true, room: roomName }'));
  assert.ok(moderationApi.includes('/twirp/livekit.RoomService/RemoveParticipant'));
  assert.ok(moderationApi.includes("participantIdentity === user.id"));
  assert.ok(studio.includes("payload.canModerate === true"));
  assert.ok(studio.includes('/api/signals/group-meeting-moderation'));
  assert.ok(studio.includes('removeMeetingParticipant(p)'));
  assert.ok(studio.includes("moderationNotice"));
});


test('RiverMeet organizer can mute a member microphone or camera through authenticated LiveKit track control', () => {
  const api = read('pages/api/signals/group-meeting-track-control.js');
  const studio = read('components/SignalsGroupMeeting.js');
  assert.ok(api.includes("['audio', 'video'].includes(mediaType)"));
  assert.ok(api.includes(".eq('user_id', user.id).is('left_at', null)"));
  assert.ok(api.includes("!['owner', 'admin'].includes(membership.member_role)"));
  assert.ok(api.includes(".eq('user_id', participantIdentity).is('left_at', null)"));
  assert.ok(api.includes('/twirp/livekit.RoomService/ListParticipants'));
  assert.ok(api.includes('/twirp/livekit.RoomService/MutePublishedTrack'));
  assert.ok(api.includes("['MICROPHONE']"));
  assert.ok(api.includes("['CAMERA']"));
  assert.ok(api.includes('track_sid: track.sid, muted: true'));
  assert.ok(api.includes('video: { roomAdmin: true, room: roomName }'));
  assert.ok(studio.includes('/api/signals/group-meeting-track-control'));
  assert.ok(studio.includes("muteMeetingTrack(p, 'audio')"));
  assert.ok(studio.includes("muteMeetingTrack(p, 'video')"));
  assert.ok(studio.includes('Spegni mic'));
  assert.ok(studio.includes('Spegni video'));
  assert.ok(studio.includes('window.confirm('));
});

test('ScrollChat accepts HTTPS links and previews supported external media safely', () => {
  assert.ok(page.includes('function getExternalMedia(value)'));
  assert.ok(page.includes("url.protocol !== 'https:'"));
  assert.ok(page.includes('youtube-nocookie.com/embed/'));
  assert.ok(page.includes("url.pathname === '/playlist' ? url.searchParams.get('list') : null"));
  assert.ok(page.includes('youtube-nocookie.com/embed/videoseries?list='));
  assert.ok(page.includes('encodeURIComponent(playlistId)'));
  assert.ok(page.includes("kind: 'image'"));
  assert.ok(page.includes("kind: 'video'"));
  assert.ok(read('components/LinkPreviewCard.js').includes('noopener noreferrer nofollow'));
  assert.ok(page.includes('scrollchat-external-link'));
  assert.ok(page.includes('media_url: external?.href || null'));
  assert.ok(page.includes("external?.kind === 'youtube' ? 'link' : external?.kind || null"));
  assert.ok(page.includes("select('id,user_id,media_path,media_paths,media_url,media_type,caption,created_at')"));
});

test('ScrollChat external media migration preserves uploaded posts and enforces HTTPS link records', () => {
  const external = read('supabase/migrations/20261214103000_scrollchat_external_media_links.sql');
  assert.ok(external.includes('alter column media_path drop not null'));
  assert.ok(external.includes('add column if not exists media_url text'));
  assert.ok(external.includes("check (media_type in ('image','video','link'))"));
  assert.ok(external.includes('(media_path is not null and media_url is null)'));
  assert.ok(external.includes('(media_path is null and media_url is not null)'));
  assert.ok(external.includes("media_url ~ '^https://'"));
  assert.ok(external.includes('char_length(media_url) between 9 and 2048'));
});

test('ScrollChat feed renders floating right-side social actions for each post', () => {
  assert.ok(page.includes('pointer-events-auto flex flex-col items-center gap-3'));
  assert.ok(page.includes('aria-label="Mi piace"'));
  assert.ok(page.includes('aria-label="Commenta"'));
  assert.ok(page.includes('aria-label="Condividi link"'));
  assert.ok(page.includes("document.getElementById('scrollchat-comment-' + post.id)?.focus()"));
});

test('ScrollChat uploads videos to RiverCloud and keeps Supabase signed downloads for legacy media', () => {
  assert.ok(page.includes('const MAX_VIDEO_BYTES = 1 * 1024 * 1024 * 1024'));
  assert.ok(page.includes('uploadScrollChatVideoRiverCloud'));
  assert.ok(page.includes('const SUPABASE_VIDEO_MAX_BYTES = 50 * 1024 * 1024'));
  assert.ok(page.includes('uploadScrollChatVideoTus(file, target.objectPath'));
  assert.ok(page.includes('file.size <= SUPABASE_VIDEO_MAX_BYTES'));
  assert.ok(page.includes("callRiverCloud('create'"));
  assert.ok(page.includes("callRiverCloud('part-url'"));
  assert.ok(page.includes("callRiverCloud('complete'"));
  assert.ok(page.includes("callRiverCloud('read-url'"));
  assert.ok(page.includes("post.mediaProvider === 'rivercloud'"));
  assert.ok(page.includes("createSignedUrl(post.media_path, 60, { download: true })"));
  assert.ok(page.includes('Scarica con RiverTurbo'));
  assert.ok(page.includes('preload="metadata"'));
});


test('ScrollChat validates resumable upload URLs before sending authenticated Storage headers', () => {
  assert.ok(page.includes('const safeUploadUrl = (value) =>'));
  assert.ok(page.includes('candidate.origin !== base.origin'));
  assert.ok(page.includes("candidate.pathname === '/storage/v1/upload/resumable' || candidate.pathname.startsWith('/storage/v1/upload/resumable/')"));
  assert.ok(page.includes("uploadUrl = safeUploadUrl(location)"));
  assert.ok(page.includes('Number.isSafeInteger(offset)'));
  assert.ok(page.includes('total !== file.size'));
});


test('ScrollChat private messages support owner-only edit and recall', () => {
  const migration = read('supabase/migrations/20261215191000_scrollchat_message_edit_recall.sql');
  assert.ok(page.includes('async function saveDirectMessageEdit(messageId)'));
  assert.ok(page.includes('async function recallDirectMessage(messageId)'));
  assert.ok(page.includes("edited_at: new Date().toISOString()"));
  assert.ok(page.includes("deleted_at: new Date().toISOString()"));
  assert.ok(page.includes('Richiama per tutti'));
  assert.ok(migration.includes('auth.uid() = sender_id'));
  assert.ok(migration.includes('ADD COLUMN IF NOT EXISTS deleted_at'));
  assert.ok(migration.includes('GRANT UPDATE (body, edited_at, deleted_at)'));
});

test('ScrollChat routes videos through RiverCloud and authorizes public playback by post owner', () => {
  assert.ok(page.includes('uploadScrollChatVideoRiverCloud'));
  assert.ok(page.includes("callRiverCloud('part-url'"));
  assert.ok(page.includes("callRiverCloud('complete'"));
  assert.ok(page.includes("callRiverCloud('read-url'"));
  const adapter = read('pages/api/scrollchat/rivercloud.js');
  assert.ok(adapter.includes('.from("rs_scrollchat_posts")'));
  assert.ok(adapter.includes('ownerId = post.user_id'));
  const migration = read('supabase/migrations/20261215195500_scrollchat_rivercloud_media_paths.sql');
  assert.ok(migration.includes("media_path like 'users/' || user_id::text || '/videos/%'"));
});


test('ScrollChat presents video posts in an immersive vertical 9:16 feed card without cropping the media', () => {
  assert.ok(page.includes('const isVideoPost = post.media_type === \'video\' || externalMedia?.kind === \'video\' || externalMedia?.kind === \'youtube\''));
  assert.ok(page.includes('data-scrollchat-post={post.id}'));
  assert.ok(page.includes('snap-start'));
  assert.ok(page.includes('aspect-[9/16] max-h-[76dvh] w-full bg-black object-contain'));
  assert.ok(page.includes('aspect-[9/16] max-h-[76dvh] w-full bg-black'));
});


test('ScrollChat vertical video cards keep caption overlays without a bulky creator header and use scroll snapping', () => {
  assert.ok(page.includes('{isVideoPost && post.caption && <div className="pointer-events-none absolute bottom-4 left-4 right-20'));
  assert.ok(page.includes('{!isVideoPost && <div className="flex items-center gap-3'));
  assert.ok(page.includes('{ownerHandle}</span>'));
  assert.ok(page.includes('{post.caption && !isVideoPost &&'));
  assert.ok(page.includes('space-y-4 snap-y snap-proximity'));
});

 
test('RiverCloud API validates authenticated upload ownership, file limits and signed URLs', () => {
  const api = read('pages/api/scrollchat/rivercloud.js');
  assert.ok(api.includes('auth.auth.getUser(accessToken)'));
  assert.ok(api.includes('const MAX_VIDEO_BYTES = 1 * 1024 * 1024 * 1024'));
  assert.ok(api.includes('VIDEO_TYPES.has(contentType)'));
  assert.ok(api.includes('validVideoKey(input.key, ownerId)'));
  assert.ok(api.includes('validUploadId(input.uploadId)'));
  assert.ok(api.includes('input.parts.length > MAX_PARTS'));
  assert.ok(api.includes('!validHttpsUrl(result.url)'));
  assert.ok(api.includes('baseUrl.protocol !== "https:"'));
  assert.ok(api.includes('payload.ownerId = post.user_id'));
  assert.ok(!api.includes('JSON.stringify({ ...input, ownerId })'));
});



test('ScrollChat supports up to 20 photos in one post and retains legacy single-media compatibility', () => {
  const multiPhotoMigration = read('supabase/migrations/20261216160000_scrollchat_multiple_photo_posts.sql');
  assert.ok(page.includes('multiple className="hidden" onChange={chooseMedia}'));
  assert.ok(page.includes('const MAX_POST_IMAGES = 20'));
  assert.ok(page.includes('setSelectedFiles(files)'));
  assert.ok(page.includes('media_paths: uploadedPaths'));
  assert.ok(page.includes(".select('id,user_id,media_path,media_paths,media_url,media_type,caption,created_at')"));
  assert.ok(page.includes('post.mediaUrls?.length > 1'));
  assert.ok(multiPhotoMigration.includes('add column if not exists media_paths text[]'));
  assert.ok(multiPhotoMigration.includes('check (cardinality(media_paths) <= 20)'));
  assert.ok(multiPhotoMigration.includes('set media_paths = array[media_path]'));
});

test('ScrollChat feed uses a clean Instagram-style top bar and separates posts from reels', () => {
  assert.ok(page.includes('aria-label="Crea un contenuto"'));
  assert.ok(page.includes('>Post</button>'));
  assert.ok(page.includes('>Reel</button>'));
  assert.ok(page.includes("tab === 'reel' ? isVideo"));
  assert.ok(!page.includes('Condividi qualcosa con la community…'));
  assert.ok(!page.includes('>{ownerName}</div>'));
  assert.ok(page.includes('{!isVideoPost && <div className="flex items-center gap-3'));
});


test('ScrollChat has a real PWA install action and reports Android or iPhone install instructions', () => {
  const appPage = read('pages/app.js');
  assert.ok(page.includes("window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)"));
  assert.ok(page.includes('async function installScrollChat()'));
  assert.ok(page.includes('await installPrompt.prompt()'));
  assert.ok(page.includes('⬇ Installa'));
  assert.ok(page.includes('Aggiungi alla schermata Home'));
  assert.ok(page.includes('apple-mobile-web-app-capable'));
  assert.ok(appPage.includes('⬇ Apri ScrollChat per installarla'));
  assert.ok(appPage.includes("href: 'https://scrollchat.riverspend.com/scrollchat'"));
});


test('SpaceSignals is listed as a standalone downloadable app and not as a mini icon in the RiverSpend header', () => {
  const appPage = read('pages/app.js');
  const homePage = read('pages/index.js');
  assert.ok(appPage.includes("name: 'SpaceSignals'"));
  assert.ok(appPage.includes("logo: '/icons/space-signals-official.svg?v=20261217'"));
  assert.ok(appPage.includes("href: 'https://signals.riverspend.com/riverspace-signals'"));
  assert.ok(appPage.includes("action: 'Apri e installa SpaceSignals'"));
  assert.ok(!homePage.includes('aria-label="Scarica e installa SpaceSignals"'));
  assert.ok(!homePage.includes('title="Installa SpaceSignals"'));
});


test('ScrollChat install button receives a prompt captured by the shared app shell', () => {
  assert.ok(page.includes("window.addEventListener('riverspend:install-ready', onInstallReady)"));
  assert.ok(page.includes('onInstallReady();'));
  assert.ok(page.includes('window.__riverspendInstallPrompt'));
  assert.ok(page.includes("window.removeEventListener('riverspend:install-ready', onInstallReady)"));
});


test('RiverSpend app launcher opens the current ScrollChat release and prevents stale app-shell caching', () => {
  const appPage = read('pages/app.js');
  const appShell = read('pages/_app.js');
  const config = read('next.config.js');
  const worker = read('public/sw.js');
  assert.ok(appPage.includes("href: 'https://scrollchat.riverspend.com/scrollchat'"));
  assert.ok(appPage.includes('href="https://scrollchat.riverspend.com/scrollchat"'));
  assert.ok(appShell.includes('/manifest-scrollchat.json?v=20261217'));
  assert.ok(config.includes("source: '/scrollchat'"));
  assert.ok(config.includes("source: '/app'"));
  assert.ok(config.includes("source: '/sw.js'"));
  assert.ok(config.includes('no-store, no-cache, must-revalidate'));
  assert.ok(worker.includes('RiverSpend PWA release update: 2026-12-29'));
});


test('ScrollChat supports uploading and displaying a user profile photo', () => {
  const avatarMigration = read('supabase/migrations/20261218110000_scrollchat_avatar_and_append_reel.sql');
  assert.ok(page.includes('async function uploadProfileAvatar(event)'));
  assert.match(page, /from\(['"]scrollchat-media['"]\)[\s\S]*?\.upload\(path, file,/);
  assert.ok(page.includes("avatar_url: avatarUrl"));
  assert.ok(page.includes('owner?.avatar_url'));
  assert.ok(avatarMigration.includes('add column if not exists avatar_url text'));
});

test('ScrollChat can append photos to an existing owned photo Reel without creating a second post', () => {
  const appendMigration = read('supabase/migrations/20261218110000_scrollchat_avatar_and_append_reel.sql');
  assert.ok(page.includes('Aggiungi foto al Reel'));
  assert.ok(page.includes('const mergedPaths = [...existingPaths, ...uploadedPaths]'));
  assert.ok(page.includes(".update({ media_paths: mergedPaths"));
  assert.ok(page.includes('if (appendToPostId)'));
  assert.ok(appendMigration.includes('grant update (media_paths)'));
  assert.ok(appendMigration.includes('using ((select auth.uid()) = user_id)'));
  assert.ok(appendMigration.includes('with check ((select auth.uid()) = user_id)'));
});

test('ScrollChat notification bell shows live unread count and opens a real notification dropdown', () => {
  assert.ok(page.includes('const unreadNotificationCount = notifications.filter((item) => !item.read_at).length'));
  assert.ok(page.includes('aria-expanded={notificationsOpen}'));
  assert.ok(page.includes('role="dialog" aria-label="Menu notifiche"'));
  assert.ok(page.includes('aria-label={unreadNotificationCount ?'));
  assert.ok(page.includes("table: 'rs_scrollchat_notifications'"));
  assert.ok(page.includes("filter: 'user_id=eq.' + currentUser.id"));
  assert.ok(page.includes('async function markAllNotificationsRead()'));
  assert.ok(page.includes(".is('read_at', null)"));
  assert.ok(page.includes('Segna tutte come lette'));
  assert.ok(page.includes('Apri elenco'));
});
