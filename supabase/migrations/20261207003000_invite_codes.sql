-- ============================================================
-- SkillSwaps Meet — short meeting invite codes
--
-- Apply this migration after 20261207002000_fix_waiting_rpc_resolution.sql.
-- It is NOT applied automatically by the application.
--
--   supabase db push
--   -- or paste this file into the Supabase SQL editor
--
-- The short code is a human-friendly meeting *identifier*, never an
-- authorization grant. Joining still goes through the room-name page, the
-- token API, the access-mode check, the lock check and the waiting room.
--
-- Existing meetings are backfilled with a unique code before the column is
-- made NOT NULL and UNIQUE. The migration is safe to run again.
-- ============================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------
-- 1. Add the nullable column first so existing rows are untouched.
-- ------------------------------------------------------------

alter table public.meetings
  add column if not exists invite_code text;

comment on column public.meetings.invite_code is
  'Short 6-character invite code (no O, 0, I or 1). A meeting identifier only; never proof of authorization.';

-- ------------------------------------------------------------
-- 2. Secure code generator
--
-- Alphabet: 32 characters (A-Z and 2-9 without O, 0, I and 1). 256 is an
-- exact multiple of 32, so `get_byte(...) % 32` introduces no modulo bias.
-- ------------------------------------------------------------

create or replace function public.generate_meeting_invite_code()
returns text
language plpgsql
volatile
set search_path = extensions, public, pg_temp
as $$
declare
  v_alphabet constant text default 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea default gen_random_bytes(6);
  v_code text default '';
  v_index integer;
begin
  for v_index in 0..5 loop
    v_code := v_code || substr(
      v_alphabet,
      (get_byte(v_bytes, v_index) % 32) + 1,
      1
    );
  end loop;

  return v_code;
end;
$$;

comment on function public.generate_meeting_invite_code() is
  'Internal helper. Generates a 6-character invite code from cryptographically secure random bytes.';

revoke all on function public.generate_meeting_invite_code() from public;

-- ------------------------------------------------------------
-- 3. Backfill existing meetings with unique codes
--
-- Keep the column nullable here, then enforce NOT NULL/UNIQUE below. The
-- guard is idempotent: rows that already have a code are skipped.
-- ------------------------------------------------------------

do $$
declare
  v_row record;
  v_code text;
  v_attempt integer;
  v_updated boolean;
begin
  for v_row in
    select id
      from public.meetings
     where invite_code is null
  loop
    v_updated := false;

    for v_attempt in 1..25 loop
      v_code := public.generate_meeting_invite_code();

      update public.meetings
         set invite_code = v_code
       where id = v_row.id
         and invite_code is null
         and not exists (
           select 1
             from public.meetings existing
            where existing.invite_code = v_code
         );

      if found then
        v_updated := true;
        exit;
      end if;
    end loop;

    if not v_updated then
      raise exception
        'Could not allocate a unique invite code for meeting %',
        v_row.id;
    end if;
  end loop;
end;
$$;

-- ------------------------------------------------------------
-- 4. Enforce format, presence and uniqueness
-- ------------------------------------------------------------

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'meetings_invite_code_format'
       and conrelid = 'public.meetings'::regclass
  ) then
    alter table public.meetings
      add constraint meetings_invite_code_format
      check (invite_code ~ '^[A-HJ-NP-Z2-9]{6}$');
  end if;
end;
$$;

alter table public.meetings
  alter column invite_code set not null;

create unique index if not exists meetings_invite_code_key
  on public.meetings (invite_code);

-- ------------------------------------------------------------
-- 5. Guest-facing RPC: resolve a code to its internal room name
--
-- Returns only the room name. Every access, lock and waiting-room check is
-- repeated by the application after resolution. Invalid codes return no row.
-- ------------------------------------------------------------

create or replace function public.resolve_meeting_invite_code(
  p_invite_code text
)
returns table (room_name text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.room_name
    from public.meetings m
   where upper(btrim(coalesce(p_invite_code, ''))) ~ '^[A-HJ-NP-Z2-9]{6}$'
     and m.invite_code = upper(btrim(coalesce(p_invite_code, '')))
   limit 1;
$$;

comment on function public.resolve_meeting_invite_code(text) is
  'Resolves a short invite code to the internal room name. The code is an identifier, not an authorization grant.';

revoke all on function public.resolve_meeting_invite_code(text) from public;
grant execute on function public.resolve_meeting_invite_code(text)
  to anon, authenticated;

-- ------------------------------------------------------------
-- 6. Participant-facing RPC: read a room's short code
--
-- New rooms carry the code in LiveKit metadata. This RPC lets older
-- backfilled meetings show the same code to participants without exposing
-- owner ids or other private columns.
-- ------------------------------------------------------------

create or replace function public.get_meeting_invite_code(
  p_room_name text
)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select m.invite_code
    from public.meetings m
   where m.room_name = lower(btrim(coalesce(p_room_name, '')))
   limit 1;
$$;

comment on function public.get_meeting_invite_code(text) is
  'Returns the short invite code for a known room name. Only the code is exposed; RLS still protects the meeting row.';

revoke all on function public.get_meeting_invite_code(text) from public;
grant execute on function public.get_meeting_invite_code(text)
  to anon, authenticated;
