-- ============================================================
-- SkillSwaps Meet — authentication & meeting history schema
--
-- Apply this migration manually in your Supabase project.
-- It is NOT applied automatically by the application.
--
--   supabase db push
--   -- or paste this file into the Supabase SQL editor
--
-- All access is scoped to the authenticated owner through RLS.
-- No service-role key is used by the application.
-- ============================================================

create extension if not exists "pgcrypto";

create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  room_name text not null unique,
  title text not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  access_mode text not null default 'open'
    check (access_mode in ('open', 'authenticated')),
  created_at timestamptz not null default now()
);

comment on table public.meetings is
  'Meeting rooms created by signed-in hosts. Room existence and ownership are also written to LiveKit room metadata.';

create index if not exists meetings_owner_created_idx
  on public.meetings (owner_id, created_at desc);

alter table public.meetings enable row level security;

-- Owners can read their own meeting history.
drop policy if exists "meetings_select_own" on public.meetings;
create policy "meetings_select_own"
  on public.meetings
  for select
  to authenticated
  using (auth.uid() = owner_id);

-- The application records a meeting through the owner's session.
drop policy if exists "meetings_insert_own" on public.meetings;
create policy "meetings_insert_own"
  on public.meetings
  for insert
  to authenticated
  with check (auth.uid() = owner_id);

-- Used for best-effort cleanup if LiveKit room creation fails after the
-- database row was written.
drop policy if exists "meetings_delete_own" on public.meetings;
create policy "meetings_delete_own"
  on public.meetings
  for delete
  to authenticated
  using (auth.uid() = owner_id);

grant select, insert, delete on table public.meetings to authenticated;
revoke all on table public.meetings from anon;
