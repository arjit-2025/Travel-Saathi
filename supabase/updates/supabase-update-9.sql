-- =====================================================================
-- Travel Saathi: database update 9
--
-- Run this once, after update 8:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it adds: "someone joined your pool" emails for hosts.
--   - When a student joins a pool, the host gets an email within about a
--     minute, if "Email me when someone joins my pool" is on in Profile
--     (it starts on).
--   - No email if the host already opened that notice on the site, or if
--     the pool has left or was cancelled.
--   - Join emails start from the moment you first run this file, so nobody
--     gets emails about old joins.
--
-- Then update the send-emails function with the new send-emails.ts.
-- Until you do, the old function keeps sending alerts and reminders as
-- before, and join emails wait (up to a day) for the new one.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.email_queue_take(text)') is null
     and to_regprocedure('public.email_queue_take(text,integer)') is null then
    raise exception 'Run supabase-update-8.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. The host's choice (on unless they switch it off in Profile)
-- ---------------------------------------------------------------------

alter table public.profile_private add column if not exists email_joins boolean not null default true;
grant update (email_joins) on public.profile_private to authenticated;

-- ---------------------------------------------------------------------
-- 2. When join emails started, and which email function is deployed
--    (version 2 = the one that knows how to send join emails)
-- ---------------------------------------------------------------------

alter table private.email_worker add column if not exists joins_since timestamptz;
alter table private.email_worker add column if not exists worker_version integer not null default 1;
update private.email_worker set joins_since = coalesce(joins_since, now());

create index if not exists notifications_unsent_joins_idx
  on public.notifications (created_at) where kind = 'joined' and emailed_at is null;

-- ---------------------------------------------------------------------
-- 3. What is waiting to be emailed (same as update 8, plus joins)
-- ---------------------------------------------------------------------

create or replace function public.email_work_waiting()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
           select 1
           from public.notifications n
           join public.profile_private pp on pp.id = n.user_id
           where n.kind = 'alert' and n.emailed_at is null
             and n.created_at > now() - interval '1 day'
             and pp.email_alerts)
      or exists (
           select 1
           from public.pool_members m
           join public.pools p on p.id = m.pool_id
           join public.profile_private pp on pp.id = m.user_id
           where m.reminded_at is null and not p.cancelled and pp.email_reminders
             and p.departs_at > now() + interval '10 minutes'
             and p.departs_at <= now() + make_interval(hours => public.setting_int('reminderHours'))
             and m.joined_at <= p.departs_at - make_interval(hours => public.setting_int('reminderHours')))
      or exists (
           select 1
           from public.notifications n
           join public.pools p on p.id = n.pool_id
           join public.profile_private pp on pp.id = n.user_id
           cross join private.email_worker w
           where n.kind = 'joined' and n.emailed_at is null and not n.read
             and w.worker_version >= 2
             and n.created_at > greatest(now() - interval '1 day', w.joins_since)
             and not p.cancelled and p.departs_at > now()
             and pp.email_joins);
$$;

revoke execute on function public.email_work_waiting() from public, anon, authenticated;

-- The email function calls this. It marks the emails as sent and returns
-- what to send, so the same email never goes out twice. Join emails are
-- only handed to the new function (p_version 2).
drop function if exists public.email_queue_take(text);

