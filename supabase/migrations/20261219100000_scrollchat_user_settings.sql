-- ScrollChat account preferences. Each user can read and update only their own settings.
create table if not exists public.rs_scrollchat_user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint rs_scrollchat_user_settings_preferences_object check (jsonb_typeof(preferences) = 'object')
);

alter table public.rs_scrollchat_user_settings enable row level security;

drop policy if exists "Users read their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users read their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users insert their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users insert their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users update their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.rs_scrollchat_user_settings to authenticated;
