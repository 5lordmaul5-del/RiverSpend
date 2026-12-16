import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../../" + path, import.meta.url), "utf8");

test("SpaceSignals routes authenticated Nova requests to the shared RiverSSAI core", async () => {
  const route = await read("pages/api/river-ai/signals-base.js");
  assert.match(route, /process\.env\.RIVER_AI_BACKEND === "standalone"/);
  assert.match(route, /RIVER_AI_STANDALONE_URL/);
  assert.match(route, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  assert.doesNotMatch(route, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(route, /RIVER_AI_ADMIN_TOKEN/);
  assert.match(route, /"\/v1\/chat"/);
  assert.match(route, /agent: "nova"/);
  assert.match(route, /ownerId: data\.user\.id/);
  assert.match(route, /authClient\.auth\.getUser\(userToken\)/);
  assert.match(route, /Authorization: "Bearer " \+ runtimeToken/);
  assert.match(route, /Nessun provider esterno verrà usato/);
});

test("SpaceSignals exposes authenticated runtime readiness without returning server credentials", async () => {
  const route = await read("pages/api/river-ai/signals-ready.js");
  assert.match(route, /authClient\.auth\.getUser\(userToken\)/);
  assert.match(route, /new URL\("\/ready", runtimeUrl\)/);
  assert.match(route, /headers: \{ authorization: "Bearer " \+ runtimeToken \}/);
  assert.match(route, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  assert.doesNotMatch(route, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(route, /Cache-Control/);
  assert.doesNotMatch(route, /RIVER_AI_ADMIN_TOKEN.*res\.json/s);
});

test("SpaceSignals UI displays the result of the Nova readiness check", async () => {
  const page = await read("pages/riverspace-signals.js");
  assert.match(page, /fetch\('\/api\/river-ai\/signals-ready'/);
  assert.match(page, /Nucleo RiverSSAI raggiungibile/);
  assert.match(page, /Nucleo RiverSSAI non raggiungibile/);
  assert.match(page, /fetch\('\/api\/river-ai\/signals-base'/);
  assert.doesNotMatch(page, /requireLifetimeUnlock\(['\"]RiverSSAI dentro Signals/);
});

test("CEO authorization uses trusted server metadata or a server allowlist, never a hardcoded user id", async () => {
  const helper = await read("lib/river-ai-owner.js");
  assert.match(helper, /app_metadata/);
  assert.match(helper, /RIVERSPEND_OWNER_USER_ID/);
  assert.doesNotMatch(helper, /dd579cdd-5365-4973-ab58-ef6579f97f73/);
  assert.match(helper, /Not the RiverSpend owner/);
});


test("SpaceSignals chat supports owner-only message edit and recall", async () => {
  const page = await read("pages/riverspace-signals.js");
  const migration = await read("supabase/migrations/20261215190000_signals_message_edit_recall.sql");
  assert.match(page, /signals_edit_own_message/);
  assert.match(page, /signals_recall_own_message/);
  assert.match(page, /storage\.from\(\x27signals-private-media\x27\)\.remove/);
  assert.match(page, /messageActionId === m\.id/);
  assert.match(page, /Correggi e reinvia/);
  assert.match(migration, /m\.sender_id = v_uid/);
  assert.match(migration, /signals_is_active_member/);
  assert.match(migration, /deleted_at = now\(\)/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.signals_recall_own_message/);
});


test("SpaceSignals keeps the app header fixed while the conversation pane follows incoming messages", async () => {
  const page = await read("pages/riverspace-signals.js");
  assert.match(page, /<main ref={appShellRef}[^>]*className="[^"]*fixed inset-x-0 top-0[^"]*overflow-hidden/);
  assert.match(page, /<header className="shrink-0/);
  assert.match(page, /<div ref={messagesContainerRef} className="min-h-0 flex-1[^\"]*overflow-y-auto/);
  assert.match(page, /new ResizeObserver\(scrollToLatest\)/);
  assert.match(page, /new MutationObserver\(scrollToLatest\)/);
  assert.match(page, /container\.scrollTop = container\.scrollHeight/);
  assert.match(page, /viewport\?\.addEventListener\('resize', scrollToLatest\)/);
});


test("SpaceSignals offers six persistent chat wallpaper themes with a subtle doodle pattern", async () => {
  const page = await read("pages/riverspace-signals.js");
  for (const token of ["Blu notte", "Nero profondo", "Blu oceano", "Azzurro spaziale", "Viola galassia", "Verde petrolio"]) assert.ok(page.includes(token), token);
  assert.match(page, /SIGNALS_DOODLE_PATTERN/);
  assert.match(page, /riverspend:signals-chat-theme/);
  assert.match(page, /window\.localStorage\.getItem/);
  assert.match(page, /window\.localStorage\.setItem/);
  assert.match(page, /aria-pressed=\{chatTheme === theme\.id\}/);
  assert.match(page, /backgroundImage: SIGNALS_DOODLE_PATTERN/);
  assert.match(page, /selectedChatTheme\.accent/);
});


test("SpaceSignals lets each user enable or disable chat wallpaper doodles and remembers the choice", async () => {
  const page = await read("pages/riverspace-signals.js");
  assert.match(page, /const \[chatPattern, setChatPattern\] = useState\(true\)/);
  assert.match(page, /riverspend:signals-chat-pattern/);
  assert.match(page, /savedPattern === 'off'/);
  assert.match(page, /chatPattern \? SIGNALS_DOODLE_PATTERN : 'none'/);
  assert.match(page, /Disegni decorativi sullo sfondo/);
  assert.match(page, /setChatPattern\(value => !value\)/);
});
