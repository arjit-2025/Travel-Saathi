-- =====================================================================
-- Travel Saathi: database update 19
--
-- Run this once, after update 18. It works with the website as it is now
-- (app v55) and with the next one (app v57), so run it first:
-- Supabase > SQL Editor > New query > paste this whole file > Run.
-- Running it twice is safe. It either finishes completely or changes nothing.
--
-- What it does:
--   1. Women-only pools show only to women students. Until now every
--      signed-in student could read where and when they leave, with the
--      host's name, the note and the train or flight number. Whoever is in
--      such a pool still sees it.
--   2. A report rings: the site owner (everyone on the admin list) gets a
--      notice in the app and on their phone. What the student wrote is only
--      on the admin page, not in the notice.
--   3. The admin page can copy the email of the student who sent a report,
--      too, so that the owner can write back.
--   4. Nothing arrives twice. When the connection breaks before the answer,
--      a browser may send the same pool or message a second time by itself.
--      The app now gives each one a number, and a second one is refused.
--   5. An email when a ride is off: the host cancelled it, the host took the
--      student out, or the site owner removed it. Until now that was only a
--      notice in the app and on phones that have notifications on. These
--      emails start within ten minutes after the newest send-emails.ts is in
--      Supabase (Edge Functions); until then nothing changes.
-- It deletes nothing, and changes no pools, messages or profiles.
-- =====================================================================

begin;

do $$
begin
  if to_regprocedure('public.db_features()') is null
     or coalesce((public.db_features() ->> 'version')::integer, 0) < 18 then
    raise exception 'Run supabase-update-18.sql first, then run this file again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Women-only pools: only for women students
-- ---------------------------------------------------------------------

