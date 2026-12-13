-- SpaceSignals profile cover image, stored privately alongside profile avatars.
alter table public.rs_signals_profile_appearance
  add column if not exists cover_path text;

comment on column public.rs_signals_profile_appearance.cover_path
  is 'Private Storage object path for the member profile cover image.';
