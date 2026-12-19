-- Restrict settings preferences to non-anonymous authenticated users.
drop policy if exists "Users read their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users read their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for select to authenticated
  using ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');

drop policy if exists "Users insert their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users insert their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for insert to authenticated
  with check ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');

drop policy if exists "Users update their own ScrollChat settings" on public.rs_scrollchat_user_settings;
create policy "Users update their own ScrollChat settings"
  on public.rs_scrollchat_user_settings for update to authenticated
  using ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true')
  with check ((select auth.uid()) = user_id and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');