-- An upcoming pool on this student's board (same as update 18, but a women-only one only for a woman). The rule of the pools table
-- and the one for names (can_see_name) both ask this, so the host's name goes with the pool.
create or replace function public.pool_on_my_board(p_pool uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_student()
     and not public.is_suspended(auth.uid())
     and exists (select 1 from public.pools p
                 where p.id = p_pool and not p.cancelled and p.departs_at > now() and not public.is_suspended(p.host_id)
                   and (not p.women_only or public.is_woman()))
     and not exists (select 1 from public.pool_members m
                     where m.pool_id = p_pool and public.blocked_either_way(m.user_id, auth.uid()));
$$;
revoke execute on function public.pool_on_my_board(uuid) from public, anon;
grant execute on function public.pool_on_my_board(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. A report rings
-- ---------------------------------------------------------------------

-- Tells everyone on the admin list. Always the same words: a report can hold any text, and a phone shows a notice on its locked
-- screen. If the notice can't be written, the report itself still arrives.
create or replace function public.on_report_sent()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  begin
    insert into public.notifications (user_id, kind, body)
    select a.user_id, 'report', 'A student reported a problem. Open the Admin page to read it.'
    from private.admins a
    join public.profiles p on p.id = a.user_id
    where a.user_id <> new.reporter_id;
  exception when others then
    raise warning 'The owner was not told about report %: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function public.on_report_sent() from public, anon, authenticated;

drop trigger if exists reports_tell_owner on public.reports;
create trigger reports_tell_owner after insert on public.reports
  for each row execute function public.on_report_sent();

-- ---------------------------------------------------------------------
-- 3. The admin page: who sent a report
-- ---------------------------------------------------------------------

-- Reports with one status, newest first (same as update 15, plus the id of the student who sent it, for "Copy email").
create or replace function public.admin_reports(p_status text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the site owner can see this.';
  end if;
  return coalesce((
    select jsonb_agg(x order by x.created_at desc) from (
      select r.id, r.created_at, r.status, r.reason, r.details, r.admin_note as note, r.reviewed_at,
             r.about_id as about, ap.name as about_name,
             exists (select 1 from private.suspensions s where s.user_id = r.about_id) as about_suspended,
             r.reporter_id as reporter, rp.name as reporter_name, r.pool_id as pool,
             coalesce(p.from_name, h.from_name) as from_name,
             coalesce(p.to_name, h.to_name) as to_name,
             coalesce(p.departs_at, h.departs_at) as departs_at,
             (select count(*) from public.reports r2
              where r.about_id is not null and r2.about_id = r.about_id
                and r2.created_at > r.created_at - interval '30 days' and r2.created_at <= r.created_at) as nth
      from public.reports r
      left join public.profiles ap on ap.id = r.about_id
      left join public.profiles rp on rp.id = r.reporter_id
      left join public.pools p on p.id = r.pool_id
      left join lateral (select rh.from_name, rh.to_name, rh.departs_at from public.ride_history rh
                         where rh.pool_id = r.pool_id limit 1) h on true
      where r.status = coalesce(nullif(p_status, ''), 'new')
      order by r.created_at desc
      limit 100
    ) x), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_reports(text) from public, anon;
grant execute on function public.admin_reports(text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Nothing arrives twice
-- ---------------------------------------------------------------------

-- ref: a random number the app picks before it sends a pool or a message, the same one when it tries again. Old rows and very old
-- copies of the app have none.
alter table public.pools add column if not exists ref uuid;
alter table public.messages add column if not exists ref uuid;
create unique index if not exists pools_ref_idx on public.pools (host_id, ref) where ref is not null;
create unique index if not exists messages_ref_idx on public.messages (user_id, ref) where ref is not null;
grant insert (ref) on public.pools to authenticated;
grant insert (ref) on public.messages to authenticated;

-- ---------------------------------------------------------------------
-- 5. An email when a ride is off
-- ---------------------------------------------------------------------

-- Only for rides called off from now on. The switch is the one for reminders in Profile (email_reminders).
alter table private.email_worker add column if not exists cancels_since timestamptz;
update private.email_worker set cancels_since = coalesce(cancels_since, now());
create index if not exists notifications_unsent_cancels_idx
  on public.notifications (created_at) where kind in ('cancelled', 'removed') and emailed_at is null;

-- Is anything waiting to be emailed? (Same as update 11, plus these.)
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
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
             and pp.email_alerts)
      or exists (
           select 1
           from public.pool_members m
           join public.pools p on p.id = m.pool_id
           join public.profile_private pp on pp.id = m.user_id
           where m.reminded_at is null and not p.cancelled and pp.email_reminders
             and m.reminder_attempts < 3
             and (m.reminder_failed_at is null or m.reminder_failed_at < now() - interval '5 minutes')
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
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
             and not p.cancelled and p.departs_at > now()
             and pp.email_joins)
      or exists (
           select 1
           from public.notifications n
           join public.profile_private pp on pp.id = n.user_id
           cross join private.email_worker w
           where n.kind in ('cancelled', 'removed') and n.emailed_at is null and not n.read
             and w.worker_version >= 3
             and n.created_at > greatest(now() - interval '1 day', w.cancels_since)
             and n.email_attempts < 3
             and (n.email_failed_at is null or n.email_failed_at < now() - interval '5 minutes')
             and pp.email_reminders)
      -- until the function that knows these has said so (version 3), it's asked once every ten minutes: it may be there by now
      or (extract(minute from now())::integer % 10 = 0 and exists (select 1 from private.email_worker where worker_version < 3));
$$;
revoke execute on function public.email_work_waiting() from public, anon, authenticated;

-- The email function takes its work here (same as update 11, plus these for version 3 of the function).
create or replace function public.email_queue_take(p_secret text, p_version integer default 1)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_alerts    jsonb;
  v_reminders jsonb;
  v_joins     jsonb := '[]'::jsonb;
  v_cancels   jsonb := '[]'::jsonb;
  v_hours     integer := public.setting_int('reminderHours');
  v_version   integer := coalesce(p_version, 1);
  v_since     timestamptz;
  v_off       timestamptz;
begin
  if p_secret is null or p_secret is distinct from (select secret from private.email_worker) then
    raise exception 'not allowed';
  end if;

  update private.email_worker set worker_version = v_version where worker_version < v_version;
  select joins_since, cancels_since into v_since, v_off from private.email_worker;

  -- alert emails
  with picked as (
    select n.id
    from public.notifications n
    join public.profile_private pp on pp.id = n.user_id
    where n.kind = 'alert' and n.emailed_at is null
      and n.created_at > now() - interval '1 day'
      and n.email_attempts < 3
      and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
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

  -- trip reminders
  with picked as (
    select m.pool_id, m.user_id
    from public.pool_members m
    join public.pools p on p.id = m.pool_id
    join public.profile_private pp on pp.id = m.user_id
    where m.reminded_at is null and not p.cancelled and pp.email_reminders
      and m.reminder_attempts < 3
      and (m.reminder_failed_at is null or m.reminder_failed_at < now() - interval '5 minutes')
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
           'user',      s.user_id,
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

  -- "someone joined your pool" emails
  if v_version >= 2 then
    with picked as (
      select n.id
      from public.notifications n
      join public.pools p on p.id = n.pool_id
      join public.profile_private pp on pp.id = n.user_id
      where n.kind = 'joined' and n.emailed_at is null and not n.read
        and n.created_at > greatest(now() - interval '1 day', v_since)
        and n.email_attempts < 3
        and (n.email_failed_at is null or n.email_failed_at < now() - interval '10 minutes')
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

  -- a ride that is off: the host cancelled it or took this student out, or the site owner removed it
  if v_version >= 3 then
    with picked as (
      select n.id
      from public.notifications n
      join public.profile_private pp on pp.id = n.user_id
      where n.kind in ('cancelled', 'removed') and n.emailed_at is null and not n.read
        and n.created_at > greatest(now() - interval '1 day', v_off)
        and n.email_attempts < 3
        and (n.email_failed_at is null or n.email_failed_at < now() - interval '5 minutes')
        and pp.email_reminders
      order by n.created_at
      limit 40
      for update of n skip locked
    ), sent as (
      update public.notifications n
      set emailed_at = now()
      from picked
      where n.id = picked.id
      returning n.id, n.user_id, n.kind, n.body
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'id',   s.id,
             'to',   pp.email,
             'name', pr.name,
             'kind', s.kind,
             'body', s.body)), '[]'::jsonb)
    into v_cancels
    from sent s
    join public.profile_private pp on pp.id = s.user_id
    left join public.profiles pr on pr.id = s.user_id;
  end if;

  return jsonb_build_object('alerts', v_alerts, 'reminders', v_reminders, 'joins', v_joins, 'cancels', v_cancels);
end;
$$;
revoke execute on function public.email_queue_take(text, integer) from public, anon, authenticated;
grant execute on function public.email_queue_take(text, integer) to service_role;

-- ---------------------------------------------------------------------
-- 6. The app's feature check reports this update
-- ---------------------------------------------------------------------

create or replace function public.db_features()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'version',        19,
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
    'push',           to_regclass('public.push_subscriptions') is not null,
    'pushKey',        (select public_key from private.push_keys),
    'retries',        to_regprocedure('public.push_report(text,bigint[],text[],text[],text[])') is not null,
    'rides',          to_regprocedure('public.my_rides()') is not null,
    'historySync',    coalesce(position('do update' in pg_get_functiondef(to_regprocedure('public.archive_departed_rides()'))) > 0, false),
    'limits',         to_regprocedure('public.limit_joins()') is not null,
    'visitorPools',   to_regprocedure('public.visitor_pools(timestamptz)') is not null,
    'admin',          to_regprocedure('public.admin_overview()') is not null,
    'suspensions',    exists (select 1 from pg_trigger where tgname = 'pools_refuse_suspended'),
    'thanks',         to_regprocedure('public.thank_rider(uuid,uuid,text[])') is not null,
    'safety',         to_regprocedure('public.riders_who_left(uuid)') is not null,
    'cancelEmails',   coalesce((select worker_version >= 3 from private.email_worker limit 1), false),
    'refs',           exists (select 1 from information_schema.columns
                              where table_schema = 'public' and table_name = 'messages' and column_name = 'ref'),
    'chatGraceHours', public.setting_int('chatGraceHours'),
    'settings',       public.app_settings()
  );
$$;

revoke execute on function public.db_features() from public;
grant execute on function public.db_features() to anon, authenticated;

commit;
