-- Deploy with the matching server. Drain existing rooms first: pre-upgrade
-- meetings remain in history but cannot establish a trusted LiveKit SID.
begin;

drop function public.request_meeting_access(text,text);
drop function public.get_meeting_access_request(uuid,text);
drop function public.consume_meeting_access_request(uuid,text);
drop function public.resolve_meeting_invite_code(text);
drop function public.get_meeting_invite_code(text);
revoke all on function public.generate_meeting_invite_code() from public, anon, authenticated;

drop policy meetings_insert_own on public.meetings;
drop policy meetings_update_own on public.meetings;
drop policy meetings_delete_own on public.meetings;
drop policy meeting_waiting_requests_select_own on public.meeting_waiting_requests;
drop policy meeting_waiting_requests_update_own on public.meeting_waiting_requests;
revoke all on public.meetings, public.meeting_waiting_requests from public, anon, authenticated;
-- Keep owner-only history via meetings_select_own.
grant select (id,owner_id,room_name,title,access_mode,invite_code,created_at)
  on public.meetings to authenticated;
grant select, insert, update, delete on public.meetings, public.meeting_waiting_requests to service_role;

alter table public.meetings add column livekit_sid text unique;
-- Old rows had client-writable approval, identity, timestamps and hash.
-- Invalidate them all. Derive owner and room exclusively via meeting_id.
update public.meeting_waiting_requests set status = 'cancelled';
alter table public.meeting_waiting_requests
  drop column owner_id, drop column room_name,
  drop constraint meeting_waiting_requests_requester_id_fkey,
  add foreign key (requester_id) references auth.users(id) on delete cascade,
  add column identity text,
  add column expires_at timestamptz not null default '-infinity',
  add constraint bound_request check (status = 'cancelled' or (
    identity is not null and secret_hash ~ '^[a-f0-9]{64}$' and
    case when requester_id is null then identity ~ '^guest_[a-f0-9]{64}$'
         else identity = requester_id::text end));
create index waiting_active on public.meeting_waiting_requests(meeting_id,status,expires_at);
create unique index waiting_identity on public.meeting_waiting_requests(meeting_id,identity)
  where status in ('pending','admitted');

create table public.meeting_participants (
  meeting_id uuid references public.meetings on delete cascade,
  identity text,
  muted boolean not null default false,
  removed boolean not null default false,
  reserved_until timestamptz not null default '-infinity',
  operation uuid,
  busy_until timestamptz not null default '-infinity',
  primary key (meeting_id,identity)
);
create table public.meeting_rate_limits (
  bucket text primary key,
  hits integer not null,
  resets timestamptz not null
);
create index meeting_rate_expiry on public.meeting_rate_limits(resets);
alter table public.meeting_participants enable row level security;
alter table public.meeting_rate_limits enable row level security;
revoke all on public.meeting_participants, public.meeting_rate_limits from public, anon, authenticated;
grant select,insert,update,delete on public.meeting_participants, public.meeting_rate_limits to service_role;

-- All RPCs are invoker-rights. Only the server role has EXECUTE and
-- underlying table access. Explicit revokes include Supabase default ACLs.
create function public.meet_limit(p_bucket text, p_limit integer)
returns integer language plpgsql set search_path = '' as $$
declare b public.meeting_rate_limits;
begin
  if p_bucket !~ '^[a-f0-9]{64}$' or p_limit not between 1 and 10000 then
    raise exception 'invalid bucket';
  end if;
  if random() < 0.02 then
    delete from public.meeting_rate_limits where bucket in (
      select bucket from public.meeting_rate_limits where resets < now() - interval '1 minute'
      limit 200 for update skip locked);
  end if;
  insert into public.meeting_rate_limits as r values(p_bucket,1,now()+interval '1 minute')
    on conflict(bucket) do update set
      hits = case when r.resets <= now() then 1 else least(r.hits+1,p_limit+1) end,
      resets = case when r.resets <= now() then excluded.resets else r.resets end
    returning * into b;
  return case when b.hits <= p_limit then 0 else greatest(1,ceil(extract(epoch from b.resets-now()))::integer) end;
end $$;

-- Called under the parent meeting row lock. Count each identity once across
-- connected sessions, approved waiters and short-lived JWT reservations.
-- Always reserve the owner's place. LiveKit independently caps the room at 25.
create function public.meet_has_space(p_id uuid,p_connected text[],p_identity text)
returns boolean language sql volatile set search_path = '' as $$
  select count(*) <= 25 from (
    select unnest(p_connected)
    union select p_identity
    union select owner_id::text from public.meetings where id=p_id
    union select identity from public.meeting_participants
      where meeting_id=p_id and reserved_until > now()
    union select identity from public.meeting_waiting_requests
      where meeting_id=p_id and status='admitted' and expires_at > now()
  ) seats
