-- Signals: keep device public-key registration independent from the paid feature tier.
-- Public keys are not private key material; private keys remain only in the device's IndexedDB.
-- ENIGMA usage/consent remains gated by signals_has_lifetime_unlock.

create or replace function public.signals_is_platform_owner()
returns boolean
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(
    auth.uid() is not null
    and lower(coalesce(auth.jwt()->'app_metadata'->>'riverspend_role','')) in ('owner','ceo'),
    false
  );
$function$;
revoke all on function public.signals_is_platform_owner() from public, anon;
grant execute on function public.signals_is_platform_owner() to authenticated;

create or replace function public.signals_has_lifetime_unlock(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(
    p_user_id is not null
    and p_user_id = auth.uid()
    and (
      public.signals_is_platform_owner()
      or exists (
        select 1
        from public.signals_lifetime_unlocks u
        where u.user_id = p_user_id
          and u.product_code = 'SIGNALS_LIFETIME'
          and u.status = 'active'
      )
    ),
    false
  );
$function$;
revoke all on function public.signals_has_lifetime_unlock(uuid) from public, anon;
grant execute on function public.signals_has_lifetime_unlock(uuid) to authenticated;

-- Every authenticated user may publish/read public device keys; each user can
-- mutate only their own rows. This avoids turning ENIGMA key registration into
-- an account-wide startup failure while keeping private key material local.
drop policy if exists "Authenticated users can read Signals public device keys" on public.rs_chat_device_keys;
create policy "Authenticated users can read Signals public device keys"
  on public.rs_chat_device_keys for select to authenticated
  using (true);

drop policy if exists "Users manage their own Signals device keys" on public.rs_chat_device_keys;
create policy "Users manage their own Signals device keys"
  on public.rs_chat_device_keys for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update their own Signals device keys" on public.rs_chat_device_keys;
create policy "Users update their own Signals device keys"
  on public.rs_chat_device_keys for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete their own Signals device keys" on public.rs_chat_device_keys;
create policy "Users delete their own Signals device keys"
  on public.rs_chat_device_keys for delete to authenticated
  using (auth.uid() = user_id);
