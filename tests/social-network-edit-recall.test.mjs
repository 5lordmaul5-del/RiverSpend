import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("RiverSpend Social Network exposes owner edit and recall controls for posts and comments", async () => {
  const page = await read("pages/riverspend-social-network.js");
  const migration = await read("supabase/migrations/20261215192000_social_network_message_edit_recall.sql");
  assert.match(page, /rs_social_edit_post/);
  assert.match(page, /rs_social_recall_post/);
  assert.match(page, /rs_social_edit_comment/);
  assert.match(page, /rs_social_recall_comment/);
  assert.match(page, /Modifica/);
  assert.match(page, /Richiama/);
  assert.match(migration, /WHERE id=p_post_id AND user_id=v_uid/);
  assert.match(migration, /WHERE id=p_comment_id AND user_id=v_uid/);
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /REVOKE ALL ON FUNCTION/);
});

test("RiverSSAI main chat allows correcting or removing the user's local chat entries", async () => {
  const page = await read("pages/river-ai.js");
  assert.match(page, /function correctRiverAIMessage/);
  assert.match(page, /function removeRiverAIMessage/);
  assert.match(page, /Correggi e reinvia/);
  assert.match(page, /messageActionIndex === index/);
  assert.match(page, /STORAGE_KEY/);
});