$$;

-- This transaction is the authorization point for *all* persisted joins.
-- p_actor comes from auth.getUser(); guest identity from a private browser
-- nonce. The server generates a fresh random secret for a new request.
create function public.meet_join(
  p_id uuid, p_sid text, p_actor uuid, p_identity text, p_name text,
  p_request uuid, p_hash text, p_connected text[]
) returns jsonb language plpgsql set search_path = '' as $$
declare
  m public.meetings;
  w public.meeting_waiting_requests;
  participant public.meeting_participants;
  ts timestamptz;
  needs_approval boolean;
begin
  select * into m from public.meetings where id=p_id and livekit_sid=p_sid for update;
  if not found or p_identity is null or p_name is null or char_length(p_name) not between 2 and 40
     or p_name ~ '[[:cntrl:]]' or p_connected is null
     or (p_actor is null and (m.access_mode <> 'open' or p_identity !~ '^guest_[a-f0-9]{64}$'))
     or (p_actor is not null and p_identity <> p_actor::text)
  then return '{"status":"denied"}'; end if;
  ts := clock_timestamp();
  if m.is_locked and p_actor is distinct from m.owner_id then return '{"status":"locked"}'; end if;
  select * into participant from public.meeting_participants where meeting_id=m.id and identity=p_identity;
  if participant.removed then return '{"status":"removed"}'; end if;
  if participant.busy_until > ts then return '{"status":"busy"}'; end if;
  needs_approval := m.waiting_room_enabled and p_actor is distinct from m.owner_id;
  if needs_approval then
    if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return '{"status":"denied"}'; end if;
    update public.meeting_waiting_requests set status='expired', updated_at=ts
      where meeting_id=m.id and status in ('pending','admitted') and expires_at <= ts;
    if p_request is null then
      -- A retry without credentials supersedes this identity's own request.
      update public.meeting_waiting_requests set status='cancelled',updated_at=ts
        where meeting_id=m.id and identity=p_identity and status in ('pending','admitted');
      if (select count(*) from public.meeting_waiting_requests
          where meeting_id=m.id and status='pending') >= 50 then return '{"status":"queue-full"}'; end if;
      insert into public.meeting_waiting_requests
        (meeting_id,requester_id,identity,display_name,secret_hash,created_at,expires_at)
        values (m.id,p_actor,p_identity,p_name,p_hash,ts,ts+interval '30 minutes') returning * into w;
      return jsonb_build_object('status','pending','requestId',w.id);
    end if;
    select * into w from public.meeting_waiting_requests
      where id=p_request and meeting_id=m.id and secret_hash=p_hash
        and identity=p_identity and requester_id is not distinct from p_actor
        and display_name=p_name for update;
    if not found then return '{"status":"denied"}'; end if;
    if w.status <> 'admitted' then return jsonb_build_object('status',w.status,'requestId',w.id); end if;
  elsif p_request is not null then
    return '{"status":"denied"}';
  end if;
  if not public.meet_has_space(m.id,p_connected,p_identity) then return '{"status":"full"}'; end if;
  if needs_approval then
    update public.meeting_waiting_requests set status='cancelled', last_used_at=ts,updated_at=ts
      where id=w.id and status='admitted' and last_used_at is null and expires_at > clock_timestamp();
    if not found then return '{"status":"expired"}'; end if;
  end if;
  insert into public.meeting_participants(meeting_id,identity,reserved_until)
    values(m.id,p_identity,clock_timestamp()+interval '90 seconds')
    on conflict(meeting_id,identity) do update set reserved_until=excluded.reserved_until;
  return jsonb_build_object('status','joined','muted',coalesce(participant.muted,false));
end $$;

-- A host action can arrive while the server signs a token. Check again
-- immediately before releasing it, without consuming another approval.
create function public.meet_confirm(p_id uuid,p_sid text,p_identity text,p_muted boolean)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.meetings m join public.meeting_participants p on p.meeting_id=m.id
    where m.id=p_id and m.livekit_sid=p_sid and p.identity=p_identity
      and (not m.is_locked or m.owner_id::text=p.identity)
      and not p.removed and p.muted=p_muted and p.busy_until <= now()
      and p.reserved_until > now()+interval '60 seconds'
  )
$$;

