-- ============================================================
-- SkillSwaps Meet — fix waiting-room RPC resolution and expiry
--
-- 1. Supabase installs pgcrypto (digest, gen_random_bytes) in the
--    `extensions` schema. The Phase 3 RPCs pinned
--    `search_path = public, pg_temp`, which made those functions invisible:
--
--      function digest(text, unknown) does not exist  (SQLSTATE 42883)
--
-- 2. Pending requests were only marked expired when another request arrived.
--    A waiter who polls forever could stay "pending" and remain visible to the
--    host indefinitely. `get_meeting_access_request` now expires a pending
--    request older than 30 minutes when it is checked.
--
-- Apply this after 20261207001000_host_controls.sql. It is safe to run again.
-- ============================================================

alter function public.request_meeting_access(text, text)
  set search_path = extensions, public, pg_temp;

alter function public.consume_meeting_access_request(uuid, text)
  set search_path = extensions, public, pg_temp;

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

  -- Enforce the short-lived request window on every check, not only when a
  -- new request happens to trigger cleanup.
  if v_request.status = 'pending'
     and v_request.created_at < now() - interval '30 minutes' then
    update public.meeting_waiting_requests
       set status = 'expired',
           updated_at = now()
     where id = v_request.id
       and status = 'pending';
    v_request.status := 'expired';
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
