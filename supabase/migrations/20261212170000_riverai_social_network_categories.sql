-- Store an optional canonical category for RiverSpend Social Network posts.
-- The category is user-selected and is used only when RiverAI personalization is enabled.
alter table if exists public.rs_social_posts
  add column if not exists category text;

create index if not exists rs_social_posts_category_created_idx
  on public.rs_social_posts(category, created_at desc);
