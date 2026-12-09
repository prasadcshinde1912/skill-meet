-- ============================================================
-- SkillSwaps Meet — Phase 3 host controls & waiting room
--
-- Apply this migration after 20261207000000_auth_and_meetings.sql.
-- It is NOT applied automatically by the application.
--
--   supabase db push
--   -- or paste this file into the Supabase SQL editor
--
-- The application never uses a service-role key. Host actions run through
-- the owner's authenticated Supabase session and row-level security. Guests
-- create/check waiting-room requests through narrow security-definer RPCs
-- that only reveal the status of the request matching their secret.
-- ============================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- Meeting-level host controls
-- ------------------------------------------------------------

alter table public.meetings
  add column if not exists waiting_room_enabled boolean not null default true,
  add column if not exists is_locked boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

comment on column public.meetings.waiting_room_enabled is
  'When true, non-owner participants wait for host approval before a LiveKit token is minted.';
comment on column public.meetings.is_locked is
  'When true, new non-owner participants cannot join. Existing connected participants stay connected.';

-- Owners can change their own meeting controls (lock / waiting room).
drop policy if exists "meetings_update_own" on public.meetings;
create policy "meetings_update_own"
  on public.meetings
  for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

grant update on table public.meetings to authenticated;

-- ------------------------------------------------------------
-- Waiting-room requests
--
-- A request belongs to exactly one meeting and owner. The raw request
-- secret is returned once to the joining browser; only its SHA-256 hash is
-- stored. Hosts can read/decide requests for their own meetings through RLS.
-- Guests never get direct table access; they use the RPCs below.
-- ------------------------------------------------------------

