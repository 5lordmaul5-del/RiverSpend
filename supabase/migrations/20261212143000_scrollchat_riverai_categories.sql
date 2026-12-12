-- Add user-selected content categories used by RiverAI recommendations.
alter table public.rs_scrollchat_posts
  add column if not exists category text
  check (category is null or category in ('moda','tecnologia','gaming','sport','arte','food','viaggi'));
create index if not exists rs_scrollchat_posts_category_created_idx
  on public.rs_scrollchat_posts(category, created_at desc);