create function public.meet_status(p_id uuid,p_actor uuid,p_identity text,p_request uuid,p_hash text)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('displayName',w.display_name,'status',
    case when w.expires_at <= now() then 'expired'
         when w.status in ('pending','admitted') and m.is_locked then 'locked'
         else w.status end)
    from public.meeting_waiting_requests w join public.meetings m on m.id=w.meeting_id
    where m.id=p_id and m.livekit_sid is not null and m.waiting_room_enabled
      and w.id=p_request and w.identity=p_identity and w.secret_hash=p_hash
      and w.requester_id is not distinct from p_actor
$$;

create function public.meet_waiters(p_id uuid,p_owner uuid)
returns table (id uuid,"displayName" text,"createdAt" timestamptz)
language sql stable set search_path = '' as $$
  select w.id,w.display_name,w.created_at
    from public.meeting_waiting_requests w join public.meetings m on m.id=w.meeting_id
    where m.id=p_id and m.livekit_sid is not null and m.owner_id=p_owner
      and w.status='pending' and w.expires_at > now()
    order by w.created_at limit 50
$$;

create function public.meet_decide(p_id uuid,p_owner uuid,p_request uuid,p_admit boolean,p_connected text[])
returns text language plpgsql set search_path = '' as $$
declare
  m public.meetings;
  w public.meeting_waiting_requests;
begin
  select * into m from public.meetings where id=p_id and owner_id=p_owner
    and livekit_sid is not null and waiting_room_enabled for update;
  if not found or p_admit is null or p_connected is null then return 'denied'; end if;
  if m.is_locked and p_admit then return 'locked'; end if;
  select * into w from public.meeting_waiting_requests where meeting_id=m.id and id=p_request
    and status='pending' and expires_at > clock_timestamp() for update;
  if not found then return 'denied'; end if;
  if p_admit and not public.meet_has_space(m.id,p_connected,w.identity) then return 'full'; end if;
  update public.meeting_waiting_requests set
    status=case when p_admit then 'admitted' else 'rejected' end,
    updated_at=clock_timestamp(), decided_at=clock_timestamp(),
    expires_at=least(expires_at,clock_timestamp()+interval '2 minutes')
    where id=w.id and status='pending' and expires_at > clock_timestamp();
  return case when found then 'ok' else 'denied' end;
end $$;

-- Serialize per-identity provider mutations across instances. Restrictions
-- take effect before the network call; only a successful matching unmute
-- can relax them. A crashed worker leaves a bounded lease and safe defaults.
create function public.meet_moderate(p_id uuid,p_owner uuid,p_identity text,p_action text,p_operation uuid)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.meetings where id=p_id and owner_id=p_owner and livekit_sid is not null for update;
  if not found or p_identity = p_owner::text or p_operation is null then return false; end if;
  if p_action in ('finish','allow') then
    update public.meeting_participants set operation=null,busy_until='-infinity',
      muted=case when p_action='allow' and not removed then false else muted end
      where meeting_id=p_id and identity=p_identity and operation=p_operation and busy_until > clock_timestamp();
    return found;
  end if;
  if p_action not in ('mute','remove','unmute') or p_action is null then return false; end if;
  update public.meeting_participants set operation=p_operation,busy_until=clock_timestamp()+interval '60 seconds',
    removed=removed or p_action='remove', muted=muted or p_action='mute'
    where meeting_id=p_id and identity=p_identity and busy_until <= clock_timestamp()
      and (not removed or p_action='remove');
  if not found then return false; end if;
  if p_action='remove' then
    update public.meeting_waiting_requests set status='cancelled',updated_at=clock_timestamp()
      where meeting_id=p_id and identity=p_identity and status in ('pending','admitted');
  end if;
  return true;
end $$;

revoke all on function public.meet_limit(text,integer),
  public.meet_confirm(uuid,text,text,boolean),
  public.meet_status(uuid,uuid,text,uuid,text), public.meet_waiters(uuid,uuid),
  public.meet_has_space(uuid,text[],text),
  public.meet_join(uuid,text,uuid,text,text,uuid,text,text[]),
  public.meet_decide(uuid,uuid,uuid,boolean,text[]),
  public.meet_moderate(uuid,uuid,text,text,uuid) from public, anon, authenticated;
grant execute on function public.meet_limit(text,integer),
  public.meet_confirm(uuid,text,text,boolean),
  public.meet_status(uuid,uuid,text,uuid,text), public.meet_waiters(uuid,uuid),
  public.meet_has_space(uuid,text[],text),
  public.meet_join(uuid,text,uuid,text,text,uuid,text,text[]),
  public.meet_decide(uuid,uuid,uuid,boolean,text[]),
  public.meet_moderate(uuid,uuid,text,text,uuid) to service_role;
commit;