create table if not exists public.meeting_waiting_requests (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  room_name text not null,
  display_name text not null,
  requester_id uuid references auth.users (id) on delete set null,
  secret_hash text not null,
  status text not null default 'pending'
    check (status in ('pending', 'admitted', 'rejected', 'expired', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz,
  last_used_at timestamptz
);

comment on table public.meeting_waiting_requests is
  'Short-lived waiting-room requests. The browser keeps the raw secret; the database stores only its hash.';

create index if not exists meeting_waiting_requests_room_status_idx
  on public.meeting_waiting_requests (room_name, status, created_at);

create index if not exists meeting_waiting_requests_owner_status_idx
  on public.meeting_waiting_requests (owner_id, status, created_at desc);

alter table public.meeting_waiting_requests enable row level security;

-- Only the meeting owner may list waiting requests.
drop policy if exists "meeting_waiting_requests_select_own" on public.meeting_waiting_requests;
create policy "meeting_waiting_requests_select_own"
  on public.meeting_waiting_requests
  for select
  to authenticated
  using (auth.uid() = owner_id);

-- Only the meeting owner may admit/reject. Inserts and deletes are handled by
-- the security-definer RPCs / cascade, never directly by clients.
drop policy if exists "meeting_waiting_requests_update_own" on public.meeting_waiting_requests;
create policy "meeting_waiting_requests_update_own"
  on public.meeting_waiting_requests
  for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

revoke all on table public.meeting_waiting_requests from anon;
grant select, update on table public.meeting_waiting_requests to authenticated;

-- ------------------------------------------------------------
-- Guest-facing RPC: create a waiting request
--
-- Returns one row describing the outcome. The request secret is generated
-- server-side and shown only to the caller.
-- ------------------------------------------------------------

create or replace function public.request_meeting_access(
  p_room_name text,
  p_display_name text
)
returns table (
  outcome text,
  request_id uuid,
  request_secret text
)
language plpgsql
security definer
set search_path = extensions, public, pg_temp
as $$
declare
  v_meeting public.meetings%rowtype;
  v_name text;
  v_secret text;
  v_id uuid;
  v_pending integer;
begin
  v_name := btrim(coalesce(p_display_name, ''));

  select *
    into v_meeting
    from public.meetings
   where room_name = lower(btrim(coalesce(p_room_name, '')))
   limit 1;

  if not found then
    return query select 'not-found'::text, null::uuid, null::text;
    return;
  end if;

  if v_meeting.is_locked then
    return query select 'locked'::text, null::uuid, null::text;
    return;
  end if;

  if not v_meeting.waiting_room_enabled then
    return query select 'not-required'::text, null::uuid, null::text;
    return;
  end if;

  if char_length(v_name) < 2
     or char_length(v_name) > 40
     or v_name ~ '[[:cntrl:]]' then
    return query select 'invalid'::text, null::uuid, null::text;
    return;
  end if;

  -- Expire stale requests so they do not block the queue forever.
  update public.meeting_waiting_requests
     set status = 'expired',
         updated_at = now()
   where meeting_id = v_meeting.id
     and status = 'pending'
     and created_at < now() - interval '30 minutes';

  select count(*)
    into v_pending
    from public.meeting_waiting_requests
   where meeting_id = v_meeting.id
     and status = 'pending';

  if v_pending >= 50 then
    return query select 'full'::text, null::uuid, null::text;
    return;
  end if;

  v_secret := encode(gen_random_bytes(32), 'hex');

  insert into public.meeting_waiting_requests (
    meeting_id,
    owner_id,
    room_name,
    display_name,
    requester_id,
    secret_hash,
    status
  )
  values (
    v_meeting.id,
    v_meeting.owner_id,
    v_meeting.room_name,
    v_name,
    auth.uid(),
    encode(digest(v_secret, 'sha256'), 'hex'),
    'pending'
  )
  returning id into v_id;

  return query select 'pending'::text, v_id, v_secret;
end;
$$;

revoke all on function public.request_meeting_access(text, text) from public;
grant execute on function public.request_meeting_access(text, text)
  to anon, authenticated;

-- ------------------------------------------------------------
-- Guest-facing RPC: check a waiting request
--
-- Requires both the request id and the raw secret. Returns only the status
-- of that request; it never exposes other waiting participants or names.
-- ------------------------------------------------------------

create or replace function public.get_meeting_access_request(
  p_request_id uuid,
  p_request_secret text
)
returns table (
  outcome text,
  request_status text,
  room_name text,
  display_name text,
  is_locked boolean,
  waiting_room_enabled boolean
)
language plpgsql
security definer
set search_path = extensions, public, pg_temp
as $$
declare
  v_request public.meeting_waiting_requests%rowtype;
  v_meeting public.meetings%rowtype;
begin
  if p_request_id is null
     or p_request_secret is null
     or char_length(p_request_secret) < 16 then
    return query select
      'not-found'::text,
      null::text,
      null::text,
      null::text,
      null::boolean,
      null::boolean;
    return;
  end if;

  select *
    into v_request
    from public.meeting_waiting_requests
   where id = p_request_id
     and secret_hash = encode(digest(p_request_secret, 'sha256'), 'hex')
   limit 1;

  if not found then
    return query select
      'not-found'::text,
      null::text,
      null::text,
      null::text,
      null::boolean,
      null::boolean;
    return;
  end if;

  select *
    into v_meeting
    from public.meetings
   where id = v_request.meeting_id
   limit 1;

  if not found then
    return query select
      'not-found'::text,
      null::text,
      null::text,
      null::text,
      null::boolean,
      null::boolean;
    return;
  end if;

  return query select
    case
      when v_meeting.is_locked then 'locked'
      when not v_meeting.waiting_room_enabled then 'not-required'
      else v_request.status
    end,
    v_request.status,
    v_request.room_name,
    v_request.display_name,
    v_meeting.is_locked,
    v_meeting.waiting_room_enabled;
end;
$$;

revoke all on function public.get_meeting_access_request(uuid, text) from public;
grant execute on function public.get_meeting_access_request(uuid, text)
  to anon, authenticated;

-- ------------------------------------------------------------
-- Guest-facing RPC: redeem an admission exactly once
--
-- Called by the token route after the host has admitted the request and a
-- token has been minted. Marking the request as consumed means a still-open
-- browser tab cannot reuse its admission to reconnect after the host removed
-- that participant. A consumed request requires a fresh host approval.
-- ------------------------------------------------------------

create or replace function public.consume_meeting_access_request(
  p_request_id uuid,
  p_request_secret text
)
returns boolean
language plpgsql
security definer
set search_path = extensions, public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_request_id is null or p_request_secret is null then
    return false;
  end if;

  update public.meeting_waiting_requests
     set status = 'cancelled',
         updated_at = now(),
         last_used_at = now()
   where id = p_request_id
     and secret_hash = encode(digest(p_request_secret, 'sha256'), 'hex')
     and status = 'admitted'
  returning id into v_id;

  return v_id is not null;
end;
$$;

revoke all on function public.consume_meeting_access_request(uuid, text) from public;
grant execute on function public.consume_meeting_access_request(uuid, text)
  to anon, authenticated;