create or replace function public.email_queue_take(p_secret text, p_version integer default 1)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_alerts    jsonb;
  v_reminders jsonb;
  v_joins     jsonb := '[]'::jsonb;
  v_hours     integer := public.setting_int('reminderHours');
  v_version   integer := coalesce(p_version, 1);
  v_since     timestamptz;
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;

  update private.email_worker set worker_version = v_version where worker_version < v_version;
  select joins_since into v_since from private.email_worker;

  -- alert emails (same as update 8)
  with picked as (
    select n.id
    from public.notifications n
    join public.profile_private pp on pp.id = n.user_id
    where n.kind = 'alert' and n.emailed_at is null
      and n.created_at > now() - interval '1 day'
      and pp.email_alerts
    order by n.created_at
    limit 40
    for update of n skip locked
  ), sent as (
    update public.notifications n
    set emailed_at = now()
    from picked
    where n.id = picked.id
    returning n.id, n.user_id, n.body, n.pool_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id',   s.id,
           'to',   pp.email,
           'name', pr.name,
           'body', s.body,
           'pool', s.pool_id)), '[]'::jsonb)
  into v_alerts
  from sent s
  join public.profile_private pp on pp.id = s.user_id
  left join public.profiles pr on pr.id = s.user_id;

  -- trip reminders (same as update 8)
  with picked as (
    select m.pool_id, m.user_id
    from public.pool_members m
    join public.pools p on p.id = m.pool_id
    join public.profile_private pp on pp.id = m.user_id
    where m.reminded_at is null and not p.cancelled and pp.email_reminders
      and p.departs_at > now() + interval '10 minutes'
      and p.departs_at <= now() + make_interval(hours => v_hours)
      and m.joined_at <= p.departs_at - make_interval(hours => v_hours)
    order by p.departs_at
    limit 40
    for update of m skip locked
  ), sent as (
    update public.pool_members m
    set reminded_at = now()
    from picked
    where m.pool_id = picked.pool_id and m.user_id = picked.user_id
    returning m.pool_id, m.user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'pool',      p.id,
           'to',        pp.email,
           'name',      pr.name,
           'from_name', coalesce(p.from_name, public.place_name(case when p.direction = 'out' then p.campus else p.hub end)),
           'from_addr', p.from_address,
           'from_lat',  p.from_lat,
           'from_lng',  p.from_lng,
           'to_name',   coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end)),
           'departs',   p.departs_at,
           'is_host',   p.host_id = s.user_id,
           'seats',     p.seats,
           'members',   p.members_count,
           'riders',    (select coalesce(jsonb_agg(split_part(btrim(pr2.name), ' ', 1) order by m2.joined_at), '[]'::jsonb)
                         from public.pool_members m2
                         join public.profiles pr2 on pr2.id = m2.user_id
                         where m2.pool_id = p.id and m2.user_id <> s.user_id))), '[]'::jsonb)
  into v_reminders
  from sent s
  join public.pools p on p.id = s.pool_id
  join public.profile_private pp on pp.id = s.user_id
  left join public.profiles pr on pr.id = s.user_id;

  -- "someone joined your pool" emails (new)
  if v_version >= 2 then
    with picked as (
      select n.id
      from public.notifications n
      join public.pools p on p.id = n.pool_id
      join public.profile_private pp on pp.id = n.user_id
      where n.kind = 'joined' and n.emailed_at is null and not n.read
        and n.created_at > greatest(now() - interval '1 day', v_since)
        and not p.cancelled and p.departs_at > now()
        and pp.email_joins
      order by n.created_at
      limit 40
      for update of n skip locked
    ), sent as (
      update public.notifications n
      set emailed_at = now()
      from picked
      where n.id = picked.id
      returning n.id, n.user_id, n.body, n.pool_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id',      s.id,
             'to',      pp.email,
             'name',    pr.name,
             'body',    s.body,
             'pool',    p.id,
             'to_name', coalesce(p.to_name, public.place_name(case when p.direction = 'out' then p.hub else p.campus end)),
             'free',    greatest(p.seats - p.members_count, 0))), '[]'::jsonb)
    into v_joins
    from sent s
    join public.pools p on p.id = s.pool_id
    join public.profile_private pp on pp.id = s.user_id
    left join public.profiles pr on pr.id = s.user_id;
  end if;

  return jsonb_build_object('alerts', v_alerts, 'reminders', v_reminders, 'joins', v_joins);
end;
$$;

revoke execute on function public.email_queue_take(text, integer) from public, anon, authenticated;
grant execute on function public.email_queue_take(text, integer) to service_role;

-- ---------------------------------------------------------------------
-- 4. Tell the app what is installed
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        9,
    'plans',          to_regclass('public.fare_plans') is not null,
    'planVersion',    exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'fare_plans' and column_name = 'version'),
    'prefs',          exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'profile_private' and column_name = 'emergency_name'),
    'blocks',         to_regclass('public.blocks') is not null,
    'blockRemoves',   exists (select 1 from pg_trigger where tgname = 'blocks_remove_from_hosted'),
    'contacts',       to_regprocedure('public.pool_contacts(uuid)') is not null,
    'reports',        exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'reports' and column_name = 'status'),
    'reads',          to_regclass('public.chat_reads') is not null,
    'notifications',  to_regclass('public.notifications') is not null,
    'alerts',         to_regclass('public.pool_alerts') is not null,
    'addresses',      exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'pools' and column_name = 'from_lat'),
    'emails',         exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'profile_private' and column_name = 'email_reminders'),
    'joinEmails',     exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'profile_private' and column_name = 'email_joins'),
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
