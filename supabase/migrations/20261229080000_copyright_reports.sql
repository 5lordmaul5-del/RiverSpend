-- Segnalazioni diritti d'autore RiverSpend.
-- Solo server (service role via /api/copyright-report e RSPC): nessuna policy
-- pubblica, RLS attiva. Nessun contenuto utente cancellato da questa migration.
create table if not exists public.rs_copyright_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_user_id uuid references auth.users(id) on delete set null,
  reporter_name text not null check (char_length(reporter_name) between 2 and 120),
  reporter_email text not null check (char_length(reporter_email) between 5 and 200),
  app_area text not null default 'altro' check (app_area in ('scrollchat','spacesignals','shop','socialnetwork','river','altro')),
  content_url text not null check (char_length(content_url) between 4 and 1000),
  work_description text not null check (char_length(work_description) between 10 and 2000),
  details text check (details is null or char_length(details) <= 3000),
  good_faith boolean not null default false,
  status text not null default 'pending' check (status in ('pending','reviewing','removed','dismissed','counter_notice')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rs_copyright_reports_status_created_idx
  on public.rs_copyright_reports(status, created_at desc);
alter table public.rs_copyright_reports enable row level security;
revoke all on public.rs_copyright_reports from anon, authenticated;
